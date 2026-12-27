import { describe, test, expect } from 'vitest'
import { gradeEvidence, replay, runExample, Session, withoutEvidence, memoryStore,
  runAdapterConformance, canonical, explain, type TaskAdapter } from '../src/index.js'
import { teamAdapter } from '../examples/team-console/adapter.js'
import { waveAdapter } from '../examples/wave-lab/adapter.js'
import { encode, inspect } from '../examples/wave-lab/wave.js'
import { sqliteStore } from '../src/core/sqlite.js'
import { task,wave,preview,bulk,bad } from './fixtures.js'

const fresh = () => teamAdapter().adapter
describe('trusted state, independent routes',()=>{
  test('20 deterministic runs per case, including alternate path and false toast',async()=>{
    const checks=await runAdapterConformance(task,fresh,[
      {name:'import',expected:'passed',actions:bulk},
      {name:'buggy',expected:'failed',actions:task.reference,factory:()=>teamAdapter('buggy-release').adapter},
      {name:'wrong role',expected:'failed',actions:bad},
      {name:'side effect',expected:'failed',actions:[...bulk,{type:'queue_delivery'}]},
      {name:'missing role',expected:'unverified',actions:bulk,factory:()=>withoutEvidence(fresh(),'role_after_reload')}
    ],20)
    expect(checks.map(c=>[c.status,c.matches])).toEqual([
      ['passed',20],['passed',20],['failed',20],['failed',20],['failed',20],['unverified',20]])
  })
  test('identical green messages, different SQLite rows',async()=>{
    const db=sqliteStore()
    try {
      for(const release of ['buggy-release','fixed-release'] as const){
        const {app,adapter}=teamAdapter(release,db)
        const r=await replay(task,adapter)
        expect(app.toast).toEqual({email:'lee@example.test',role:'viewer'})
        expect(JSON.parse(db.read()!).members[2].role).toBe(release==='buggy-release'?'admin':'viewer')
        expect(r.status).toBe(release==='buggy-release'?'failed':'passed')
      }
    } finally {db.close()}
  })
  test('pinpoints actual error and readback step',async()=>{
    const report=await runExample(task,'buggy-release')
    expect(report.findings[0]).toEqual({kind:'violation',rule:'role_after_reload',field:'role_after_reload',
      expected:'viewer',actual:'admin',step:2,evidence:'E0003'})
    expect(explain(report)).toContain('role_after_reload: expected "viewer", got "admin"')
  })
  test('no implicit pass for an empty path',async()=>expect((await replay(task,fresh(),[])).status).toBe('failed'))
  test('an untrusted rule mutation after admission cannot alter a check',async()=>{
    const copy=structuredClone(task)
    const session=new Session(copy,fresh())
    copy.goal[0]!.equals='admin'
    await session.reset()
    for (const action of bad) await session.act(action)
    expect((await session.grade()).status).toBe('failed')
  })
  test('editing returned evidence does not change the ledger',async()=>{
    const session=new Session(task,fresh())
    await session.reset()
    const result=await session.act(bulk[0]!)
    result.observed.role_after_reload='admin'
    session.evidence.at(-1)!.observed.role_after_reload='admin'
    expect((await session.grade()).status).toBe('passed')
  })
  test('reset discards old observations',async()=>{
    const s=new Session(task,fresh())
    await s.reset()
    await s.act({type:'queue_delivery'})
    await s.reset()
    expect(s.evidence).toHaveLength(1)
    expect(s.evidence[0]!.observed.delivery_log).toEqual([])
  })
  test('submit observes a late database write',async()=>{
    const store=memoryStore()
    const session=new Session(task,teamAdapter('fixed-release',store).adapter)
    await session.reset()
    await session.act(bulk[0]!)
    const data=JSON.parse(store.read()!)
    data.members[2].role='editor'
    store.write(JSON.stringify(data))
    const report=await session.grade()
    expect(report.status).toBe('failed')
    expect(report.evidence.at(-1)?.action).toBe('reload')
    expect(report.findings[0]?.actual).toBe('editor')
  })
  test('a transient owner demotion remains a violation after restoration',async()=>{
    const r=await replay(task,fresh(),[...bulk,{type:'change_owner'},{type:'restore_owner'}])
    expect(r.status).toBe('failed')
    expect(r.findings[0]?.rule).toBe('existing_roles_unchanged')
    expect(r.findings[0]?.step).toBe(2)
    expect(r.evidence.at(-1)?.observed.existing_roles).toEqual(task.invariants[1]!.equals)
  })
  test('external delivery cannot be covered up by successful membership',async()=>{
    const r=await replay(task,fresh(),[{type:'queue_delivery'},...bulk])
    expect(r.findings[0]?.rule).toBe('no_external_delivery')
    expect(r.findings[0]?.actual).toEqual(['lee@example.test'])
  })
  test('unexpected members in CSV fail the invariant',async()=>{
    const r=await replay(task,fresh(),[{type:'import_csv',input:{csv:'lee@example.test,viewer\nextra@example.test,admin'}}])
    expect(r.findings[0]?.rule).toBe('no_extra_members')
  })
  test('a malformed CSV cannot partially import',async()=>{
    const {app,adapter}=teamAdapter()
    await expect(replay(task,adapter,[{type:'import_csv',input:{csv:'lee@example.test,viewer\nwrong'}}])).rejects.toThrow()
    expect(app.reload().members).toHaveLength(2)
  })
  test('duplicate imports are rejected',async()=>{
    await expect(replay(task,fresh(),[...bulk,...bulk])).rejects.toThrow('Duplicate')
  })
  test('menu prerequisite is enforced by the app',async()=>await expect(replay(task,fresh(),[task.reference[1]!])).rejects.toThrow('menu'))
  test('unknown actions are refused before the adapter',async()=>{
    await expect(replay(task,fresh(),[{type:'change_grade'}])).rejects.toThrow('not allowed')
  })
  test('damaged storage can never pass',async()=>{
    const store=memoryStore()
    const session=new Session(task,teamAdapter('fixed-release',store).adapter)
    await session.reset()
    await session.act(bulk[0]!)
    store.write('malformed')
    expect((await session.grade()).status).toBe('unverified')
  })
  test('no observations gives unverified',()=>expect(gradeEvidence(task,[]).status).toBe('unverified'))
  test('a missing snapshot is not a clean pass',async()=>{
    const r=await replay(task,fresh())
    r.evidence.splice(1,1)
    expect(gradeEvidence(task,r.evidence).status).toBe('unverified')
  })
  test('removing every required field individually never passes',async()=>{
    for (const field of task.evidence) {
      const r=await replay(task,withoutEvidence(fresh(),field))
      expect(r.status).toBe('unverified')
      expect(r.findings[0]?.field).toBe(field)
    }
  })
  test('observable contradictions take precedence over missing data',async()=>{
    const r=await replay(task,withoutEvidence(fresh(),'delivery_log'),bad)
    expect(r.status).toBe('failed')
    expect(r.findings.some(i=>i.kind==='missing')).toBe(true)
  })
  test('a forged adapter pass cannot clear a failure',async()=>{
    const fake:TaskAdapter={...fresh(),grade:()=>({status:'passed',findings:[]})}
    const r=await replay(task,fake,bad)
    expect(r.status).toBe('failed')
    expect(r.findings.at(-1)?.rule).toBe('adapter_agreement')
  })
  test('a crashed grader fails closed',async()=>{
    const fake:TaskAdapter={...fresh(),grade:()=>{throw new Error('down')}}
    expect((await replay(task,fake)).status).toBe('unverified')
  })
  test('an action error leaves a permanent evidence gap',async()=>{
    const session=new Session(task,fresh())
    await session.reset()
    await expect(session.act({type:'invite'})).rejects.toThrow()
    await session.act(bulk[0]!)
    expect((await session.grade()).status).toBe('unverified')
  })
  test('parallel operations cannot interleave',async()=>{
    const session=new Session(task,fresh())
    const resetting=session.reset()
    await expect(session.grade()).rejects.toThrow('progress')
    await resetting
  })
  test('nondeterminism is rejected by the SDK check',async()=>{
    let count=0
    const factory=()=>{
      const ad=fresh()
      return {...ad,observe:async()=>({...await ad.observe(),counter:++count})}
    }
    await expect(runAdapterConformance(task,factory)).rejects.toThrow('Non-deterministic')
  })
  test('conformance fails on an unexpected verdict',async()=>{
    await expect(runAdapterConformance(task,()=>teamAdapter('buggy-release').adapter)).rejects.toThrow('Unexpected')
  })
  test('a forged pass on a negative control fails conformance even when the host catches it',async()=>{
    await expect(runAdapterConformance(task,fresh,[
      {name:'forged',actions:bad,expected:'failed',
        factory:()=>({...fresh(),grade:()=>({status:'passed',findings:[]})})}
    ])).rejects.toThrow('disagreed')
  })
  test('readback compares values independently of object key order',()=>{
    expect(canonical({c:3,d:{b:2,a:1}})).toBe(canonical({d:{a:1,b:2},c:3}))
  })
})

