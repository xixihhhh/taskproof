import type { Evidence, Finding, Report } from '../core/runtime.js'
import type { Json, Task } from '../spec/types.js'

// Publish a narrow view of the receipts, never the fixture, action inputs or raw observer payloads.
const privateName = /email|e[-_.]mail|secret|password|token|card|phone|address|customer|identity|credential|session|(^|[_.-])id($|[_.-])/i
const roles = new Set(['viewer','admin','editor','owner','member','guest','reader','writer','pending','paid','unpaid'])

export function publicTitle(title: string) {
  return title.replace(/[^\s@]+@[^\s@]+|(?:sk-|ghp_|bearer\s+)[\w-]+|\d{8,}/gi,'•••')
    .replace(/[\u0000-\u001f]/g,' ').trim().slice(0,100) || 'TaskProof'
}

function value(task: Task, field: string, data: Json | undefined) {
  if (data === undefined) return '—'
  if (privateName.test(field) || task.capture?.masks.some(m => m.field===field)) return '•••'
  if (data === null || typeof data === 'boolean') return String(data)
  if (typeof data === 'number') return Math.abs(data) <= 99_999_999 ? String(data) : '•••'
  if (typeof data === 'string' && roles.has(data)) return data
  if (Array.isArray(data)) return data.length ? '['+data.length+' items]' : '[]'
  return '•••'
}

export type Comparison = {
  evidence: string
  field: string
  expected: string
  actual: string
  kind: 'match' | Finding['kind']
}

function compareFinding(task: Task, finding: Finding): Comparison {
  const {field, evidence, kind} = finding
  const predicate = [...task.goal,...task.invariants].find(r => r.field === field)
  const expected = kind === 'missing' ? predicate?.equals : finding.expected
  const recorded = finding.actual
  const event = field === 'observedEvents' && recorded && typeof recorded === 'object' &&
    !Array.isArray(recorded) && typeof recorded.type === 'string' &&
    task.invariants.some(rule => 'events' in rule && rule.events.includes(recorded.type as string))
  return {
    evidence, field, kind,
    expected: field==='observedEvents' ? kind==='missing' ? 'event log' : 'none'
      : expected === undefined ? 'required' : value(task,field,expected),
    actual: kind==='missing' ? '—' : event ? String(recorded.type) : value(task,field,recorded)
  }
}

export function comparisons(task: Task, report: Report, entry?: Evidence): Comparison[] {
  const rows = report.findings.filter(f => !entry || entry.id===f.evidence)
    .sort((a,b) => Number(a.kind==='missing')-Number(b.kind==='missing') ||
      Number(a.field==='observedEvents')-Number(b.field==='observedEvents'))
    .map(f => compareFinding(task,f))
  const last = report.evidence.at(-1)
  if (last && (!entry || entry.id===last.id)) {
    for (const goal of task.goal) {
      if (rows.some(row=>row.field===goal.field)) continue
      const actual = last.observed[goal.field]
      rows.push({ evidence:last.id, field:goal.field, expected:value(task,goal.field,goal.equals),
        actual:value(task,goal.field,actual), kind:actual===undefined?'missing':'match' })
    }
  }
  return rows
}
