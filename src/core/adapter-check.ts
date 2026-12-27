import { withoutEvidence } from '../apps.js'
import { runAdapterConformance, type AdapterFactory, type TaskAdapter } from './runtime.js'
import type { Fields, Task } from '../spec/types.js'

// Inject faults at the host boundary. Third-party apps need no test-only
// endpoints and must never send a real payment or notification in these runs.
function fault(adapter: TaskAdapter, scenario: 'false-success' | 'rollback'): TaskAdapter {
  let initial: Fields | undefined
  let submitting = false
  return {
    reset(fixture) {
      initial = undefined
      submitting = false
      return adapter.reset(fixture)
    },
    act: action => scenario === 'false-success' ? undefined : adapter.act(action),
    async beforeGrade() {
      await adapter.beforeGrade?.()
      submitting = true
    },
    async observe() {
      const current = await adapter.observe()
      initial ??= structuredClone(current)
      // The state reverted at submission. An independent log must survive.
      if (submitting && scenario === 'rollback') {
        const row = { ...initial }
        if (current.observedEvents !== undefined) row.observedEvents = current.observedEvents
        return row
      }
      return current
    },
    grade: (task,history) => adapter.grade(task,history),
    close: () => adapter.close?.()
  }
}

export function checkAdapter(task: Task, create: AdapterFactory, repeats = 2) {
  const actions = task.reference
  return runAdapterConformance(task,create,[
    { name:'false-success', actions, expected:'failed', factory:async () => fault(await create(),'false-success') },
    { name:'missing-evidence', actions, expected:'unverified', factory:async () => withoutEvidence(await create(),task.evidence[0]!) },
    { name:'rollback', actions, expected:'failed', factory:async () => fault(await create(),'rollback') },
    { name:'skipped-step', actions:actions.slice(0,-1), expected:'failed' }
  ],repeats)
}
