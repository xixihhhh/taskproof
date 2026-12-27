#!/usr/bin/env node
import { readFileSync, realpathSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { parseTask, validateActions, type Task, type Action } from '../spec/index.js'
import { compile } from '../compiler/index.js'
import { createApp, releaseName, withoutEvidence } from '../apps.js'
import { sqliteStore } from '../core/sqlite.js'
import { ConformanceError, explain, replay, type Report } from '../core/runtime.js'
import { diffReports, diffTasks } from '../core/diff.js'
import { loadAdapter } from '../core/adapter-loader.js'
import { checkAdapter } from '../core/adapter-check.js'
import { serve } from '../mcp/server.js'

const version='0.3.0'
const examples = { 'team-console':'team-console/task.yaml','wave-lab':'wave-lab/task.yaml','preview':'wave-lab/preview.yaml' }
const usage = `TaskProof v${version}  ·  Executable practice for humans and AI agents
Usage: taskproof <command> [task.yaml] [options]

  init [directory]                 Copy one editable task without overwriting
  test [task.yaml]                 Replay and inspect every observation
  adapter-check task.yaml          Check reference, false success, missing evidence, rollback and a skipped step
  build [task.yaml] --out DIR      Compile practice, JSON/JUnit/Markdown, guides and .sforge.json
  demo                             Compare a false success, two valid routes and fault cases
  diff [left right]                Compare two tasks, two run JSONs or built-in releases
  explain [regression.json]        Explain violations with step and evidence IDs
  mcp [task.yaml]                  Start an isolated stdio grading session

  --example team-console|wave-lab|preview  Built-in fixture (default team-console)
  --adapter FILE.mjs                Reviewed local code for test/build/mcp/adapter-check, relative to cwd
  --release NAME                    Host-selected release (default fixed-release)
  --repeat N                        Replays per adapter-check case (2–1000, default 2)
  --actions FILE                    JSON action array for test or build
  --embed                           Build a self-contained evidence challenge, preview SVG and iframe
  --walkthrough                     Build a ScreenForge 0.3+ project from the observed run
  --missing-evidence FIELD          Host-only observation fault for test
  --out DIR                         Output directory (default taskproof-out)
  --json                            Machine-readable result
  --version, --help

Without a task path the selected embedded example runs. Exit codes for test/build:
0 passed, 1 failed, 2 unverified, 3 invalid input. Demo and adapter-check expect negative controls.`

export function exampleSource(name:string) {
  if (!Object.hasOwn(examples,name)) throw new Error('Unknown example: '+name)
  return readFileSync(new URL('../../../examples/'+examples[name as keyof typeof examples],import.meta.url),'utf8')
}
function loadTask(path?: string, example='team-console') {
  return parseTask(path ? readFileSync(path,'utf8') : exampleSource(example))
}
function readActions(path: string): Action[] {
  return validateActions(JSON.parse(readFileSync(path,'utf8')))
}
function readReport(path:string): Report {
  const report=JSON.parse(readFileSync(path,'utf8'))
  if (report?.schemaVersion!=='taskproof.run.v1' || !Array.isArray(report.findings) ||
    !Array.isArray(report.evidence) || !['passed','failed','unverified'].includes(report.status)) throw new Error('Invalid report')
  return report
}
const pretty=(v:unknown)=>JSON.stringify(v,null,2)
const exitFor=(report:Report)=>report.status==='passed'?0:report.status==='failed'?1:2

async function withApp<T>(task: Task, release: string, file: string | undefined,
  run: (app: ReturnType<typeof createApp>) => Promise<T>) {
  const store = file ? undefined : sqliteStore()
  const external = file ? await loadAdapter(file,task,release) : undefined
  try {
    return await run(createApp(task,release,store,external))
  } finally {
    store?.close()
    await external?.close?.()
  }
}
async function execute(task: Task, release: string, actions?: Action[], missing?: string, file?: string) {
  if (actions?.some(a=>!task.allowedActions.includes(a.type))) throw new Error('Action not allowed')
  if (missing !== undefined && !task.evidence.includes(missing) &&
      !(missing === 'observedEvents' && task.invariants.some(r => 'events' in r))) throw new Error('Unknown evidence field')
  return withApp(task,release,file,({adapter}) =>
    replay(task,missing ? withoutEvidence(adapter,missing) : adapter,actions,release))
}
export async function demo() {
  const task=loadTask()
  const bulk: Action[]=[{type:'import_csv',input:{csv:'email,role\nlee@example.test,viewer'}}]
  const cases = [
    ['menu','passed',await execute(task,'fixed-release')],
    ['bulk','passed',await execute(task,'fixed-release',bulk)],
    ['false-success','failed',await execute(task,'buggy-release')],
    ['outbox','failed',await execute(task,'fixed-release',[...bulk,{type:'queue_delivery'}])],
    ['restored-owner','failed',await execute(task,'fixed-release',[...bulk,{type:'change_owner'},{type:'restore_owner'}])],
    ['missing','unverified',await execute(task,'fixed-release',bulk,'role_after_reload')],
    ['wave-lab','passed',await execute(loadTask(undefined,'wave-lab'),'fixed-release')],
    ['preview','passed',await execute(loadTask(undefined,'preview'),'fixed-release')]
  ] as const
  return cases.map(([name,expected,report])=>({name,expected,report,matched:report.status===expected}))
}
export async function main(args=process.argv.slice(2)): Promise<number> {
  const {positionals:[command,first,second,...rest], values:v}=parseArgs({args,allowPositionals:true,options:{
    help:{type:'boolean',short:'h'},version:{type:'boolean',short:'v'},json:{type:'boolean'},
    example:{type:'string'},release:{type:'string'},out:{type:'string',short:'o'},
    embed:{type:'boolean'},walkthrough:{type:'boolean'},
    actions:{type:'string'},'missing-evidence':{type:'string'},adapter:{type:'string'},repeat:{type:'string'}
  }})
  if (v.version) { console.log(version); return 0 }
  if (!command || v.help) { console.log(usage); return 0 }
  if (rest.length || (second && command!=='diff')) throw new Error('Unexpected arguments')
  if (command!=='build' && (v.embed || v.walkthrough)) throw new Error('Only build accepts --embed and --walkthrough')
  if (!['test','build'].includes(command) && v.actions) throw new Error('Only test and build accept --actions')
  if (command!=='test' && v['missing-evidence']) throw new Error('Only test accepts --missing-evidence')
  if (v.adapter !== undefined && (!v.adapter || !first || v.example || !['test','build','mcp','adapter-check'].includes(command)))
    throw new Error('Pass a task file and --adapter FILE.mjs to test, build, mcp or adapter-check')
  if (command!=='adapter-check' && v.repeat !== undefined) throw new Error('Only adapter-check accepts --repeat')
  const release = v.release ?? 'fixed-release'
  if (!v.adapter) releaseName(release)
  else if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(release)) throw new Error('Invalid release name')
  if (command==='init') {
    const path=join(first ?? '.','task.yaml')
    const source=exampleSource(v.example ?? 'team-console')
    mkdirSync(first ?? '.',{recursive:true})
    writeFileSync(path,source,{flag:'wx'})
    console.log('Created '+path)
    return 0
  }
  if (command==='demo') {
    const checks=await demo()
    if (v.json) console.log(pretty(checks))
    else for (const c of checks) console.log(c.name+'  '+c.report.status+'  '+c.report.release+'\n'+explain(c.report))
    return checks.every(c=>c.matched)?0:1
  }
  if (command==='explain') {
    const report=first ? readReport(first) : await execute(loadTask(),'buggy-release')
    console.log(v.json?pretty(report.findings):explain(report))
    return 0
  }
  if (command==='diff') {
    if (first && second && !['fixed-release','buggy-release'].includes(first)) {
      const isRun = (p:string)=> {
        try { return JSON.parse(readFileSync(p,'utf8'))?.schemaVersion==='taskproof.run.v1' } catch { return false }
      }
      console.log(pretty(isRun(first) ? diffReports(readReport(first),readReport(second)) : diffTasks(loadTask(first),loadTask(second))))
    } else {
      if (first && !second) throw new Error('Expected a pair of files or releases')
      const task=loadTask()
      console.log(pretty(diffReports(await execute(task,releaseName(first??'buggy-release')),await execute(task,releaseName(second??'fixed-release')))))
    }
    return 0
  }
  const task=loadTask(first,v.example)
  if (command==='adapter-check') {
    const file = v.adapter
    if (!file) throw new Error('adapter-check needs --adapter FILE.mjs')
    try {
      const checks=await checkAdapter(task,() => loadAdapter(file,task,release),Number(v.repeat ?? 2))
      console.log(v.json ? pretty(checks) : checks.map(c=>c.name+'  '+c.status+'  '+c.matches+' matched').join('\n'))
      return 0
    } catch (error) {
      if (!(error instanceof ConformanceError)) throw error
      console.error(error.message)
      return 1
    }
  }
  if (command==='test') {
    const report=await execute(task,release,v.actions ? readActions(v.actions) : undefined,v['missing-evidence'],v.adapter)
    console.log(v.json?pretty(report):task.id+' · '+report.status+'\n'+explain(report))
    return exitFor(report)
  }
  if (command!=='build' && command!=='mcp') throw new Error('Unknown command: '+command)
  if (command==='build' && v.adapter && task.outputs.includes('practice')) {
    if (!v.embed && !v.walkthrough)
      throw new Error('External practice needs an SDK browser renderer. Select regression or guide for CLI builds.')
    // Explicit portable outputs can be built without running an external app in the browser.
    task.outputs = task.outputs.filter(o=>o!=='practice')
  }
  const actions = v.actions ? readActions(v.actions) : undefined
  if (actions?.some(a=>!task.allowedActions.includes(a.type))) throw new Error('Action not allowed')
  return withApp(task,release,v.adapter,async app => {
    if (command==='mcp') { await serve(task,app.adapter,release,!!v.adapter); return 0 }
    const dir=v.out ?? 'taskproof-out'
    // Only the bundled fixture has a known second release. Never invoke user code twice.
    const extraCase = v.embed && !first && !v.adapter && !v.release && !actions && task.adapter==='team-console'
      ? await execute(task,'buggy-release') : undefined
    const result=await compile(task,app.adapter,dir,release,{embed:v.embed,walkthrough:v.walkthrough,actions,extraCase})
    if ('read' in app && task.outputs.includes('regression')) {
      writeFileSync(join(dir,'result.wav'),app.read().bytes)
      result.files.push('result.wav')
    }
    console.log(v.json ? pretty(result) : result.explanation+'\n'+result.files.map(f=>join(dir,f)).join('\n'))
    if (!v.json && result.iframe) console.log(result.iframe)
    return exitFor(result.report)
  })
}

if (process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  try { process.exitCode=await main() }
  catch (error) {
    console.error('TaskProof: '+(error as Error).message)
    process.exitCode=3
  }
}
