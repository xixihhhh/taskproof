import { test, expect } from 'vitest'
import { parseTask, validateActions, validateTask, diffTasks, diffReports, runExample, walkthrough, guideMarkdown, junit,
  reportMarkdown, compile, practiceHtml, type Task } from '../src/index.js'
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { teamAdapter } from '../examples/team-console/adapter.js'
import { task, wave } from './fixtures.js'

function change(mutator:(copy:Task)=>void) { const copy=structuredClone(task);mutator(copy);return copy }

test('round trips through JSON without numeric or structural drift',()=>expect(parseTask(JSON.stringify(task))).toEqual(task))
test('rejects undeclared overrides and alternative versions',()=>{
  expect(()=>validateTask({...task, passed:true})).toThrow('Invalid task')
  expect(()=>validateTask({...task,schemaVersion:'taskproof.task.v0'})).toThrow('Invalid task')
})
test('rejects a check that cannot be observed',()=>expect(()=>validateTask(change(t=>t.evidence.shift()))).toThrow('Undeclared'))
test('rejects duplicate rule identities',()=>expect(()=>validateTask(change(t=>t.goal[0]!.id=t.invariants[0]!.id))).toThrow('Duplicate'))
test('rejects entry actions not authorized by the task',()=>{
  expect(()=>validateTask(change(t=>t.allowedActions.shift()))).toThrow('reference')
})
test('external action lists use the same closed scalar schema as the reference',()=>{
  expect(validateActions(task.reference)).toEqual(task.reference)
  for (const input of [{quantity:[1]},{quantity:{value:1}},{quantity:Infinity},{constructor:'x'}])
    expect(()=>validateActions([{type:'add',input}])).toThrow('scalar')
  expect(()=>validateActions([{type:'add',observedEvents:[]}])).toThrow('scalar')
})
test('rejects detached guide anchors and locations outside the screen',()=>{
  expect(()=>validateTask(change(t=>t.guide[1]!.anchor='another'))).toThrow('guide')
  expect(()=>validateTask(change(t=>t.guide[0]!.focus[0]=1.1))).toThrow('Invalid')
})
test('requires both languages',()=>{
  expect(()=>validateTask({...task,title:{en:'only'}})).toThrow('Invalid task')
})
test('four fields suffice for a regression, defaults round-trip and do not select an app',()=>{
  const {goal,invariants,evidence,reference} = task
  const minimal = {goal,invariants,evidence,reference}
  const result = parseTask(JSON.stringify(minimal))
  expect(result).toMatchObject({adapter:'external',outputs:['regression'],fixture:{},guide:[],
    allowedActions:['open_menu','invite']})
  expect(validateTask(result)).toEqual(result)
  expect(validateTask({...minimal,outputs:['regression']})).toEqual(result)
  expect(validateTask({...minimal,invariants:[]})).toMatchObject({invariants:[]})
  expect(()=>validateTask({...minimal,allowedActions:['invite']})).toThrow('reference')
  for (const output of ['practice','guide','walkthrough']) {
    expect(()=>validateTask({...task,outputs:['regression',output],guide:undefined})).toThrow('Invalid task')
    expect(()=>validateTask({...task,outputs:[output],guide:[]})).toThrow('Invalid task')
  }
})
test('event rules are only allowed as named, unambiguous invariants',()=>{
  const rule={id:'no_checkout',events:['cart.checkout']}
  expect(validateTask({...task,invariants:[rule]}).invariants).toEqual([rule])
  for (const invalid of [{...rule,events:[]},{...rule,events:['../bad']},{...rule,equals:false},
    {...rule,events:['a','a']},{...rule,events:'cart.checkout'}]) {
    expect(()=>validateTask({...task,invariants:[invalid]})).toThrow('Invalid task')
  }
  expect(()=>validateTask({...task,goal:[rule]})).toThrow('Invalid task')
})
test('practice capability is checked before a custom adapter can touch its app',async()=>{
  let reset=false
  const adapter={...teamAdapter().adapter,reset(){reset=true}}
  await expect(compile({...task,adapter:'custom'},adapter,'unreachable')).rejects.toThrow('renderer')
  expect(reset).toBe(false)
})
test('blocks aliases, duplicate keys and object-prototype names',()=>{
  expect(()=>parseTask('root: &a [abc]\ncopy: *a')).toThrow()
  expect(()=>parseTask('id: x\nid: y')).toThrow()
  expect(()=>parseTask('fixture: { constructor: x }')).toThrow('Unsupported')
})
test('rejects unknown outputs and empty goals',()=>{
  expect(()=>validateTask({...task,outputs:['upload']})).toThrow('Invalid')
  expect(()=>validateTask({...task,goal:[]})).toThrow('Invalid')
})
test('unchanged builds have an empty plan',()=>{
  expect(diffTasks(task,structuredClone(task))).toEqual({changes:[],categories:[],rebuild:[]})
})
test('style changes preserve tests and documentation',()=>{
  const plan=diffTasks(task,change(t=>t.style!.accent='#202327'))
  expect(plan.categories).toEqual(['style'])
  expect(plan.rebuild).toEqual(['practice','walkthrough'])
})
test('locator changes name the exact guide step',()=>{
  const plan=diffTasks(task,change(t=>t.guide[1]!.selector='#invite-new'))
  expect(plan.categories).toEqual(['locator'])
  expect(plan.changes[0]?.path).toBe('guide.1.selector')
  expect(plan.rebuild).toEqual(['practice','walkthrough'])
})
test('business checks invalidate grading independently of text',()=>{
  const plan=diffTasks(task,change(t=>t.goal[0]!.equals='editor'))
  expect(plan.categories).toEqual(['business'])
  expect(plan.rebuild).toEqual(['practice','regression','walkthrough'])
})
test('output filtering produces a minimal list',()=>{
  const previous=change(t=>t.outputs=['guide'])
  expect(diffTasks(previous,task).rebuild).toEqual(['practice','regression','walkthrough'])
  expect(diffTasks(task,previous).rebuild).toEqual([])
})
test('two runs isolate a real persisted role change',async()=>{
  const a=await runExample(task,'fixed-release')
  const b=await runExample(task,'buggy-release')
  const plan=diffReports(a,b)
  expect(plan.changes).toContainEqual({path:'steps.2.role_after_reload',category:'business',before:'viewer',after:'admin'})
  expect(plan.rebuild).toEqual(['practice','regression','walkthrough'])
  expect(()=>diffReports(a,{...b,task:'other'})).toThrow('same task')
})
test('observed locator and style differences do not invalidate business rules',async()=>{
  const a=await runExample(task,'fixed-release')
  const b=structuredClone(a)
  b.evidence[0]!.observed.locator='moved'
  b.evidence[0]!.observed.style='larger'
  expect(diffReports(a,b).categories).toEqual(['locator','style'])
})
test('ScreenForge plan has ordered normalized events, keys and real-input semantics',()=>{
  const p=walkthrough(task)
  expect(p.schemaVersion).toBe('1.0')
  expect(p.source.syntheticDemo).toBe(false)
  expect(p.source).not.toHaveProperty('videoPath')
  expect(p.keystrokes[0]?.keys).toEqual(['Enter'])
  expect(p.cursorTrack.events.at(-1)?.kind).toBe('keydown')
  expect(p.cursorTrack.events.every(e=>e.tMs<p.source.durationMs)).toBe(true)
  expect(p.zoomClips.every(c=>c.focusX>=0&&c.focusX<=1&&c.focusY>=0&&c.focusY<=1)).toBe(true)
  expect(walkthrough(wave).zoomClips.length).toBe(3)
})
test('bilingual guide anchors come from the task',()=>{
  expect(guideMarkdown(task,'zh')).toContain(task.guide[1]!.copy.zh)
  expect(guideMarkdown(task,'en')).toContain(task.guide[1]!.copy.en)
})
test('JUnit never treats absent evidence as success',async()=>{
  const missing=await runExample(task,'fixed-release',undefined,undefined,'role_after_reload')
  expect(junit(missing)).toContain('errors="1"')
  expect(junit(missing)).toContain('<error ')
  const bad=await runExample(task,'buggy-release')
  expect(junit(bad)).toContain('failures="1"')
  expect(junit(bad)).toContain('&quot;admin&quot;')
  expect(reportMarkdown(bad)).toContain('E0003')
})
test('standalone bundle cannot be broken out of by a task title',()=>{
  const custom=change(t=>t.title.en='</script><script>throw 1</script>')
  const html=practiceHtml(custom,'fixed-release')
  expect(html).not.toContain(custom.title.en)
  expect(html).toContain('\\u003c/script>')
  expect(html).not.toMatch(/<script src=/)
})
test('compiler writes real readbacks and honors the selected output set',async()=>{
  const dir=mkdtempSync(join(process.cwd(),'.test-'))
  try {
    const r=await compile(change(t=>t.outputs=['regression']),teamAdapter('buggy-release').adapter,dir,'buggy-release')
    expect(r.report.status).toBe('failed')
    expect(readdirSync(dir).sort()).toEqual(['regression.json','regression.junit.xml','regression.md'])
    expect(JSON.parse(readFileSync(join(dir,'regression.json'),'utf8'))).toEqual(r.report)
  } finally {rmSync(dir,{recursive:true,force:true})}
})
