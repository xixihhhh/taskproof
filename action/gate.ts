import { spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { workspaceFile } from '../src/core/local-file.js'

// Only this parent can write runner command files. Never interpolate a task,
// release, path, adapter message or observation into the public report.
const env = process.env
const outcomes = ['passed','failed','unverified','error'] as const
const temp = realpathSync(env.RUNNER_TEMP!)
if (/[\r\n*]/.test(temp)) throw new Error('Invalid runner directory')
const work = mkdtempSync(join(temp,'taskproof-'))
const xmlPath = join(mkdtempSync(join(temp,'taskproof-junit-')),'regression.junit.xml')
let code = 3, rules = 0, violations = 0, missing = 0
try {
  const workspace = realpathSync(env.GITHUB_WORKSPACE!)
  const task = workspaceFile(workspace,env.PROOF_TASK ?? '',['.yaml','.yml'],512_000)
  const file = join(work,'task.yaml')
  copyFileSync(task,file)
  const release = env.PROOF_RELEASE ?? 'fixed-release'
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(release)) throw new Error()
  const cli = fileURLToPath(new URL('./cli.mjs',import.meta.url))
  const args = ['--max-old-space-size=256',cli,'test',file,'--json','--release',release]
  if (env.PROOF_ADAPTER) {
    if (!['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME ?? '')) throw new Error()
    workspaceFile(workspace,env.PROOF_ADAPTER,['.mjs'],1_048_576)
    args.push('--adapter='+env.PROOF_ADAPTER)
  }
  const result = spawnSync(process.execPath,args,{
    cwd:workspace,encoding:'utf8',timeout:90_000,killSignal:'SIGKILL',maxBuffer:16_777_216,
    shell:false,stdio:['ignore','pipe','ignore'],
    env:{HOME:work,TMPDIR:work,TEMP:work,TMP:work,TASKPROOF_ACTION_TMP:work}
  })
  if (result.error || result.status === null || ![0,1,2].includes(result.status)) throw new Error()
  const report = JSON.parse(result.stdout)
  if (report.schemaVersion !== 'taskproof.run.v1' || report.status !== outcomes[result.status] ||
      !Number.isInteger(report.ruleCount) || report.ruleCount < 1 || report.ruleCount > 200 ||
      !Array.isArray(report.findings) || report.findings.length > 1_000_000) throw new Error()
  const bad = report.findings.filter((f:{kind:string}) => f.kind === 'violation').length
  const gaps = report.findings.filter((f:{kind:string}) => f.kind === 'missing').length
  if (bad+gaps !== report.findings.length || result.status !== (bad ? 1 : gaps ? 2 : 0)) throw new Error()
  code = result.status
  rules = report.ruleCount
  violations = bad
  missing = gaps
} catch {
  console.error('TaskProof could not verify this input. Check the task, adapter path and trusted event type.')
} finally {
  rmSync(work,{recursive:true,force:true})
}

const status = outcomes[code]!
const tag = code === 1 ? 'failure' : 'error'
const xml = '<?xml version="1.0" encoding="UTF-8"?>'+'\n'+
  '<testsuite name="TaskProof" tests="1" failures="'+Number(code===1)+'" errors="'+Number(code>=2)+'">\n'+
  '  <testcase classname="TaskProof" name="regression">'+(code===0 ? '' : '<'+tag+' message="'+status+'"/>')+
  '</testcase>\n</testsuite>\n'
writeFileSync(xmlPath,xml,{flag:'wx',mode:0o600})
const summary = [
  '### TaskProof · '+status, '',
  '| passed | failed | unverified | Rules | Violations | Missing | Exit |',
  '|---:|---:|---:|---:|---:|---:|---:|',
  '| '+[Number(code===0),Number(code===1),Number(code===2),rules,violations,missing,code].join(' | ')+' |',
  '', '<details><summary>Redacted JUnit XML</summary>', '', '~~~xml', xml.trim(), '~~~', '', '</details>', ''
].join('\n')
appendFileSync(env.GITHUB_STEP_SUMMARY!,summary)
appendFileSync(env.GITHUB_OUTPUT!,'status='+status+'\nexit-code='+code+'\njunit='+xmlPath+'\n')
process.exitCode = code
