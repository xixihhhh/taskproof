import { expect, test } from 'vitest'
import { diffReports, gradeEvidence, replay, Session, validateTask, type ObservedEvent, type TaskAdapter } from '../src/index.js'

const spec = validateTask({
  goal:[{id:'saved',field:'count',equals:2}],
  invariants:[{id:'read_only',field:'role',equals:'viewer'},{id:'no_admin',events:['role.admin']}],
  evidence:['count','role'], reference:[{type:'save'}]
})

function observer(escalate = false) {
  let count = 0
  let role = 'viewer'
  const log: ObservedEvent[] = []
  function write(value: string) {
    role = value
    log.push({seq:log.length+1,type:'role.'+role})
  }
  const adapter: TaskAdapter = {
    reset() { count=0; role='viewer'; log.length=0 },
    act() {
      if (escalate) write('admin')
      write('viewer')
      count=2
    },
    observe: () => ({ count,role,observedEvents:log }),
    grade: gradeEvidence
  }
  return {adapter,log}
}

test('one action can grant and revoke admin with identical final snapshots',async()=>{
  const good = await replay(spec,observer().adapter)
  const bad = await replay(spec,observer(true).adapter)
  expect(good.status).toBe('passed')
  expect(bad.evidence.at(-1)?.observed).toEqual(good.evidence.at(-1)?.observed)
  expect(bad.status).toBe('failed')
  expect(bad.findings).toEqual([expect.objectContaining({rule:'no_admin',step:1,evidence:'E0002',
    actual:{seq:1,type:'role.admin'}})])
  expect(diffReports(good,bad).changes.map(c=>c.path)).toContain('steps.1.observedEvents')
  const snapshots = {...spec,invariants:spec.invariants.slice(0,1)}
  expect(gradeEvidence(snapshots,bad.evidence).status).toBe('passed')
})

test('mutating a returned log or truncating the adapter cannot clear a violation',async()=>{
  const {adapter,log}=observer(true)
  const session=new Session(spec,adapter)
  await session.reset()
  const copy=await session.act({type:'save'})
  copy.observedEvents![0]!.type='role.viewer'
  session.evidence.at(-1)!.observedEvents!.length=0
  log.length=0
  const report=await session.grade()
  expect(report.status).toBe('failed')
  expect(report.evidence[1]?.observedEvents?.[0]?.type).toBe('role.admin')
  expect(report.findings.map(f=>f.kind)).toEqual(['violation','missing'])
})

test('late log-only changes are sampled and repeated submissions do not double count',async()=>{
  const {adapter,log}=observer()
  const session=new Session(spec,adapter)
  await session.reset()
  await session.act({type:'save'})
  expect((await session.grade()).status).toBe('passed')
  log.push({seq:2,type:'role.admin'},{seq:3,type:'role.viewer'})
  const result=await session.grade()
  expect(result.status).toBe('failed')
  expect(result.findings[0]?.evidence).toBe('E0003')
  expect(result.evidence.at(-1)?.action).toBe('reload')
  expect(await session.grade()).toEqual(result)
  await session.reset()
  expect(session.evidence[0]?.observedEvents).toEqual([])
})

test.each([
  ['missing',undefined], ['gap',[{seq:2,type:'role.viewer'}]],
  ['truncated',[]], ['rewritten',[{seq:1,type:'other'}]],
  ['duplicate',[{seq:1,type:'role.viewer'},{seq:1,type:'role.viewer'}]],
  ['malformed',[null]], ['not an array','none']
])('a %s event log never passes',async(_,bad)=>{
  const {adapter}=observer()
  const session=new Session(spec,adapter)
  await session.reset()
  await session.act({type:'save'})
  adapter.observe=()=>({count:2,role:'viewer',...bad===undefined?{}:{observedEvents:bad}})
  const report=await session.grade()
  expect(report.status).toBe('unverified')
  expect(report.findings.some(f=>f.rule==='event_history')).toBe(true)
})

test('event history is required on reset, including when it is initially empty',async()=>{
  const {adapter}=observer()
  const session=new Session(spec,adapter)
  const observe=adapter.observe
  adapter.observe=()=>({count:0,role:'viewer'})
  await session.reset()
  adapter.observe=observe
  await session.act({type:'save'})
  expect((await session.grade()).status).toBe('unverified')
})

test('a known forbidden event beats a gap and missing snapshot data',async()=>{
  const {adapter}=observer()
  adapter.observe=()=>({observedEvents:[{type:'role.admin',seq:4}]})
  const r=await replay(spec,adapter)
  expect(r.status).toBe('failed')
  expect(r.findings.filter(f=>f.kind==='violation')).toHaveLength(1)
  expect(r.findings.some(f=>f.kind==='missing')).toBe(true)
})
