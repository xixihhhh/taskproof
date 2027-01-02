import { createInterface } from 'node:readline'
import { Session, explain, type Report, type TaskAdapter } from '../core/runtime.js'
import { diffReports } from '../core/diff.js'
import { runExample } from '../apps.js'
import type { Action, Task } from '../spec/types.js'

type Args = Record<string,unknown>
function record(value: unknown): value is Args { return !!value && typeof value === 'object' && !Array.isArray(value) }
function exact(obj: Args, names: string[]) {
  if (Object.keys(obj).some(k=>!names.includes(k))) throw new Error('Unsupported argument')
}
const empty = { type:'object', properties:{}, additionalProperties:false }
const info = { name:'taskproof',version:'0.3.1' }
const legacy = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05']

export function toolsFor(task: Task) {
  return [
    {
      name:'get_task_brief',
      description:'Read the assignment and action vocabulary. No answers or grading controls.',
      annotations:{ title:'Get Task Brief', readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false },
      inputSchema:empty
    },
    {
      name:'act_in_sandbox',
      description:'Perform one allowed application action in this process.',
      annotations:{ title:'Act in Sandbox', readOnlyHint:false, destructiveHint:false, idempotentHint:false, openWorldHint:false },
      inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{
        action:{type:'string',enum:task.allowedActions},input:{type:'object',additionalProperties:{type:['string','number','boolean','null']}}
      }}
    },
    {
      name:'submit_for_grading',
      description:'Grade the trusted observation history. Takes no participant data.',
      annotations:{ title:'Submit for Grading', readOnlyHint:false, destructiveHint:false, idempotentHint:true, openWorldHint:false },
      inputSchema:empty
    },
    {
      name:'explain_failure',
      description:'Get the most recent grade with evidence and suggested next checks.',
      annotations:{ title:'Explain Grading Failure', readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false },
      inputSchema:empty
    },
    {
      name:'diff_releases',
      description:'Compare isolated reference runs on the two Team Console releases.',
      annotations:{ title:'Diff Reference Releases', readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false },
      inputSchema:empty
    }
  ]
}
function inputFor(task: Task, args: Args, external: boolean): Action {
  exact(args,['action','input'])
  if (typeof args.action!=='string' || !task.allowedActions.includes(args.action)) throw new Error('Action not allowed')
  const input=args.input === undefined ? {} : args.input
  if (!record(input)) throw new Error('Invalid input')
  if (external) {
    const shapes = task.reference.filter(a => a.type === args.action).map(a => a.input ?? {})
    if (!shapes.length) shapes.push({})
    if (!shapes.some(shape => Object.keys(shape).length === Object.keys(input).length &&
      Object.entries(shape).every(([key,example]) => {
        const value = input[key]
        return Object.hasOwn(input,key) && (example === null ? value === null :
          typeof value === typeof example && (typeof value !== 'number' || Number.isFinite(value)))
      }))) throw new Error('Input fields or types differ from the registered action')
    return {type:args.action,input:input as Action['input']}
  }
  const keys: Record<string,string[]> = {
    invite:['email','role'], import_csv:['csv'], trim:['from','to'], quick_export:['from','to','muted']
  }
  const allowed=Object.hasOwn(keys,args.action) ? keys[args.action]! : []
  exact(input,allowed)
  for (const v of Object.values(input)) {
    if (!(typeof v==='string' || typeof v==='boolean' || (typeof v==='number' && Number.isFinite(v))))
      throw new Error('Expected scalar arguments')
  }
  return {type:args.action,input:input as Action['input']}
}

export async function createMcp(task: Task, adapter: TaskAdapter, release: string,
  external = !['team-console','wave-lab'].includes(task.adapter)) {
  const session = new Session(task,adapter,release)
  await session.reset()
  let submitted: Report | undefined
  async function call(name: string, args: Args) {
    if (name !== 'act_in_sandbox') exact(args,[])
    switch (name) {
      case 'get_task_brief': return {
        id:task.id, title:task.title, release, allowedActions:task.allowedActions,
        context:external ? {inputFields:Object.fromEntries(task.allowedActions.map(type => [type,
          [...new Set(task.reference.filter(a => a.type === type).flatMap(a => Object.keys(a.input ?? {})))]
        ]))} : task.adapter === 'team-console' ?
          {target:task.fixture.target, inputFields:{invite:['email','role'],import_csv:['csv']},
            instructions:'Keep existing roles and do not queue external mail. CSV columns are email,role.'} :
          {sampleRate:task.fixture.sampleRate, frames:task.fixture.frames, inputFields:{trim:['from','to'],quick_export:['from','to','muted']},
            instructions:'Use the middle half of this one-second clip. The end frame is exclusive.'}
      }
      case 'act_in_sandbox': {
        const action = inputFor(task,args,external)
        submitted = undefined
        const step=await session.act(action)
        return {step:step.step, action:step.action, evidence:step.id, observed:step.observed}
      }
      case 'submit_for_grading': submitted=await session.grade(); return submitted
      case 'explain_failure':
        if (!submitted) throw new Error('Submit the current attempt first')
        return {status:submitted.status, explanation:explain(submitted), findings:submitted.findings}
      case 'diff_releases':
        if (external || task.adapter !== 'team-console') throw new Error('Only one release available')
        return diffReports(await runExample(task,'buggy-release'),await runExample(task,'fixed-release'))
      default: throw new Error('Unknown tool')
    }
  }
  return async (message: unknown) => {
    const response = { jsonrpc:'2.0', id: record(message) && (typeof message.id==='string'||typeof message.id==='number') ? message.id : null }
    const fail = (code:number,text:string)=>({...response,error:{code,message:text}})
    if (!record(message) || message.jsonrpc !== '2.0' || typeof message.method!=='string') return fail(-32600,'Invalid request')
    if (!Object.hasOwn(message,'id')) return
    const params=record(message.params) ? message.params : {}
    if (message.method==='initialize') {
      const requested=String(params.protocolVersion)
      return {...response,result:{ protocolVersion:legacy.includes(requested)?requested:legacy[0], capabilities:{tools:{}}, serverInfo:info }}
    }
    if (message.method==='ping') return {...response,result:{}}
    if (message.method==='tools/list') return {...response,result:{tools:toolsFor(task)}}
    if (message.method!=='tools/call') return fail(-32601,'Method not found')
    if (typeof params.name!=='string' || !toolsFor(task).some(t=>t.name===params.name)) return fail(-32602,'Unknown tool')
    try {
      exact(params,['name','arguments','_meta'])
      const args = params.arguments === undefined ? {} : params.arguments
      if (!record(args)) throw new Error('Expected arguments object')
      const data=await call(params.name,args)
      return {...response,result:{content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data}}
    } catch (error) {
      return {...response,result:{isError:true,content:[{type:'text',text:(error as Error).message}]}}
    }
  }
}

export async function serve(task: Task, adapter: TaskAdapter, release: string, external?: boolean) {
  const handle=await createMcp(task,adapter,release,external)
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
  for await (const line of lines) {
    let message: unknown
    try {
      if (line.length>65536) throw new Error('oversize')
      message=JSON.parse(line)
    } catch {
      process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON or oversized message'}})+'\n')
      continue
    }
    const response=await handle(message)
    if (response) process.stdout.write(JSON.stringify(response)+'\n')
  }
}
