import { canonical, type Report } from './runtime.js'
import type { Task, Output } from '../spec/types.js'

type Category = 'style' | 'locator' | 'business' | 'copy' | 'reference' | 'output' | 'evidence'
export type Change = { category: Category; path: string; before: unknown; after: unknown }
const all: Output[] = ['practice','regression','guide','walkthrough']
const affects: Record<Category,Output[]> = {
  style: ['practice','walkthrough'], locator: ['practice','walkthrough'],
  business: ['practice','regression','walkthrough'], evidence: ['regression','walkthrough'],
  copy: ['practice','guide','walkthrough'], reference: all, output: []
}
function plan(outputs: Output[]) {
  const changes: Change[] = []
  const dirty = new Set<Output>()
  const check = (category: Category, path: string, before: unknown, after: unknown, targets=affects[category]) => {
    if (canonical(before) === canonical(after)) return
    changes.push({ category, path, before: before ?? null, after: after ?? null })
    targets.forEach(o => dirty.add(o))
  }
  return { check, result: () => ({
    changes, categories: [...new Set(changes.map(c => c.category))],
    rebuild: all.filter(o => outputs.includes(o) && dirty.has(o))
  }) }
}
export function diffTasks(a: Task,b: Task) {
  const { check, result } = plan(b.outputs)
  check('style','style',a.style,b.style)
  check('style','capture',a.capture,b.capture,['walkthrough'])
  check('copy','title',a.title,b.title)
  for (const k of ['goal','invariants','evidence','allowedActions'] as const) check('business',k,a[k],b[k])
  for (const k of ['adapter','fixture','id'] as const) check('business',k,a[k],b[k],all)
  check('reference','reference',a.reference,b.reference)
  check('output','outputs',a.outputs,b.outputs,b.outputs.filter(o=>!a.outputs.includes(o)))
  for (let i=0; i<Math.max(a.guide.length,b.guide.length); i++) {
    const x = a.guide[i], y = b.guide[i]
    check('copy','guide.'+i+'.copy',x?.copy,y?.copy)
    check('locator','guide.'+i+'.selector',x?.selector,y?.selector)
    check('style','guide.'+i+'.focus',x?.focus,y?.focus)
    check('reference','guide.'+i+'.keys',x?.keys,y?.keys,['practice','walkthrough'])
  }
  return result()
}
export function diffReports(a: Report,b: Report) {
  if (a.task !== b.task || a.adapter !== b.adapter) throw new Error('Compare runs of the same task and adapter')
  const { check, result } = plan(all)
  check('business','status',a.status,b.status)
  check('business','findings',a.findings,b.findings)
  for (let i=0; i<Math.max(a.evidence.length,b.evidence.length); i++) {
    const before=a.evidence[i], after=b.evidence[i]
    check('evidence','steps.'+i+'.action',before?.action,after?.action)
    check('evidence','steps.'+i+'.error',before?.error,after?.error)
    check('business','steps.'+i+'.observedEvents',before?.observedEvents,after?.observedEvents)
    const x=before?.observed ?? {}, y=after?.observed ?? {}
    for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const category = key === 'style' ? 'style' : key === 'locator' ? 'locator' : 'business'
      check(category,'steps.'+i+'.'+key,x[key],y[key])
    }
  }
  return result()
}
