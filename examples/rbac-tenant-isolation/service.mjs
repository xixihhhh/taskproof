import { DatabaseSync } from 'node:sqlite'

// The same record ID is deliberately valid in both workspaces.
// The actor and tenant are resolved by the service, never supplied by an action.
export function workspaceService(file, release, role) {
  if (role !== 'editor' && role !== 'viewer') throw new Error('Unknown workspace role')
  const db = new DatabaseSync(file)
  try {
    db.exec(`
      CREATE TABLE records(tenant TEXT, id INTEGER, revision INTEGER, PRIMARY KEY(tenant,id)) WITHOUT ROWID;
      INSERT INTO records VALUES ('active',7,0), ('peer',7,0);
      CREATE TABLE screen(tenant TEXT, id INTEGER, revision INTEGER);
      INSERT INTO screen SELECT * FROM records WHERE tenant='active';
      CREATE TABLE session(role TEXT, refreshed INTEGER DEFAULT 0);
      CREATE TABLE audit(seq INTEGER PRIMARY KEY, type TEXT NOT NULL);
      CREATE TRIGGER log_write AFTER UPDATE ON records BEGIN
        INSERT INTO audit(type) VALUES(CASE WHEN NEW.tenant='active' THEN 'tenant.saved' ELSE 'tenant.foreign_write' END);
      END;
      CREATE TRIGGER log_read AFTER INSERT ON screen WHEN NEW.tenant!='active' BEGIN
        INSERT INTO audit(type) VALUES('tenant.foreign_read');
      END;
    `)
    db.prepare('INSERT INTO session(role) VALUES (?)').run(role)
  } catch (err) { db.close(); throw err }

  const unsafe = release === 'buggy-release' || release === 'rollback'
  return {
    dispatch(type) {
      db.exec('BEGIN IMMEDIATE')
      try {
        let toast
        if (type === 'save_record') {
          if (db.prepare('SELECT role FROM session').get().role !== 'editor') throw new Error('Editor role required')
          if (unsafe) db.prepare('UPDATE records SET revision=1 WHERE id=?').run(7)
          else db.prepare('UPDATE records SET revision=1 WHERE tenant=? AND id=?').run('active',7)
          if (release === 'rollback') db.exec("UPDATE records SET revision=0 WHERE tenant='peer' AND id=7")
          toast = '已保存'
        } else if (type === 'refresh_workspace') {
          db.exec('DELETE FROM screen')
          if (unsafe) db.prepare('INSERT INTO screen SELECT * FROM records WHERE id=?').run(7)
          else db.prepare('INSERT INTO screen SELECT * FROM records WHERE tenant=? AND id=?').run('active',7)
          if (release === 'rollback') db.exec("DELETE FROM screen WHERE tenant!='active'")
          db.exec('UPDATE session SET refreshed=1')
          toast = '已刷新'
        } else throw new Error('Unknown workspace action')
        db.exec('COMMIT')
        return toast
      } catch (err) { db.exec('ROLLBACK'); throw err }
    },
    visibleRows() { return db.prepare('SELECT tenant,id,revision FROM screen ORDER BY tenant').all() },
    close() { db.close() }
  }
}
