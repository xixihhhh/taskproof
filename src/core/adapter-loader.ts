import { fork } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Task } from '../spec/types.js'
import type { Awaitable, gradeEvidence, TaskAdapter } from './runtime.js'
import { workspaceFile } from './local-file.js'

export interface AdapterContext {
  task: Task
  release: string
  gradeEvidence: typeof gradeEvidence
}
export type AdapterModule =
  | { createAdapter(context: AdapterContext): Awaitable<TaskAdapter> }
  | { TaskAdapter: TaskAdapter | (new (context: AdapterContext) => TaskAdapter) }

/** Load trusted code selected *only* by the operator. Call close in a finally block. */
export async function loadAdapter(file: string, task: Task, release = 'fixed-release'): Promise<TaskAdapter> {
  const path = workspaceFile(process.cwd(),file,['.mjs'],1_048_576)
  const host = fileURLToPath(new URL('./adapter-host.js',import.meta.url))
  const scratch = process.env.TASKPROOF_ACTION_TMP
  const child = fork(host, {
    stdio: ['ignore','ignore','inherit','ipc'], serialization: 'advanced',
    cwd: scratch,
    execArgv: ['--max-old-space-size=256', ...scratch ? [
      '--permission', '--allow-fs-read='+host, '--allow-fs-read='+dirname(path),
      '--allow-fs-read='+scratch, '--allow-fs-write='+scratch
    ] : []]
  })
  let pending: ((error?: Error, result?: unknown) => void) | undefined
  let closed = false
  const exited = new Promise<void>(resolve => {
    const finish = () => {
      pending?.(new Error('Adapter process exited unexpectedly'))
      resolve()
    }
    child.once('exit',finish)
    child.once('close',finish) // Spawn failures may have no exit event.
  })
  child.on('error',error => pending?.(error))
  child.on('message',({error,result}: {error?: string; result?: unknown}) => {
    pending?.(error === undefined ? undefined : new Error(error || 'Adapter operation failed'),result)
  })
  function call<T>(method: string, ...args: unknown[]) {
    return new Promise<T>((resolve,reject) => {
      if (!child.connected || child.killed || closed) return reject(new Error('Adapter process is unavailable'))
      if (pending) return reject(new Error('Adapter operation already in progress'))
      // Playwright waits for Chrome to flush its profile during a graceful close.
      const timer = setTimeout(() => {
        child.kill('SIGTERM')
        pending?.(new Error('Adapter timed out during '+method))
      }, method === 'close' ? 30_000 : 15_000)
      const done = pending = (error?: Error, value?: unknown) => {
        clearTimeout(timer)
        pending = undefined
        if (error) reject(error)
        else resolve(value as T)
      }
      try { child.send({method,args}, error => { if (error) done(error) }) }
      catch (error) { done(error as Error) }
    })
  }
  async function close() {
    if (closed) return
    try {
      if (child.connected && !child.killed) await call('close')
    } finally {
      closed = true
      if (child.connected) child.disconnect()
      const timer = setTimeout(() => child.kill('SIGKILL'), 16_000)
      await exited
      clearTimeout(timer)
    }
  }
  try { await call('initialize',path,{task,release}) }
  catch (error) { await close(); throw error }
  return {
    reset: fixture => call<void>('reset',fixture),
    act: action => call<void>('act',action),
    observe: () => call('observe'),
    beforeGrade: () => call<void>('beforeGrade'),
    grade: (spec,history) => call('grade',spec,history),
    close
  }
}
