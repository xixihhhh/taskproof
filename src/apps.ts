import { teamAdapter } from '../examples/team-console/adapter.js'
import { waveAdapter } from '../examples/wave-lab/adapter.js'
import type { Release } from '../examples/team-console/app.js'
import type { RecordStore } from './core/store.js'
import type { Action, Task } from './spec/types.js'
import { replay, type TaskAdapter } from './core/runtime.js'
export type { Release }

export function releaseName(value: string): Release {
  if (value !== 'fixed-release' && value !== 'buggy-release') throw new Error('Unknown release: '+value)
  return value
}
export function createApp(task: Task, release: string, store?: RecordStore, external?: TaskAdapter) {
  if (external) return { adapter: external }
  if (task.adapter === 'team-console') return teamAdapter(releaseName(release),store)
  if (task.adapter === 'wave-lab') {
    if (release !== 'fixed-release') throw new Error('Wave Lab only has fixed-release')
    return waveAdapter(store)
  }
  throw new Error('No built-in adapter for '+task.adapter+'. Pass --adapter ./adapter.mjs with a trusted local file.')
}

// Host-only fault injection. No participant tool exposes this option.
export function withoutEvidence(adapter: TaskAdapter, field: string): TaskAdapter {
  return {
    reset: f => adapter.reset(f),
    act: a => adapter.act(a),
    grade: (t,h) => adapter.grade(t,h),
    beforeGrade: () => adapter.beforeGrade?.(),
    close: () => adapter.close?.(),
    async observe() {
      const row = { ...await adapter.observe() }
      delete row[field]
      return row
    }
  }
}
export function runExample(task: Task, release: Release, store?: RecordStore, actions?: Action[], missing?: string) {
  const {adapter} = createApp(task, release, store)
  if (missing && !task.evidence.includes(missing)) throw new Error('Unknown evidence field')
  return replay(task, missing ? withoutEvidence(adapter,missing) : adapter, actions, release)
}
