import { Ajv2020 } from 'ajv/dist/2020.js'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { compile, embedHtml, gradeEvidence, iframeSnippet, parseTask, previewSvg, replay,
  validateTask, walkthrough, type AdapterModule, type TaskAdapter } from '../src/index.js'
import { task } from './fixtures.js'

// Contract for the ScreenForge v0.3+ project fields emitted by TaskProof.
// scripts/check-screenforge.mjs additionally imports the released renderer.
const fraction = {type:'number',minimum:0,maximum:1}
const positive = {type:'integer',minimum:1}
const name = {type:'string',minLength:1}
const time = {type:'integer',minimum:0}
const range = {id:name,startMs:time,endMs:positive}
const object = (properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties)})
const array = (items:unknown,minItems=0)=>({type:'array',minItems,items})
const validate = new Ajv2020({allErrors:true}).compile(object({
  schemaVersion:{const:'1.0'}, id:name, name, createdAt:name, updatedAt:name,
  source:object({width:positive,height:positive,durationMs:positive,fps:positive,syntheticDemo:{const:false}}),
  stage:object({aspectRatio:{enum:['16:9','9:16']},windowFrame:name,paddingPct:time,clickRippleColor:{type:'string',pattern:'^#[A-Fa-f0-9]{6}$'}}),
  videoSegments:array(object({...range,sourceInMs:time,speed:{type:'number',exclusiveMinimum:0,maximum:8},muted:{type:'boolean'}}),1),
  zoomClips:array(object({...range,scale:{type:'number',minimum:1.1,maximum:3.5},focusX:fraction,focusY:fraction,
    followCursor:{type:'boolean'},springPreset:{enum:['snappy','smooth','cinematic','mechanical']}})),
  redactionMasks:array(object({id:name,x:fraction,y:fraction,width:{...fraction,exclusiveMinimum:0},
    height:{...fraction,exclusiveMinimum:0},color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}})),
  keystrokes:array(object({...range,keys:array(name,1),label:name,position:name})),
  webcam:object({enabled:{type:'boolean'},corner:name,shape:name,sizePct:positive}),
  audio:object({sampleRate:positive,captions:array(object({...range,text:name}))}),
  cursorTrack:object({version:{const:'1.0'},sourceWidth:positive,sourceHeight:positive,durationMs:positive,
    events:array(object({kind:{enum:['click','keydown']},tMs:time}))})
}))

async function fixture(name:string, release:string) {
  const path=resolve('examples',name)
  const spec=parseTask(readFileSync(join(path,'task.yaml'),'utf8'))
  const mod:AdapterModule=await import(pathToFileURL(join(path,'adapter.mjs')).href)
  if (!('createAdapter' in mod)) throw new Error('Expected a factory')
  const adapter=await mod.createAdapter({task:spec,release,gradeEvidence})
  try { return {spec, report:await replay(spec,adapter,spec.reference,release)} }
  finally { await adapter.close?.() }
}

for(const name of ['payment-idempotency','rbac-tenant-isolation']) {
  test(name+' compiles the actual observations into a valid timed, masked camera project',async()=>{
    const {spec,report}=await fixture(name,'buggy-release')
    const plan=walkthrough(spec,report)
    expect(validate(plan),JSON.stringify(validate.errors)).toBe(true)
    expect(plan.redactionMasks.length).toBeGreaterThanOrEqual(2)
    expect(new Set(plan.redactionMasks.map(m=>m.id)).size).toBe(plan.redactionMasks.length)
    expect(plan.redactionMasks.every(m=>m.x+m.width<=1 && m.y+m.height<=1)).toBe(true)
    expect(plan.cursorTrack.durationMs).toBe(plan.source.durationMs)
    expect(plan.cursorTrack.events.map(e=>[e.x,e.y])).toEqual(spec.guide.map(g=>g.focus))
    expect(plan.audio.captions.some(c=>/expected .*database .*failed/.test(c.text))).toBe(true)
    for (const list of [plan.zoomClips,plan.audio.captions]) {
      let previous=0
      for (const segment of list) {
        expect(segment.startMs).toBeGreaterThanOrEqual(previous)
        expect(segment.endMs).toBeGreaterThan(segment.startMs)
        expect(segment.endMs).toBeLessThanOrEqual(plan.source.durationMs)
        previous=segment.endMs
      }
    }
    for (const f of report.findings) {
      const shot=plan.zoomClips.find(c=>c.label.includes(f.evidence))
      expect(shot?.springPreset).toBe('snappy')
      expect(shot?.scale).toBeGreaterThan(1.45)
      expect([shot?.focusX,shot?.focusY]).toEqual(spec.guide[f.step-1]!.focus)
    }
    expect(validate({...plan,redactionMasks:[{...plan.redactionMasks[0],color:'#00000088'}]})).toBe(false)
    expect(validate({...plan,zoomClips:[{...plan.zoomClips[0],scale:3.51}]})).toBe(false)
    expect(()=>validateTask({...spec,capture:{...spec.capture,masks:[{field:'address',x:0.9,y:0,width:0.3,height:1}]}})).toThrow('inside')
    const missing=await fixture(name,'missing-evidence')
    expect(walkthrough(spec,missing.report).audio.captions.some(c=>c.text.includes('unverified'))).toBe(true)
  })
}

