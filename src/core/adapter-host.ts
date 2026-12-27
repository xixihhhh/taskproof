import { pathToFileURL } from 'node:url'
import { gradeEvidence, type TaskAdapter } from './runtime.js'
import type { AdapterContext } from './adapter-loader.js'

// Private IPC entry point. Only the parent selects the already validated module.
// A process boundary separates streams and lifecycle, not filesystem privileges.
let adapter: TaskAdapter | undefined
let closing: Promise<void> | undefined
function close() {
  return closing ??= Promise.resolve().then(() => adapter?.close?.())
}
function shutdown() {
  setTimeout(() => process.exit(1), 15_000).unref()
  void close().then(() => process.exit(0), () => process.exit(1))
}
process.once('disconnect', shutdown)
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)

async function initialize(file: string, context: Omit<AdapterContext,'gradeEvidence'>) {
  const mod = await import(pathToFileURL(file).href)
  const options = { ...context, gradeEvidence }
  adapter = typeof mod.createAdapter === 'function' ? await mod.createAdapter(options)
    : typeof mod.TaskAdapter === 'function' ? new mod.TaskAdapter(options) : mod.TaskAdapter
  if (!adapter) throw new Error('Export createAdapter or TaskAdapter from the local module')
  for (const key of ['reset','act','observe','grade','beforeGrade','close'] as const) {
    if ((key === 'close' || key === 'beforeGrade') && adapter[key] === undefined) continue
    if (typeof adapter[key] !== 'function') throw new Error('Expected adapter.'+key+'()')
  }
}

process.on('message', async ({method, args}: {method: string; args: unknown[]}) => {
  try {
    let result: unknown
    if (method === 'initialize' && !adapter) {
      await initialize(...args as Parameters<typeof initialize>)
    } else if (method === 'close') {
      await close()
    } else if (adapter && ['reset','act','observe','grade','beforeGrade'].includes(method)) {
      const fn = adapter[method as keyof TaskAdapter]
      if (fn) result = await Reflect.apply(fn, adapter, args)
    } else throw new Error('Unknown adapter operation')
    process.send?.({result})
  } catch (error) {
    process.send?.({error: error instanceof Error ? error.message : 'Adapter operation failed'})
  }
})
