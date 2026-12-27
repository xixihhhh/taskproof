import { mkdtempSync,rmSync,readFileSync,existsSync } from 'node:fs'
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
  assert.equal(run(['--version']),'0.1.0')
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
  console.log(packed.filename+': install, bin, init, 8 scenarios, exit codes, compiler, diff, explain, WAV and MCP OK')
} finally { rmSync(tmp,{recursive:true,force:true}) }
