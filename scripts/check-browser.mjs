import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:net'

// Real controls and a fresh SQLite reader. A second bind verifies cleanup
// immediately after every outcome, including missing evidence and rollback.
const port = Number(process.env.TASKPROOF_PORT ?? 4314)
const base = 'examples/http-sqlite-app/'
for (const viewport of ['desktop','mobile']) {
  for (const [release,expected] of [['fixed-release',0],['buggy-release',1],['rollback',1],['missing-evidence',2]]) {
    const r = spawnSync(process.execPath,[
      'dist/src/cli/index.js','test',base+'task.yaml','--adapter',base+'adapter.mjs','--release',release,'--json'
    ],{encoding:'utf8',timeout:90_000,env:{...process.env,TASKPROOF_BROWSER:'chrome',TASKPROOF_VIEWPORT:viewport}})
    assert.equal(r.status,expected,r.stderr)
    const report = JSON.parse(r.stdout)
    assert.equal(report.status,['passed','failed','unverified'][expected])
    assert.equal(report.evidence.at(-1).observed.count,release==='buggy-release' ? 0 : 2)
    assert.deepEqual(report.evidence.map(e=>e.observed.revision),[0,1,2])
    if (release==='rollback') {
      assert.equal(report.evidence.at(-1).observed.checkout,false)
      assert.equal(report.findings[0].rule,'no_transient_checkout')
    }
    const probe = createServer()
    await new Promise((resolve,reject)=>{
      probe.once('error',reject)
      probe.listen(port,'127.0.0.1',()=>probe.close(resolve))
    })
    console.log(viewport,release,report.status,'exit',expected,'port released')
  }
}