test('payment retry uses an independent ledger even when receipts match and compensation restores the balance',async()=>{
  const {report:good}=await fixture('payment-idempotency','fixed-release')
  const {report:bad}=await fixture('payment-idempotency','buggy-release')
  const {report:undo}=await fixture('payment-idempotency','rollback')
  expect(good.evidence.slice(1).map(e=>e.observed.toast)).toEqual(['已下单成功','已下单成功'])
  expect(good.evidence.map(e=>e.observed.toast)).toEqual(bad.evidence.map(e=>e.observed.toast))
  expect(bad.evidence.at(-1)?.observed).toMatchObject({charge_count:2,charged_cents:4980,deliveries:2})
  expect(bad.findings.map(f=>f.rule)).toEqual(['no_duplicate_charge','single_debit','exact_total'])
  expect(undo.evidence.at(-1)?.observed).toEqual(good.evidence.at(-1)?.observed)
  expect(undo.findings.map(f=>f.rule)).toEqual(['no_duplicate_charge'])
})

test('RBAC flags foreign writes before refresh and foreign reads on refresh, including restored records',async()=>{
  const {report:good}=await fixture('rbac-tenant-isolation','fixed-release')
  const {report:bad}=await fixture('rbac-tenant-isolation','buggy-release')
  const {report:undo}=await fixture('rbac-tenant-isolation','rollback')
  expect(good.evidence.map(e=>e.observed.toast)).toEqual(bad.evidence.map(e=>e.observed.toast))
  expect(bad.evidence[1]?.observed).toMatchObject({foreign_rows_visible:0,other_tenant_unchanged:false})
  expect(bad.evidence[2]?.observed).toMatchObject({visible_count:2,foreign_rows_visible:1})
  expect(bad.findings.map(f=>f.rule)).toEqual(expect.arrayContaining(['peer_unchanged','scoped_reads','never_cross_tenants']))
  expect(undo.evidence.at(-1)?.observed).toEqual(good.evidence.at(-1)?.observed)
  expect(undo.status).toBe('failed')
  expect(undo.findings.every(f=>f.rule==='never_cross_tenants')).toBe(true)
  expect(undo.evidence.at(-1)?.observedEvents?.map(e=>e.type)).toContain('tenant.foreign_read')
})

test('a minimal external trace can target measured controls, preserve reload evidence and omit private fields',async()=>{
  const spec=parseTask(JSON.stringify({
    goal:[{id:'saved',field:'count',equals:1},{id:'check',field:'email',equals:'right@private.test'}],
    invariants:[],evidence:['count','email'],reference:[{type:'save'}],allowedActions:['save','shortcut'],
    fixture:{secret:'fixture-canary'}
  }))
  let n=0
  const adapter:TaskAdapter={
    reset(){n=0},
    act(){n=1},
    beforeGrade(){n=2},
    observe(){return { count:n,email:'private@private.test', secret:'observer-canary',
      taskproof_capture:{width:390,height:844,focus:[0.25,0.8]} }},
    grade:gradeEvidence
  }
  const dir=mkdtempSync(join(process.cwd(),'.test-outputs-'))
  try {
    const result=await compile(spec,adapter,dir,'v-test',{embed:true,walkthrough:true,
      actions:[{type:'shortcut',input:{secret:'input-canary'}}]})
    expect(result.report.status).toBe('failed')
    expect(result.files).toEqual(expect.arrayContaining(['embed.html','iframe.html','embed-preview.svg','solution.sforge.json']))
    const plan=walkthrough(spec,result.report)
    expect(validate(plan)).toBe(true)
    expect(plan.cursorTrack.events).toEqual([{kind:'click',tMs:900,x:0.25,y:0.8}])
    expect(plan.zoomClips[0]!.label).toContain('shortcut')
    expect(plan.zoomClips.at(-1)).toMatchObject({focusX:0.25,focusY:0.8,springPreset:'snappy'})
    expect(plan.stage.aspectRatio).toBe('9:16')
    expect(plan.audio.captions.at(-2)?.text).toContain('expected 1 · database 2')
    const publicAssets=result.files.filter(name=>!name.startsWith('regression.'))
    for (const name of publicAssets) expect(readFileSync(join(dir,name),'utf8')).not.toMatch(/private\.test|canary/)
    expect(result.iframe).toBe(iframeSnippet(spec))
    const bad=structuredClone(result.report)
    bad.evidence[1]!.observed.taskproof_capture={width:390,height:844,focus:[2,3]}
    expect(()=>walkthrough(spec,bad)).toThrow('coordinates')
  } finally { rmSync(dir,{recursive:true,force:true}) }
})

test('an embed keeps markup inert and previews have no external scripts or events',async()=>{
  const {spec,report}=await fixture('payment-idempotency','buggy-release')
  spec.title.en='</script><img src=x onerror=alert(1)>'
  const html=embedHtml(spec,[report])
  expect(html).not.toContain(spec.title.en)
  expect(html).not.toMatch(/<script[^>]+src=|localStorage|fetch\(|postMessage\(/)
  expect(html).toContain('default-src')
  expect(iframeSnippet(spec)).toContain('sandbox="allow-scripts"')
  expect(iframeSnippet(spec)).not.toContain('<img')
  expect(previewSvg(spec,report)).not.toMatch(/<script|<image|<foreignObject|<img|href=/i)
  expect(()=>walkthrough(task,report)).toThrow('another task')
})
