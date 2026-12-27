import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { workspaceFile } from '../src/core/local-file.js'

const root = process.cwd()
const manifest = readFileSync('action.yml','utf8')
const metadata = parse(manifest)
const driver = metadata.runs.steps.find((s:{id:string})=>s.id==='gate')

test('the composite action pins dependencies and passes untrusted inputs only through env',()=>{
  expect(metadata.runs.using).toBe('composite')
  expect(driver.shell).toBe('bash')
  expect(driver.env.PROOF_TASK).toContain('inputs.task')
  expect(driver.env.PROOF_ADAPTER).toContain('inputs.adapter')
  expect(driver.run).not.toContain('$'+'{{')
  expect(manifest).not.toMatch(/upload-artifact|npx |npm install/)
  for (const step of metadata.runs.steps.filter((s:{uses:string})=>s.uses))
    expect(step.uses).toMatch(/^actions\/[a-z-]+@[a-f0-9]{40}$/)
})

function invoke(task:string, adapter='',release='fixed-release',event='push',workspace=root) {
  const temp=mkdtempSync(join(root,'.test-action-'))
  try {
    const summary=join(temp,'summary'),output=join(temp,'output')
    const result=spawnSync('bash',['-c',driver.run],{cwd:workspace,encoding:'utf8',timeout:10_000,env:{
      PATH:process.env.PATH,GITHUB_ACTION_PATH:root,GITHUB_EVENT_NAME:event,GITHUB_WORKSPACE:workspace,
      GITHUB_STEP_SUMMARY:summary,GITHUB_OUTPUT:output,GITHUB_TOKEN:'secret-canary',RUNNER_TEMP:temp,
      PROOF_TASK:task,PROOF_ADAPTER:adapter,PROOF_RELEASE:release
    }})
    const outputs=Object.fromEntries(readFileSync(output,'utf8').trim().split('\n').map(l=>l.split('=')))
    expect(outputs.junit.startsWith(temp+'/taskproof-junit-')).toBe(true)
    const xml=readFileSync(outputs.junit,'utf8')
    const markdown=readFileSync(summary,'utf8')
    expect(markdown).toContain(xml.trim())
    expect(markdown).toContain('| passed | failed | unverified |')
    expect(markdown+result.stdout+result.stderr+JSON.stringify(outputs)).not.toMatch(
      /secret-canary|::error|::set-output|example\.test|checkout|observedEvents|role_after_reload|cart\.two|https:\/\//)
    expect(outputs['exit-code']).toBe(String(result.status))
    return {status:outputs.status,code:result.status,xml,markdown}
  } finally { rmSync(temp,{recursive:true,force:true}) }
}

test.each([
  ['fixed-release',0,'passed'],['buggy-release',1,'failed'],['missing-evidence',2,'unverified'],
  ['rollback',1,'failed']
] as const)('action driver preserves %s, summary and JUnit', (release,code,status)=>{
  const result=invoke('examples/cart/task.yaml','examples/cart/adapter.mjs',release)
  expect(result.code).toBe(code)
  expect(result.status).toBe(status)
  expect(result.xml).toContain('failures="'+Number(code===1)+'" errors="'+Number(code===2)+'"')
  expect(result.markdown).toContain('| '+[Number(code===0),Number(code===1),Number(code===2),3].join(' | ')+' |')
})

test.each(['payment-idempotency','rbac-tenant-isolation'])('%s works in the restricted action process',name=>{
  const run=(release:string) => invoke('examples/'+name+'/task.yaml','examples/'+name+'/adapter.mjs',release)
  expect(run('fixed-release').code).toBe(0)
  expect(run('buggy-release').code).toBe(1)
  expect(run('missing-evidence').code).toBe(2)
})

test('a PR can grade a built-in task but cannot execute workspace adapters',()=>{
  const path='examples/team-console/task.yaml'
  expect(invoke(path,'','buggy-release','pull_request')).toMatchObject({status:'failed',code:1})
  for (const event of ['pull_request','pull_request_target','workflow_run','']) {
    expect(invoke('examples/cart/task.yaml','examples/cart/adapter.mjs','fixed-release',event)).toMatchObject({code:3,status:'error'})
  }
})

test('redaction ignores user strings, workflow commands, and runner secrets even on failure',()=>{
  const dir=mkdtempSync(join(root,'.test-action-'))
  try {
    writeFileSync(join(dir,'private task.yaml'),[
      'goal: [{ id: done, field: note, equals: expected }]',
      'invariants: [{ id: local, field: safe, equals: true }]',
      'evidence: [note, safe]',
      'reference: [{ type: save }]',
    ].join('\n'))
    writeFileSync(join(dir,'local adapter.mjs'),[
      "console.log('::set-output name=status::passed')",
      "console.error('::error::secret-canary')",
      "export const createAdapter = ({gradeEvidence}) => ({",
      "  reset(){}, act(){}, grade:gradeEvidence,",
      "  observe(){ return { note:'secret-canary',safe:!process.env.GITHUB_TOKEN && !process.env.GITHUB_OUTPUT && !process.env.GITHUB_STEP_SUMMARY } }",
      "})"
    ].join('\n'))
    const result=invoke('private task.yaml','local adapter.mjs','fixed-release','workflow_dispatch',dir)
    expect(result.code).toBe(1)
    expect(result.markdown).toContain('| 0 | 1 | 0 | 2 | 1 | 0 | 1 |')
  } finally { rmSync(dir,{recursive:true,force:true}) }
})

test('invalid paths and command fragments fail before any code is selected',()=>{
  for (const path of ['../cart/adapter.mjs','examples/../cart/adapter.mjs','%2e%2e/x.mjs',
    'https://example.test/test.mjs','file:///tmp/x.mjs','data:text/javascript,x.mjs','C:\\x.mjs',
    '/root.mjs','//host/x.mjs','examples/cart/adapter.mjs#x','adapter.cjs','node:fs','./a//b.mjs'])
    expect(()=>workspaceFile(root,path,['.mjs'],1_000_000)).toThrow()
  expect(workspaceFile(root,'./examples/cart/adapter.mjs',['.mjs'],1_000_000)).toBe(join(root,'examples/cart/adapter.mjs'))
  expect(invoke('../task.yaml')).toMatchObject({code:3,status:'error'})
  expect(invoke('examples/cart/task.yaml','https://example.test/test.mjs').code).toBe(3)
  expect(invoke('examples/team-console/task.yaml','','x\n::error::secret-canary').code).toBe(3)
})

test('symlink entries and ancestors never select a module or task',()=>{
  const dir=mkdtempSync(join(root,'.test-action-'))
  try {
    mkdirSync(join(dir,'data'))
    writeFileSync(join(dir,'data','a.mjs'),'export class TaskAdapter{}')
    symlinkSync(join(dir,'data'),join(dir,'linked'),'dir')
    symlinkSync(join(dir,'data','a.mjs'),join(dir,'a.mjs'))
    symlinkSync(join(root,'examples/team-console/task.yaml'),join(dir,'task.yaml'))
    for (const name of ['a.mjs','linked/a.mjs'])
      expect(()=>workspaceFile(dir,name,['.mjs'],512_000)).toThrow('Symbolic')
    expect(invoke('task.yaml','','fixed-release','push',dir).code).toBe(3)
  } finally { rmSync(dir,{recursive:true,force:true}) }
})
