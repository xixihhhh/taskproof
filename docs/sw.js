const PREFIX='taskproof-pwa-'
const CACHE=PREFIX+'sw2-2d3c8ebfdf4af47b'
const ASSETS=['./','./index.html','./embed.html','./embed-preview.svg','./iframe.html','./zh/','./zh/index.html','./assets/lab.js','./assets/style.css','./manifest.webmanifest','./favicon.svg','./assets/icon-192.png','./assets/icon-512.png','./task.schema.json']
const scope=self.registration.scope
const pages=new Set(ASSETS.filter(path=>path.endsWith('/') || path.endsWith('.html')).map(path=>new URL(path,scope).href))
const valid=(url,response)=>response.status===200 && !response.redirected &&
  (!pages.has(url) || response.headers.get('Content-Type')?.includes('text/html'))
const offline=()=>new Response('Unavailable offline',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // Ignore still-fresh HTTP entries without overwriting them on a failed upgrade.
    const entries=await Promise.all(ASSETS.map(async path=>{
      const url=new URL(path,scope).href
      const response=await fetch(new Request(url,{cache:'no-store'}))
      if(!valid(url,response)) {
        throw new Error('Cannot precache '+path)
      }
      return [url,response]
    }))
    const cache=await caches.open(CACHE)
    await Promise.all(entries.map(([url,response])=>cache.put(url,response)))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(PREFIX) && key!==CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET' || !req.url.startsWith(scope)) return
  const nav=req.mode==='navigate'
  const url=new URL(req.url)
  if(nav) {
    url.search=''
    url.hash=''
  }
  const cache=caches.open(CACHE)
  const cached=cache.then(store=>store.match(url.href))
  if(nav && pages.has(url.href)) {
    // Serve the installed page immediately and refresh only its own canonical URL.
    const refresh=fetch(req,{cache:'no-store'}).then(async response=>{
      if(valid(url.href,response)) await cache.then(store=>store.put(url.href,response.clone())).catch(()=>{})
      return response
    }).catch(offline)
    event.waitUntil(refresh)
    event.respondWith(cached.then(hit=>hit || refresh))
    return
  }
  event.respondWith((async()=>{
    const hit=await cached
    if(hit) return hit
    try { return await fetch(req,{cache:'no-store'}) }
    catch {
      if(nav) {
        const home=await cache.then(store=>store.match(new URL('./index.html',scope).href))
        if(home) return home
      }
      return offline()
    }
  })())
})
