import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test, vi } from 'vitest'

const scope='https://xixihhhh.github.io/taskproof/'
const pages=['','index.html','zh/','zh/index.html','embed.html','iframe.html']

function worker() {
  const handlers:Record<string,(event:object)=>void>={}
  const names=new Set(['taskproof-pwa-a5554c9518fd2530','sibling-pwa-v1','other-taskproof-pwa-old'])
  const entries=new Map<string,string>()
  const cache={
    put:async (url:string,res:Response)=>{entries.set(url,await res.text())},
    match:async (url:string)=>entries.has(url)?new Response(entries.get(url)):undefined,
  }
  const skipWaiting=vi.fn()
  const fetch=vi.fn(async(req:Request,init?:RequestInit)=>{
    // A browser cache hit would still contain the old page without the package warning.
    const fresh=(init?.cache ?? req.cache)==='no-store'
    return new Response(fresh?req.url:'previous release',{headers:{'Content-Type':'text/html'}})
  })
  runInNewContext(readFileSync('docs/sw.js','utf8'),{
    URL, Request, Response, fetch,
    self:{
      registration:{scope}, skipWaiting, clients:{claim:vi.fn()},
      addEventListener:(name:string,handler:(event:object)=>void)=>{handlers[name]=handler},
    },
    caches:{
      open:async(name:string)=>{names.add(name);return cache},
      keys:async()=>[...names],
      delete:async(name:string)=>names.delete(name),
    },
  })
  function lifecycle(name:string) {
    let pending!:Promise<void>
    handlers[name]!({waitUntil:(job:Promise<void>)=>{pending=job}})
    return pending
  }
  function navigate(url:string) {
    let response:Promise<Response>|undefined
    const refresh:Promise<unknown>[]=[]
    handlers.fetch!({
      request:{url,method:'GET',mode:'navigate'},
      respondWith:(job:Promise<Response>)=>{response=job},
      waitUntil:(job:Promise<unknown>)=>refresh.push(job),
    })
    return {response,refresh}
  }
  return {entries,names,fetch,skipWaiting,lifecycle,navigate}
}

test('upgrades both languages and embedded documents without reusing the HTTP cache',async()=>{
  const {entries,names,lifecycle,navigate,fetch}=worker()
  await lifecycle('install')
  await lifecycle('activate')
  expect([...names]).toEqual(['sibling-pwa-v1','other-taskproof-pwa-old',expect.stringMatching(/^taskproof-pwa-sw2-[a-f0-9]{16}$/)])
  expect(navigate(new URL('../sibling/',scope).href).response).toBeUndefined()
  for(const path of pages) {
    const url=scope+path
    expect(entries.get(url)).toBe(url)
    const {response,refresh}=navigate(url+'?source=test')
    expect(await (await response!).text()).toBe(url)
    expect(refresh).toHaveLength(1)
    await Promise.all(refresh)
    expect(entries.get(url)).toBe(url+'?source=test')
    expect(entries.has(url+'?source=test')).toBe(false)
  }
  fetch.mockRejectedValue(new Error('offline'))
  for(const path of pages) {
    const {response,refresh}=navigate(scope+path)
    expect(await (await response!).text()).toBe(scope+path+'?source=test')
    await Promise.all(refresh)
  }
})

test('never promotes a partial install or replaces a good localized page with an error',async()=>{
  const {lifecycle,fetch,entries,skipWaiting,navigate}=worker()
  fetch.mockResolvedValueOnce(new Response('unavailable',{status:503}))
  await expect(lifecycle('install')).rejects.toThrow('Cannot precache ./')
  expect(entries.size).toBe(0)
  expect(skipWaiting).not.toHaveBeenCalled()
  await lifecycle('install')
  fetch.mockResolvedValueOnce(new Response('not HTML'))
  await Promise.all(navigate(scope+'zh/').refresh)
  expect(entries.get(scope+'zh/')).toBe(scope+'zh/')
})
