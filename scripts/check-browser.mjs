import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Real controls and a fresh SQLite reader. A second bind verifies cleanup
// immediately after every outcome, including missing evidence and rollback.
const port = Number(process.env.TASKPROOF_PORT ?? 4314)
const base = 'examples/http-sqlite-app/'
for (const viewport of ['desktop','mobile']) {
  for (const [release,expected] of [['fixed-release',0],['buggy-release',1],['rollback',1],['missing-evidence',2]]) {
    const out = mkdtempSync('.test-browser-')
    try {
      const r = spawnSync(process.execPath,[
        'dist/src/cli/index.js','build',base+'task.yaml','--adapter',base+'adapter.mjs','--release',release,
        '--walkthrough','--out',out,'--json'
      ],{encoding:'utf8',timeout:90_000,env:{...process.env,TASKPROOF_BROWSER:'chrome',TASKPROOF_VIEWPORT:viewport}})
      assert.equal(r.status,expected,r.stderr)
      const { report } = JSON.parse(r.stdout)
      const project = JSON.parse(readFileSync(join(out,'solution.sforge.json'),'utf8'))
      const camera = report.evidence[2].observed.taskproof_capture
      assert.deepEqual([project.source.width,project.source.height],viewport==='mobile' ? [390,844] : [1440,900])
      assert.deepEqual([project.zoomClips[1].focusX,project.zoomClips[1].focusY],camera.focus)
      assert.notDeepEqual(camera.focus,[0.5,0.5])
      if (release==='buggy-release') {
        assert.equal(project.zoomClips[1].springPreset,'snappy')
        assert.ok(project.audio.captions.some(c=>c.text.includes('expected 2 · database 0')))
      }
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
      console.log(viewport,release,report.status,'exit',expected,'measured focus',camera.focus,'port released')
    } finally { rmSync(out,{recursive:true,force:true}) }
  }
}
