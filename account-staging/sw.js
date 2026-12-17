// Only same-origin public artwork. Never intercept account, API, HTML or scripts.
const cacheName='aurum-art-v5';
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{
  for(const key of await caches.keys())if(key.startsWith('aurum-art-')&&key!==cacheName)await caches.delete(key);
 }catch{} // Storage can be disabled. The network remains usable.
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||request.destination!=='image'||request.headers.has('authorization')||
    request.headers.has('range')||url.origin!==self.location.origin||url.search||
    !/^\/(art|assets)\/(?:[a-f0-9]{20}\/)?[a-z0-9-]+\.(svg|webp)$/.test(url.pathname))return;
 const response=(async()=>{
   let cache;
   try{
     cache=await caches.open(cacheName);
     const hit=await cache.match(request);
     if(hit)return {image:hit};
   }catch{} // Cache read failure cannot block an image.
   const image=await fetch(request);
   if(cache&&image.status===200&&image.type==='basic'&&!image.redirected&&
      /^image\/(webp|svg\+xml)(;|$)/i.test(image.headers.get('content-type')||'')){
     // Clone before delivery. A slow write or full disk must not delay painting.
     const write=cache.put(request,image.clone()).catch(()=>{});
     return {image,write};
   }
   return {image};
 })();
 event.respondWith(response.then(r=>r.image));
 event.waitUntil(response.then(r=>r.write,()=>{}));
});
