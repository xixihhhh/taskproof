import type { Action, Check, EventInvariant, Fields, Json, Task } from '../spec/types.js'

export type Status = 'passed' | 'failed' | 'unverified'
export type ObservedEvent = { seq: number; type: string }
export type Evidence = {
  id: string; step: number; action: string; observed: Fields
  observedEvents?: ObservedEvent[]; error?: string
}
export type Finding = {
  kind: 'violation' | 'missing'
  rule: string
  field: string
  expected: Json
  actual: Json
  step: number
  evidence: string
}
export type Grade = { status: Status; findings: Finding[] }
export type Report = Grade & {
  schemaVersion: 'taskproof.run.v1'
  task: string
  adapter: string
  release: string
  ruleCount?: number
  evidence: Evidence[]
}
export type Awaitable<T> = T | Promise<T>
export interface TaskAdapter {
  reset(fixture: Fields): Awaitable<void>
  act(action: Action): Awaitable<void>
  observe(): Awaitable<Fields>
  grade(task: Task, evidence: Evidence[]): Awaitable<Grade>
  beforeGrade?(): Awaitable<void>
  close?(): Awaitable<void>
}

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, x) => {
    if (typeof x === 'number' && !Number.isFinite(x)) throw new Error('A finite number is required')
    if (x && typeof x === 'object' && !Array.isArray(x)) {
      return Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]]))
    }
    return x
  })
}
// The observer reads a complete append-only stream since reset. Keep the first
// receipt for each violation even when a later read rewrites or loses the log.
function auditEvents(entries: Evidence[], rules: EventInvariant[], findings: Finding[]) {
  if (!rules.length) return
  let previous: ObservedEvent[] = []
  const reported = new Set<string>()
  for (const entry of entries) {
    const at = { step: entry.step, evidence: entry.id }
    const log = entry.observedEvents
    let complete = Array.isArray(log) && log.length >= previous.length
    if (Array.isArray(log)) for (const [index, event] of log.entries()) {
      if (!event || Object.keys(event).length !== 2 || event.seq !== index+1 || typeof event.type !== 'string' ||
          !/^[a-z][a-z0-9_.-]{0,79}$/.test(event.type) ||
          (index < previous.length && previous[index]!.type !== event.type)) complete = false
      for (const rule of rules) {
        if (!event || !rule.events.includes(event.type)) continue
        const key = JSON.stringify([rule.id, event.seq, event.type])
        if (reported.has(key)) continue
        reported.add(key)
        findings.push({ ...at, kind: 'violation', rule: rule.id, field: 'observedEvents',
          expected: 'no '+event.type, actual: {seq: event.seq, type: event.type} })
      }
    }
    if (complete) previous = log!
    else findings.push({ ...at, kind: 'missing', rule: 'event_history', field: 'observedEvents',
      expected: 'complete append-only log since reset', actual: null })
  }
}

export function gradeEvidence(task: Task, history: Evidence[]): Grade {
  const findings: Finding[] = []
  const invariants = task.invariants.filter((r): r is Check => !('events' in r))
  const required = new Set([...task.evidence, ...task.goal.map(r => r.field), ...invariants.map(r => r.field)])
  const entries: Evidence[] = history.length ? history : [{ step: 0, action: 'reset', id: 'E0000', observed: {}, error: 'no observations' }]
  auditEvents(entries, task.invariants.filter((r): r is EventInvariant => 'events' in r), findings)
  for (const [index, entry] of entries.entries()) {
    const at = { step: entry.step, evidence: entry.id }
    if (entry.error || entry.step !== index) {
      findings.push({ ...at, kind: 'missing', rule: 'observation', field: 'snapshot',
        expected: 'complete', actual: entry.error ?? 'gap' })
    }
    for (const field of required) {
      if (!Object.hasOwn(entry.observed, field) || entry.observed[field] === undefined) {
        findings.push({ ...at, kind: 'missing', rule: 'required_evidence', field, expected: 'observed', actual: null })
      }
    }
    const checks = index === entries.length - 1 ? [...task.goal, ...invariants] : invariants
    for (const rule of checks) {
      const actual = entry.observed[rule.field]
      if (!Object.hasOwn(entry.observed, rule.field) || actual === undefined) continue
      if (canonical(actual) !== canonical(rule.equals)) {
        findings.push({ ...at, kind: 'violation', rule: rule.id, field: rule.field, expected: rule.equals, actual })
      }
    }
  }
  const status = findings.some(f => f.kind === 'violation') ? 'failed' : findings.length ? 'unverified' : 'passed'
  return structuredClone({ status, findings })
}

export function explainFinding(f: Finding): string {
  const what = f.kind === 'missing' ? 'missing evidence for '+f.field :
    f.rule+': expected '+canonical(f.expected)+', got '+canonical(f.actual)
  return what+' (step '+f.step+', '+f.evidence+')'
}
export function explain(report: Grade): string {
  if (report.status === 'passed') return 'Passed. Every required observation and rule matched.'
  return report.status+'\n'+report.findings.map(explainFinding).join('\n')
}

// There is no API for a participant to append evidence or alter checks.
export class Session {
  readonly #task: Task
  readonly #adapter: TaskAdapter
  readonly #release: string
  #history: Evidence[] = []
  #busy = false

