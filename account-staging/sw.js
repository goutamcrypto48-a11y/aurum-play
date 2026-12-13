// Cache only immutable public artwork. Never intercept auth, API, configuration or HTML.
const cacheName='aurum-art-v2';
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('aurum-art-')&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||!/^\/assets\/[a-z0-9-]+\.(svg|webp)$/.test(url.pathname)||url.search)return;
 event.respondWith((async()=>{
   const cache=await caches.open(cacheName);
   const hit=await cache.match(event.request);
   if(hit)return hit;
   const response=await fetch(event.request);
   if(response.ok)await cache.put(event.request,response.clone());
   return response;
 })());
});
