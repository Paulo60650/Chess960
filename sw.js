const version='cavalier960-BUILDID'
const assets=['index.html','manifest.webmanifest','192.png','512.png','mask.png','180.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets.map(x=>new Request(new URL(x,self.registration.scope),{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('cavalier960-')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 const path=e.request.url.slice(self.registration.scope.length).split('?')[0]||'index.html'
 if(assets.includes(path))e.respondWith(caches.open(version).then(c=>c.match(path)).then(r=>r||fetch(e.request)))
})