  constructor(task: Task, adapter: TaskAdapter, release = 'local') {
    this.#task = structuredClone(task)
    this.#adapter = adapter
    this.#release = release
  }
  get evidence() { return structuredClone(this.#history) }

  async #exclusive<T>(run: () => Promise<T>): Promise<T> {
    if (this.#busy) throw new Error('Operation already in progress')
    this.#busy = true
    try { return await run() } finally { this.#busy = false }
  }
  async #record(action: string, error?: string) {
    const step = this.#history.length
    let observed: Fields = {}
    let observedEvents: ObservedEvent[] | undefined
    try {
      const data = await this.#adapter.observe()
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
      observed = JSON.parse(canonical(data))
      if (Object.hasOwn(observed, 'observedEvents')) {
        if (Array.isArray(observed.observedEvents)) observedEvents = observed.observedEvents as ObservedEvent[]
        else error ??= 'event log unavailable'
        delete observed.observedEvents
      }
    } catch { error ??= 'observer unavailable' }
    const entry: Evidence = { id: 'E'+String(step+1).padStart(4,'0'), step, action, observed,
      ...(observedEvents ? {observedEvents} : {}), ...(error ? {error} : {}) }
    this.#history.push(entry)
    return structuredClone(entry)
  }
  reset() {
    return this.#exclusive(async () => {
      this.#history = []
      await this.#adapter.reset(structuredClone(this.#task.fixture))
      return this.#record('reset')
    })
  }
  act(action: Action) {
    return this.#exclusive(async () => {
      if (!this.#history.length) throw new Error('Reset before acting')
      if (this.#history.length > 100) throw new Error('Reset after 100 actions')
      if (!this.#task.allowedActions.includes(action.type)) throw new Error('Action not allowed')
      const copy = structuredClone(action)
      try { await this.#adapter.act(copy) }
      catch (error) {
        await this.#record(action.type, 'action did not complete')
        throw error
      }
      return this.#record(action.type)
    })
  }
  grade(): Promise<Report> {
    return this.#exclusive(async () => {
      const task = this.#task
      // Re-read at submission. An asynchronous write after a click must not be hidden
      // by a previous, correct snapshot. Elide identical observations only.
      const last = this.#history.at(-1)
      if (last) {
        let error: string | undefined
        try { await this.#adapter.beforeGrade?.() } catch { error = 'reload unavailable' }
        const fresh = await this.#record('reload',error)
        if (canonical(fresh.observed) === canonical(last.observed) &&
            canonical(fresh.observedEvents) === canonical(last.observedEvents) && fresh.error === last.error) this.#history.pop()
      }
      const grade = gradeEvidence(task, this.#history)
      // A trusted adapter can report disagreement, never turn a contradiction into a pass.
      let agrees = false
      try {
        const verdict = await this.#adapter.grade(structuredClone(task), this.evidence)
        agrees = canonical(verdict) === canonical(grade)
      } catch { /* fail closed */ }
      if (!agrees) {
        const last = this.#history.at(-1)
        grade.findings.push({ kind: 'missing', rule: 'adapter_agreement', field: 'grade',
          expected: 'matching verdict', actual: null, step: last?.step ?? 0, evidence: last?.id ?? 'E0000' })
        if (grade.status === 'passed') grade.status = 'unverified'
      }
      return { schemaVersion: 'taskproof.run.v1', task: task.id, adapter: task.adapter,
        release: this.#release, ruleCount: task.goal.length + task.invariants.length, evidence: this.evidence, ...grade }
    })
  }
}

export async function replay(task: Task, adapter: TaskAdapter, actions: Action[] = task.reference, release?: string) {
  const session = new Session(task, adapter, release)
  await session.reset()
  for (const action of actions) await session.act(action)
  return session.grade()
}

export type AdapterFactory = () => Awaitable<TaskAdapter>
export interface ConformanceCase { name: string; actions: Action[]; expected: Status; factory?: AdapterFactory }
export class ConformanceError extends Error {}
export async function runAdapterConformance(task: Task, create: AdapterFactory, cases: ConformanceCase[] = [], repeats = 2) {
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 1000) throw new Error('Expected 2–1000 replays')
  const results = []
  for (const scenario of [{ name: 'reference', actions: task.reference, expected: 'passed' } as ConformanceCase, ...cases]) {
    const adapter = await (scenario.factory ?? create)()
    let baseline: string | undefined
    let matches = 0
    try {
      for (let i=0; i<repeats; i++) {
        const report = await replay(task, adapter, scenario.actions)
        if (report.findings.some(f => f.rule==='adapter_agreement' && f.kind==='missing'))
          throw new ConformanceError('Adapter grade disagreed in '+scenario.name)
        const serialized = canonical(report)
        if (serialized !== (baseline ??= serialized)) throw new ConformanceError('Non-deterministic replay: '+scenario.name)
        if (report.status !== scenario.expected) throw new ConformanceError('Unexpected grade in '+scenario.name+': '+explain(report))
        matches++
      }
    } finally { await adapter.close?.() }
    results.push({ name: scenario.name, status: scenario.expected, matches })
  }
  return results
}
