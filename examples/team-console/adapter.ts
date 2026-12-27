import { TeamConsole, type Release } from './app.js'
import { gradeEvidence, type TaskAdapter } from '../../src/core/runtime.js'
import { memoryStore, type RecordStore } from '../../src/core/store.js'

export function teamAdapter(release: Release = 'fixed-release', store: RecordStore = memoryStore()) {
  const app = new TeamConsole(store, release)
  const adapter: TaskAdapter = {
    reset: f => app.reset(f),
    act: a => app.act(a),
    observe: () => app.observe(),
    grade: gradeEvidence
  }
  return { app, adapter }
}