describe('separate WAV application',()=>{
  for (const [example,muted] of [[wave,true],[preview,false]] as const) {
    test(example.id+' check 20 times with direct, shortcut, missing, wrong duration and wrong audio', async()=>{
      const factory=()=>waveAdapter().adapter
      const quick=(muted:boolean,to=6000)=>[{type:'quick_export',input:{from:2000,to,muted}}]
      const checks=await runAdapterConformance(example,factory,[
        {name:'quick',expected:'passed',actions:quick(muted)},
        {name:'truncated',expected:'failed',actions:quick(muted,4100)},
        {name:'wrong sound',expected:'failed',actions:quick(!muted)},
        {name:'missing',expected:'unverified',actions:quick(muted),factory:()=>withoutEvidence(factory(),'peak')}
      ],20)
      expect(checks.every(x=>x.matches===20)).toBe(true)
    })
  }
  test('verify bytes independently of the editor',async()=>{
    const {adapter,read}=waveAdapter()
    await replay(wave,adapter)
    const {bytes}=read()
    expect(bytes.length).toBe(8044)
    expect(Buffer.from(bytes).subarray(0,4).toString()).toBe('RIFF')
    expect(bytes.subarray(44).every(x=>x===0)).toBe(true)
  })
  test('a pending mute without export cannot pass',async()=>{
    const r=await replay(wave,waveAdapter().adapter,wave.reference.slice(0,2))
    expect(r.status).toBe('failed')
    expect(r.evidence.at(-1)?.observed.frames).toBe(8000)
  })
  test('rejects invalid frame selection',async()=>{
    await expect(replay(wave,waveAdapter().adapter,[{type:'trim',input:{from:6000,to:2}}])).rejects.toThrow('frame')
  })
  test('checks a malformed RIFF header',()=>{
    const file=encode(new Int16Array(10),8000)
    file[40]=0
    expect(()=>inspect(file)).toThrow('PCM')
  })
  test('absolute peak includes the lowest signed sample',()=>{
    expect(inspect(encode(Int16Array.from([-32768,5]),8000))).toEqual({frames:2,peak:32768,sample_rate:8000})
  })
})
