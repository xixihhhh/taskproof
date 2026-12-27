import { mkdtempSync,rmSync,readFileSync,existsSync,writeFileSync,symlinkSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const tmp=mkdtempSync(join(process.cwd(),'.package-'))
const npm=process.platform==='win32'?'npm.cmd':'npm'
function invoke(cmd,args,cwd=tmp,expected=0,input='') {
  const result=spawnSync(cmd,args,{encoding:'utf8',cwd,input,shell:process.platform==='win32',timeout:90000})
  assert.equal(result.status,expected,cmd+' '+args.join(' ')+' '+result.stderr+' '+result.stdout)
  return result.stdout.trim()
}
try {
  const [packed]=JSON.parse(invoke(npm,['pack','--json','--pack-destination',tmp],process.cwd()))
  invoke(npm,['install','--prefix',tmp,'--ignore-scripts','--no-audit','--no-fund','--no-package-lock',join(tmp,packed.filename)])
  const file=join(tmp,'node_modules','.bin',process.platform==='win32'?'taskproof.cmd':'taskproof')
  const run=(args,code=0)=>invoke(file,args,tmp,code)
  const version = JSON.parse(readFileSync('package.json','utf8')).version
  assert.equal(run(['--version']),version)
  assert.equal(JSON.parse(readFileSync(join(tmp,'node_modules/taskproof/server.json'),'utf8')).version,version)
  assert.match(run(['--help']),/taskproof <command>/)
  run(['init'])
  run(['init'],3)
  const cases=JSON.parse(run(['demo','--json']))
  assert.equal(cases.length,8)
  assert.ok(cases.every(row=>row.matched))
  const error=JSON.parse(run(['test','task.yaml','--release','buggy-release','--json'],1))
  assert.equal(error.findings[0].actual,'admin')
  const missing=JSON.parse(run(['test','task.yaml','--missing-evidence','role_after_reload','--json'],2))
  assert.equal(missing.status,'unverified')
  run(['build','task.yaml','--out','good'])
  run(['build','task.yaml','--release','buggy-release','--out','bad'],1)
  for(const filename of ['practice.html','regression.json','regression.junit.xml','regression.md',
    'guide.en.md','guide.zh-CN.md','solution.sforge.json']){
    assert.ok(existsSync(join(tmp,'good',filename)),filename)
  }
  assert.match(run(['explain','bad/regression.json']),/role_after_reload: expected "viewer", got "admin"/)
  assert.deepEqual(JSON.parse(run(['diff','good/regression.json','bad/regression.json'])).categories,['business'])
  run(['build','--example','wave-lab','--out','wave'])
  assert.equal(readFileSync(join(tmp,'wave','result.wav')).length,8044)
  const requests=[
    {method:'initialize',params:{protocolVersion:'2025-11-25'}},
    {method:'tools/list'},
    {method:'tools/call',params:{name:'act_in_sandbox',arguments:{action:'import_csv',input:{csv:'lee@example.test,viewer'}}}},
    {method:'tools/call',params:{name:'submit_for_grading',arguments:{status:'passed'}}},
    {method:'tools/call',params:{name:'submit_for_grading',arguments:{}}}
  ].map((r,i)=>JSON.stringify({id:i,jsonrpc:'2.0',...r})).join('\n')+'\n'
  const responses=invoke(file,['mcp','--release','buggy-release'],tmp,0,requests).split('\n').map(s=>JSON.parse(s))
  assert.equal(responses[1].result.tools.length,5)
  assert.equal(responses[3].result.isError,true)
  assert.equal(responses[4].result.structuredContent.status,'failed')
  const example = name => {
    const folder = 'node_modules/taskproof/examples/'+name
    return [folder+'/task.yaml','--adapter',folder+'/adapter.mjs']
  }
  const cart=example('cart')
  for(const name of ['cart','http-sqlite-app','voice-bargein','payment-idempotency','rbac-tenant-isolation']) {
    const args=example(name)
    for(const [release,code] of [['fixed-release',0],['buggy-release',1],['missing-evidence',2]]) {
      const r=JSON.parse(run(['test',...args,'--release',release,'--json'],code))
      assert.equal(r.status,['passed','failed','unverified'][code])
    }
    const controls=JSON.parse(run(['adapter-check',...args,'--repeat','2','--json']))
    assert.deepEqual(controls.map(c=>c.status),['passed','failed','unverified','failed','failed'])
  }
  for(const name of ['payment-idempotency','rbac-tenant-isolation']) {
    const dest='proof-'+name
    const result=JSON.parse(run(['build',...example(name),'--release','buggy-release','--embed','--walkthrough','--out',dest,'--json'],1))
    assert.equal(result.report.status,'failed')
    for(const asset of ['embed.html','embed-preview.svg','iframe.html','solution.sforge.json'])
      assert.ok(existsSync(join(tmp,dest,asset)))
    assert.match(result.iframe,/sandbox="allow-scripts"/)
    const project=JSON.parse(readFileSync(join(tmp,dest,'solution.sforge.json'),'utf8'))
    assert.ok(project.redactionMasks.length>=2)
    assert.ok(project.audio.captions.some(c=>c.text.includes('failed')))
    assert.ok(project.zoomClips.some(c=>c.springPreset==='snappy'))
    run(['test',...example(name),'--release','rollback'],1)
  }
  run(['test',...cart,'--actions','node_modules/taskproof/examples/cart/shortcut.json'])
  run(['test',...cart,'--release','rollback'],1)
  run(['test',...cart,'--missing-evidence','observedEvents'],2)
  run(['adapter-check',...cart,'--release','buggy-release'],1)
  run(['build',...cart,'--out','basket'])
  assert.equal(JSON.parse(readFileSync(join(tmp,'basket/regression.json'),'utf8')).status,'passed')
  assert.ok(existsSync(join(tmp,'basket/guide.zh-CN.md')))
  const rpc=[
    {name:'get_task_brief',arguments:{}},
    {name:'act_in_sandbox',arguments:{action:'set_two',adapter:'evil.mjs'}},
    {name:'act_in_sandbox',arguments:{action:'set_two'}},
    {name:'submit_for_grading',arguments:{}}
  ].map((params,i)=>JSON.stringify({id:i,jsonrpc:'2.0',method:'tools/call',params})).join('\n')+'\n'
  const results=invoke(file,['mcp',...cart],tmp,0,rpc).split('\n').map(l=>JSON.parse(l).result)
  assert.equal(results[0].structuredContent.id,'cart.two')
  assert.equal(results[1].isError,true)
  assert.equal(results[3].structuredContent.status,'passed')
  writeFileSync(join(tmp,'minimal.yaml'),[
    'goal: [{id: saved, field: count, equals: 2}]','invariants: []','evidence: [count]',
    'reference: [{type: add}, {type: add}]'
  ].join('\n'))
  run(['test','minimal.yaml','--adapter',cart[2]])
  // Compile the installed declaration graph as a downstream NodeNext consumer.
  // The repository itself uses skipLibCheck and cannot catch broken .d.ts imports.
  writeFileSync(join(tmp,'consumer.mts'),[
    "import { loadAdapter, validateTask, replay, type TaskSource, type TaskAdapter } from 'taskproof'",
    "const spec: TaskSource = {goal:[{id:'saved',field:'count',equals:2}],invariants:[{id:'safe',events:['checkout.started']}],",
    "  evidence:['count'],reference:[{type:'add'},{type:'add'}]}",
    "const task=validateTask(spec)",
    "const adapter: TaskAdapter=await loadAdapter("+JSON.stringify(cart[2])+",task)",
    "try { if ((await replay(task,adapter)).status!=='passed') throw Error('SDK replay failed') }",
    "finally { await adapter.close?.() }"
  ].join('\n'))
  invoke(process.execPath,[join(process.cwd(),'node_modules/typescript/bin/tsc'),
    '--module','nodenext','--target','es2022','--strict','--types','node','consumer.mts'])
  invoke(process.execPath,['consumer.mjs'])
  // Object exports, process isolation, failure cleanup and preflight.
  writeFileSync(join(tmp,'object.mjs'),[
    "import {gradeEvidence} from 'taskproof'",
    "import {writeFileSync} from 'node:fs'",
    "console.log('This must not leak to MCP or JSON')",
    "export const TaskAdapter={reset(){this.n=0},act(){this.n++},observe(){return {count:this.n}},",
    "  grade:gradeEvidence, close(){writeFileSync('closed','yes')}}"
  ].join('\n'))
  assert.equal(JSON.parse(run(['test','minimal.yaml','--adapter','object.mjs','--json'])).status,'passed')
  assert.equal(readFileSync(join(tmp,'closed'),'utf8'),'yes')
  writeFileSync(join(tmp,'fault.mjs'),[
    "import {writeFileSync} from 'node:fs'",
    "export function createAdapter({gradeEvidence}){return {reset(){writeFileSync('touched','yes')},",
    "  act(){throw Error('stop')},observe(){return {}},grade:gradeEvidence,close(){writeFileSync('released','yes')}}}"
  ].join('\n'))
  run(['build','task.yaml','--adapter','fault.mjs'],3)
  assert.equal(existsSync(join(tmp,'touched')),false)
  run(['test','minimal.yaml','--adapter','fault.mjs'],3)
  assert.ok(existsSync(join(tmp,'released')))
  symlinkSync(join(tmp,'object.mjs'),join(tmp,'linked.mjs'))
  for (const invalid of ['linked.mjs','../object.mjs','https://example.test/app.mjs','file:///object.mjs',
    join(tmp,'object.mjs'),'./node_modules/../object.mjs','object.mjs?mode=unsafe']) {
    run(['test','minimal.yaml','--adapter',invalid],3)
  }
  console.log(packed.filename+': install, strict SDK consumer, 8 demos, 5 external adapters, controls, exit codes, compiler, diff, explain, WAV, MCP and cleanup OK')
} finally { rmSync(tmp,{recursive:true,force:true}) }
