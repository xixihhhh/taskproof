const PREFIX='taskproof-pwa-'
const CACHE=PREFIX+'aaebff4309a2d8d8'
const ASSETS=['./','./index.html','./embed.html','./embed-preview.svg','./iframe.html','./zh/','./zh/index.html','./assets/lab.js','./assets/style.css','./manifest.webmanifest','./favicon.svg','./assets/icon-192.png','./assets/icon-512.png','./task.schema.json']
const scope=self.registration.scope
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    await cache.addAll(ASSETS.map(path=>new URL(path,scope).href))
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
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    const nav=req.mode==='navigate'
    const url=new URL(req.url)
    if(nav) url.search=''
    const cached=await cache.match(url.href)
    if(cached) return cached
    try { return await fetch(req) }
    catch {
      if(nav) {
        const home=await cache.match(new URL('./index.html',scope).href)
        if(home) return home
      }
      return new Response('Unavailable offline',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
    }
  })())
})
