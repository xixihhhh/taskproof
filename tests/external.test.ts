import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkAdapter, gradeEvidence, parseTask, replay, type AdapterModule, type TaskAdapter } from '../src/index.js'
import { createMcp } from '../src/mcp/server.js'

async function example(name:string) {
  const base = resolve('examples',name)
  const task = parseTask(readFileSync(resolve(base,'task.yaml'),'utf8'))
  const mod: AdapterModule = await import(pathToFileURL(resolve(base,'adapter.mjs')).href)
  async function create(release = 'fixed-release'): Promise<TaskAdapter> {
    const context={task,release,gradeEvidence}
    if ('createAdapter' in mod) return mod.createAdapter(context)
    return typeof mod.TaskAdapter === 'function' ? new mod.TaskAdapter(context) : mod.TaskAdapter
  }
  async function run(release: string) {
    const adapter=await create(release)
    try { return await replay(task,adapter) }
    finally { await adapter.close?.() }
  }
  return {task,create,run}
}

for (const name of ['cart','http-sqlite-app','voice-bargein','payment-idempotency','rbac-tenant-isolation']) {
  test(name+' replays three grades and five controls, 20 times per control',async()=>{
    const {task,create,run}=await example(name)
    const cases=await checkAdapter(task,create,20)
    expect(cases.map(c=>c.matches)).toEqual([20,20,20,20,20])
    expect(cases.map(c=>c.status)).toEqual(['passed','failed','unverified','failed','failed'])
    expect((await run('fixed-release')).status).toBe('passed')
    expect((await run('buggy-release')).status).toBe('failed')
    expect((await run('missing-evidence')).status).toBe('unverified')
  },30_000)
}

test('real SQLite trigger survives checkout and reversal before the response', async()=>{
  const {run}=await example('http-sqlite-app')
  const report=await run('rollback')
  expect(report.status).toBe('failed')
  expect(report.evidence.at(-1)?.observed).toEqual({count:2,checkout:false,revision:2})
  expect(report.evidence[1]?.observedEvents).toEqual([
    {seq:1,type:'checkout.started'},{seq:2,type:'checkout.reverted'}
  ])
  expect(report.findings.map(f=>f.evidence)).toEqual(['E0002','E0003'])
})

test('an interrupted turn reconciles terminal, history and immutable order receipts',async()=>{
  const {run}=await example('voice-bargein')
  const good=await run('fixed-release')
  const bad=await run('buggy-release')
  expect(bad.evidence.at(-1)?.observed).toEqual(good.evidence.at(-1)?.observed)
  expect(bad.evidence.at(-1)?.observed).toMatchObject({active_orders:1,played_samples:3200,history:['greeting','confirmation']})
  expect(bad.evidence.at(-1)?.observedEvents?.map(e=>e.type)).toEqual(['order.committed','order.duplicate','order.reversed'])
  expect(bad.findings).toEqual([expect.objectContaining({rule:'no_duplicate_order',evidence:'E0003'})])
  expect((await run('missing-evidence')).findings[0]?.field).toBe('played_samples')
  expect((await run('history-drift')).findings.map(f=>f.rule)).toContain('no_unplayed_history')
})

test('MCP derives external input shapes without exposing reference values or accepting paths',async()=>{
  const {task,create}=await example('voice-bargein')
  const handle=await createMcp(task,await create(),'fixed-release')
  async function call(name:string,args:unknown={}) {
    const response=await handle({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
    return JSON.parse(JSON.stringify(response)).result
  }
  const brief=(await call('get_task_brief')).structuredContent
  expect(brief.context.inputFields).toEqual({queue_reply:[],interrupt:['at_sample']})
  expect(JSON.stringify(brief)).not.toContain('3200')
  await call('act_in_sandbox',{action:'queue_reply'})
  for (const input of [{at_sample:'3200'},{at_sample:3200,adapter:'./evil.mjs'},{url:'https://example.test'},{}])
    expect((await call('act_in_sandbox',{action:'interrupt',input})).isError).toBe(true)
  expect((await call('act_in_sandbox',{action:'interrupt',input:{at_sample:3200}})).structuredContent.step).toBe(2)
  expect((await call('submit_for_grading',{observedEvents:[]})).isError).toBe(true)
  expect((await call('submit_for_grading')).structuredContent.status).toBe('passed')
})
