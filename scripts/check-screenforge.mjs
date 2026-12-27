import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// Pass a verified ScreenForge release's dist/browser-engine.js. No server or media upload.
if (!process.argv[2]) throw new Error('Pass ScreenForge dist/browser-engine.js')
const engine = resolve(process.argv[2])
const sdk = await import(pathToFileURL(engine).href)
const bundle = await build({entryPoints:[engine],platform:'browser',target:'es2022',
  bundle:true,write:false,globalName:'screenforge',format:'iife'})
const dir = mkdtempSync(resolve('.test-screenforge-'))
const root = process.argv[3] ? resolve(process.argv[3]) : process.cwd()
let browser
try {
  browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-mock-keychain','--disable-background-networking']})
  const page = await browser.newPage({offline:true})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  for(const name of ['payment-idempotency','rbac-tenant-isolation']) {
    const base='examples/'+name+'/'
    for (const [release,code] of [['fixed-release',0],['buggy-release',1],['rollback',1],['missing-evidence',2]]) {
      const dest = join(dir,name,release)
      const child=spawnSync(process.execPath,['dist/src/cli/index.js','build',base+'task.yaml','--adapter',base+'adapter.mjs',
        '--release',release,'--walkthrough','--embed','--out',dest,'--json'],
        {cwd:root,encoding:'utf8',timeout:30_000,
          env:{...process.env,TASKPROOF_BROWSER:release==='buggy-release' ? 'chrome' : ''}})
      assert.equal(child.status,code,child.stderr)
      const {report}=JSON.parse(child.stdout)
      const project=JSON.parse(readFileSync(join(dest,'solution.sforge.json'),'utf8'))
      assert.equal(project.schemaVersion,sdk.SCREENFORGE_SCHEMA_VERSION)
      const validation=sdk.validateProject(project)
      assert.ok(validation.valid,validation.errors.join('\n'))
      const plan=sdk.normalizeProject(project)
      assert.equal(plan.audio.captions.length,project.audio.captions.length)
      assert.equal(plan.redactionMasks.length,3)
      assert.equal(plan.zoomClips.length,report.evidence.filter(e=>e.step>0 ||
        report.findings.some(f=>f.evidence===e.id)).length)
      assert.equal(plan.source.syntheticDemo,false)
      assert.ok(sdk.exportSrt(plan.audio.captions).includes('expected'))
      const frames=sdk.evaluateCameraTimeline(plan,30)
      assert.ok(frames.some(f=>f.activeCaption?.text.includes('expected')))
      if(code===1){
        const f=report.findings[0]
        const shot=plan.zoomClips.find(z=>z.label.includes(f.evidence))
        assert.equal(shot.springPreset,'snappy')
        const at=sdk.evaluateCameraAt(plan,shot.startMs+1200)
        assert.equal(at.activeZoomClipId,shot.id)
        assert.ok(at.scale>1.8)
        assert.ok(shot.focusX>=at.viewport.x && shot.focusX<=at.viewport.x+at.viewport.width)
        assert.ok(shot.focusY>=at.viewport.y && shot.focusY<=at.viewport.y+at.viewport.height)
      }
      if(release!=='buggy-release') continue
      const expected=name==='payment-idempotency' ? ['已下单成功','已下单成功'] : ['已保存','已刷新']
      assert.deepEqual(report.evidence.slice(1).map(e=>e.observed.toast),expected)
      for(const [index,entry] of report.evidence.slice(1).entries()){
        const shot=plan.zoomClips[index]
        assert.deepEqual([shot.focusX,shot.focusY],entry.observed.taskproof_capture.focus)
      }
      // Change only pixels inside the configured input rectangles. Render an unmasked
      // control to prove the changes are visible, then compare every sampled masked pixel.
      const result=await page.evaluate(p=>{
        const sf=window.screenforge
        // Each arm has an independent context. A cold canvas can change raster backend
        // after the first readback, even when it draws the exact same input twice.
        function renderer(color,masked) {
          const source=document.createElement('canvas'), stage=document.createElement('canvas')
          source.width=p.source.width; source.height=p.source.height
          stage.width=480; stage.height=270
          const src=source.getContext('2d'), ctx=stage.getContext('2d',{willReadFrequently:true})
          src.fillStyle='#eee';src.fillRect(0,0,source.width,source.height)
          src.fillStyle=color
          for(const m of p.redactionMasks){
            const rect=sf.sourceMaskBounds(m,source.width,source.height)
            src.fillRect(rect.x,rect.y,rect.width,rect.height)
          }
          return frame=>{
            sf.renderStageFrame(ctx,masked?p:{...p,redactionMasks:[]},frame,stage.width,stage.height,{videoEl:source})
            return ctx.getImageData(0,0,stage.width,stage.height).data
          }
        }
        const redMasked=renderer('#ff0000',true), blueMasked=renderer('#0000ff',true)
        const redControl=renderer('#ff0000',false), blueControl=renderer('#0000ff',false)
        const output={samples:0,controlChanges:0,leaks:0}
        for(const frame of sf.evaluateCameraTimeline(p,30)) {
          const a=redMasked(frame), b=blueMasked(frame)
          if(a.some((v,i)=>v!==b[i])) output.leaks++
          const c=redControl(frame), d=blueControl(frame)
          if(c.some((v,i)=>v!==d[i])) output.controlChanges++
          output.samples++
        }
        return output
      },plan)
      console.log('ScreenForge',sdk.SCREENFORGE_VERSION,name,'masked source comparisons',result)
      assert.ok(result.controlChanges>0)
      assert.equal(result.leaks,0)
    }
  }
  console.log('Verified 8 actual external runs through ScreenForge',sdk.SCREENFORGE_VERSION,'in Chrome',browser.version())
} finally {
  await browser?.close()
  rmSync(dir,{recursive:true,force:true})
}
