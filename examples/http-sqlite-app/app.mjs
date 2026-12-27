import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// This app knows no grading rules. Every release shows the same success toast.
const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Local basket</title>
<style>body{margin:12vh auto;padding:0 24px;max-width:28rem;font:18px system-ui;color:#183d34}
button{border:0;border-radius:8px;padding:14px 24px;font:inherit;background:#115344;color:white}
output{display:block;margin-top:1em}</style>
<h1>Local basket</h1><p>Green tea · $4</p>
<button data-testid="add">Add one</button><output data-testid="saved" aria-live="polite"></output>
<script>
const button = document.querySelector('button'), receipt = document.querySelector('output')
button.onclick = async () => {
  button.disabled = true
  try {
    const response = await fetch('add', {method:'POST',redirect:'error'})
    if (!response.ok) throw Error()
    receipt.dataset.revision = (await response.json()).revision
    receipt.textContent = 'Added one item'
  } catch { receipt.textContent = 'Could not save' }
  finally { button.disabled = false }
}
</script></html>`

export async function startApp(release) {
  const port = Number(process.env.TASKPROOF_PORT ?? '4314')
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a port from 1024 to 65535')
  const dir = mkdtempSync(join(tmpdir(),'taskproof-basket-'))
  const database = join(dir,'cart.sqlite')
  const root = '/' + randomUUID() + '/'
  const host = '127.0.0.1:'+port
  const origin = 'http://'+host
  let db, server
  async function close() {
    try {
      if (server?.listening) await new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
    } finally {
      try { db?.close() } finally { rmSync(dir,{recursive:true,force:true}) }
    }
  }
  try {
    db = new DatabaseSync(database)
    db.exec(`
      CREATE TABLE cart (count INTEGER, checkout INTEGER, revision INTEGER);
      INSERT INTO cart VALUES (0,0,0);
      CREATE TABLE audit (seq INTEGER PRIMARY KEY, type TEXT NOT NULL);
      CREATE TRIGGER log_checkout AFTER UPDATE OF checkout ON cart WHEN OLD.checkout != NEW.checkout
      BEGIN
        INSERT INTO audit(type) VALUES (CASE NEW.checkout WHEN 1 THEN 'checkout.started' ELSE 'checkout.reverted' END);
      END;
      CREATE TRIGGER no_edit BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;
      CREATE TRIGGER no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;
    `)
    const save = db.prepare('UPDATE cart SET count=count+?, revision=revision+1 RETURNING revision')
    server = createServer((req,res) => {
      // The next reset reuses this port with a new tenant. Never let a client
      // pool carry a socket across two short-lived servers.
      res.setHeader('Connection','close')
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
        res.writeHead(403).end()
        return
      }
      if (req.method === 'GET' && req.url === root) {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page)
      } else if (req.method === 'POST' && req.url === root+'add') {
        try {
          if (release === 'rollback') db.exec('UPDATE cart SET checkout=1; UPDATE cart SET checkout=0')
          const row = save.get(release === 'buggy-release' ? 0 : 1)
          res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(row))
        } catch { res.writeHead(500).end() }
      } else res.writeHead(404).end()
    })
    await new Promise((resolve,reject) => {
      server.once('error',reject)
      server.listen(port,'127.0.0.1',resolve)
    })
    return { url: origin+root, database, close }
  } catch (error) {
    await close()
    throw error
  }
}
