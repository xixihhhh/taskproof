import { DatabaseSync } from 'node:sqlite'
import type { RecordStore } from './store.js'

// The default SQLite database is private to the current execution.
export function sqliteStore(filename = ':memory:'): RecordStore & { close(): void } {
  const db = new DatabaseSync(filename)
  db.exec('CREATE TABLE IF NOT EXISTS taskproof_state(id INTEGER PRIMARY KEY, payload TEXT NOT NULL)')
  const select = db.prepare('SELECT payload FROM taskproof_state WHERE id = 1')
  const save = db.prepare('INSERT OR REPLACE INTO taskproof_state VALUES(1, ?)')
  return {
    read: () => select.get()?.payload as string | undefined ?? null,
    write(value) { save.run(value) },
    close() { db.close() }
  }
}
