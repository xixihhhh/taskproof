#!/usr/bin/env node
import { readFileSync, realpathSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { parseTask, type Task, type Action } from '../spec/index.js'
import { compile } from '../compiler/index.js'
import { createApp, releaseName, type Release } from '../apps.js'
import { sqliteStore } from '../core/sqlite.js'
import { explain, replay, type Report } from '../core/runtime.js'
import { diffReports, diffTasks } from '../core/diff.js'
import { withoutEvidence } from '../apps.js'
import { serve } from '../mcp/server.js'

const version='0.1.0'
const examples = { 'team-console':'team-console/task.yaml','wave-lab':'wave-lab/task.yaml','preview':'wave-lab/preview.yaml' }
const usage = `TaskProof v0.1.0  ·  Executable practice for humans and AI agents
Usage: taskproof <command> [task.yaml] [options]

  init [directory]                 Copy one editable task without overwriting
  test [task.yaml]                 Replay with SQLite and inspect every observation
  build [task.yaml] --out DIR      Compile practice, JSON/JUnit/Markdown, guides and .sforge.json
  demo                             Compare a false success, two valid routes and fault cases
  diff [left right]                Compare two tasks, two run JSONs or built-in releases
  explain [regression.json]        Explain violations with step and evidence IDs
  mcp [task.yaml]                  Start an isolated stdio grading session

  --example team-console|wave-lab|preview  Built-in fixture (default team-console)
  --release fixed-release|buggy-release    Host-selected release (default fixed-release)
  --actions FILE                    JSON action array for test
  --missing-evidence FIELD          Host-only observation fault for test
  --out DIR                         Output directory (default taskproof-out)
  --json                            Machine-readable result
  --version, --help

Without a task path the selected embedded example runs. Exit codes for test/build:
0 passed, 1 failed, 2 unverified, 3 invalid input. Demo succeeds if all expected outcomes hold.`

export function exampleSource(name:string) {
  if (!Object.hasOwn(examples,name)) throw new Error('Unknown example: '+name)
  return readFileSync(new URL('../../../examples/'+examples[name as keyof typeof examples],import.meta.url),'utf8')
}
function loadTask(path?: string, example='team-console') {
  return parseTask(path ? readFileSync(path,'utf8') : exampleSource(example))
}
function readActions(path: string): Action[] {
  const data=JSON.parse(readFileSync(path,'utf8'))
  if (!Array.isArray(data) || data.length>100 || data.some(a=>!a || typeof a.type!=='string' ||
    Object.keys(a).some(k=>!['type','input'].includes(k)) || (a.input!==undefined &&
      (!a.input || typeof a.input!=='object' || Array.isArray(a.input))))) throw new Error('Expected a JSON action array')
  return data
}
function readReport(path:string): Report {
  const report=JSON.parse(readFileSync(path,'utf8'))
  if (report?.schemaVersion!=='taskproof.run.v1' || !Array.isArray(report.findings) ||
    !Array.isArray(report.evidence) || !['passed','failed','unverified'].includes(report.status)) throw new Error('Invalid report')
  return report
}
const pretty=(v:unknown)=>JSON.stringify(v,null,2)
const exitFor=(report:Report)=>report.status==='passed'?0:report.status==='failed'?1:2

async function execute(task: Task, release: Release, actions?: Action[], missing?: string) {
  const store = sqliteStore()
  try {
    const {adapter}=createApp(task,release,store)
    if (missing && !task.evidence.includes(missing)) throw new Error('Unknown evidence field')
    return await replay(task,missing ? withoutEvidence(adapter,missing) : adapter,actions,release)
  } finally { store.close() }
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
    actions:{type:'string'},'missing-evidence':{type:'string'}
  }})
  if (v.version) { console.log(version); return 0 }
  if (!command || v.help) { console.log(usage); return 0 }
  if (rest.length || (second && command!=='diff')) throw new Error('Unexpected arguments')
  if (command!=='test' && (v.actions || v['missing-evidence'])) throw new Error('Only test accepts action or evidence overrides')
  const release=releaseName(v.release ?? 'fixed-release')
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
  if (command==='test') {
    const report=await execute(task,release,v.actions ? readActions(v.actions) : undefined,v['missing-evidence'])
    console.log(v.json?pretty(report):task.id+' · '+report.status+'\n'+explain(report))
    return exitFor(report)
  }
  if (command!=='build' && command!=='mcp') throw new Error('Unknown command: '+command)
  const db=sqliteStore()
  try {
    const app=createApp(task,release,db)
    if (command==='mcp') { await serve(task,app.adapter,release); return 0 }
    const dir=v.out ?? 'taskproof-out'
    const result=await compile(task,app.adapter,dir,release)
    if ('read' in app && task.outputs.includes('regression')) {
      writeFileSync(join(dir,'result.wav'),app.read().bytes)
      result.files.push('result.wav')
    }
    console.log(v.json ? pretty(result) : result.explanation+'\n'+result.files.map(f=>join(dir,f)).join('\n'))
    return exitFor(result.report)
  } finally { db.close() }
}

if (process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  main().then(code=>{process.exitCode=code}).catch(error=>{
    console.error('TaskProof: '+error.message)
    process.exitCode=3
  })
}
