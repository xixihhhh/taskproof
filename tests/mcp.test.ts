import { expect,test } from 'vitest'
import { createMcp } from '../src/mcp/server.js'
import { teamAdapter } from '../examples/team-console/adapter.js'
import { waveAdapter } from '../examples/wave-lab/adapter.js'
import { task,wave } from './fixtures.js'

async function client(which: 'buggy-release'|'fixed-release'|'wave'='fixed-release') {
  const rpc=which==='wave'?await createMcp(wave,waveAdapter().adapter,'fixed-release'):
    await createMcp(task,teamAdapter(which).adapter,which)
  const call=async(name:string,args:Record<string,unknown>={})=>{
    const response=await rpc({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
    return JSON.parse(JSON.stringify(response))
  }
  return {rpc,call}
}
const action={action:'import_csv',input:{csv:'lee@example.test,viewer'}}
test('stdio handshake and the exact five tools',async()=>{
  const {rpc}=await client()
  expect(await rpc({jsonrpc:'2.0',method:'initialize',id:0})).toMatchObject({result:{serverInfo:{name:'taskproof',version:'0.3.1'}}})
  expect(await rpc({jsonrpc:'2.0',method:'notifications/initialized'})).toBeUndefined()
  const tools=JSON.parse(JSON.stringify(await rpc({jsonrpc:'2.0',method:'tools/list',id:2}))).result.tools
  expect(tools.map((t:{name:string})=>t.name)).toEqual(['get_task_brief','act_in_sandbox','submit_for_grading','explain_failure','diff_releases'])
  for (const tool of tools as Array<{annotations?: {title?: unknown; readOnlyHint?: unknown; destructiveHint?: unknown; idempotentHint?: unknown; openWorldHint?: unknown}}>) {
    expect(typeof tool.annotations?.title).toBe('string')
    expect((tool.annotations?.title as string).length).toBeGreaterThan(0)
    expect(typeof tool.annotations?.readOnlyHint).toBe('boolean')
    expect(typeof tool.annotations?.destructiveHint).toBe('boolean')
    expect(typeof tool.annotations?.idempotentHint).toBe('boolean')
    expect(typeof tool.annotations?.openWorldHint).toBe('boolean')
  }
})
test('brief discloses neither reference path nor grade source',async()=>{
  const {call}=await client()
  const brief=(await call('get_task_brief')).result.structuredContent
  expect(brief.id).toBe(task.id)
  for(const key of ['goal','invariants','reference','fixture','guide','evidence']) expect(brief).not.toHaveProperty(key)
})
test('cannot supply a grade, observation or new rule',async()=>{
  const {call}=await client('buggy-release')
  await call('act_in_sandbox',action)
  for(const injected of [{status:'passed'},{goal:[]},{evidence:[]},{observed:{role_after_reload:'viewer'}},{release:'fixed-release'}])
    expect((await call('submit_for_grading',injected)).result.isError).toBe(true)
  expect((await call('submit_for_grading')).result.structuredContent.status).toBe('failed')
  expect((await call('explain_failure')).result.structuredContent.explanation).toContain('E0002')
})
test('unexpected parameters and unauthorized actions are rejected',async()=>{
  const {call}=await client()
  expect((await call('write_task')).error.code).toBe(-32602)
  for(const candidate of [{action:'reset'},{action:'override'},{...action,grade:'passed'},{action:'invite',input:{expected:'viewer'}}])
    expect((await call('act_in_sandbox',candidate)).result.isError).toBe(true)
})
test('a comparison cannot reset the active session',async()=>{
  const {call}=await client()
  await call('act_in_sandbox',action)
  expect((await call('diff_releases')).result.structuredContent.categories).toContain('business')
  expect((await call('submit_for_grading')).result.structuredContent.status).toBe('passed')
})
test('an updated session does not explain a stale result',async()=>{
  const {call}=await client()
  await call('submit_for_grading')
  await call('act_in_sandbox',action)
  expect((await call('explain_failure')).result.isError).toBe(true)
})
test('a second application uses precisely the same tool vocabulary',async()=>{
  const {call}=await client('wave')
  await call('act_in_sandbox',{action:'quick_export',input:{from:2000,to:6000,muted:true}})
  expect((await call('submit_for_grading')).result.structuredContent.status).toBe('passed')
  expect((await call('diff_releases')).result.isError).toBe(true)
})
