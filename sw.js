const V="tclo-v136";
const FILES=["./","index.html","manifest.webmanifest","config.js","icon-192.png","icon-512.png","apple-touch-icon.png"];
/* Only keep real copies of our own files (v130): never an error page, a redirect or a Wi-Fi sign-in page.
   A saved page must really be the Loader Hub, and a script or icon must not be a web page. */
const MARK="tcw-loadlog-pin";
const ok=r=>r&&r.ok&&!r.redirected&&r.type==="basic";
const isHtml=r=>(r.headers.get("content-type")||"").indexOf("text/html")>=0;
async function keep(cache,key,r,page){if(!ok(r))return false;
 if(page){const t=await r.clone().text();if(t.indexOf(MARK)<0)return false}else if(isHtml(r))return false;
 await cache.put(key,r.clone());return true}
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>fetch(new Request(f,{cache:"reload"})).then(r=>keep(c,f,r,f==="./"||f==="index.html")).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
 const r=e.request;
 if(r.method!=="GET"||new URL(r.url).origin!==location.origin)return;
 const page=r.mode==="navigate"||(r.headers.get("accept")||"").includes("text/html");
 if(page){
  /* The page: network first. If it isn't really the Loader Hub (a Wi-Fi sign-in page), is slow (3 s) or the
     network is down, show the saved copy. With no saved copy, keep waiting for the network instead of giving up. */
  e.respondWith((async()=>{
   const c=await caches.open(V);
   const net=fetch(r.url,{cache:"no-cache"}).then(async n=>({n:n,real:await keep(c,r,n,true)}));
   const saved=(await caches.match(r))||(await caches.match("index.html"));
   if(!saved)return net.then(x=>x.n).catch(()=>new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;padding:24px"><h2>Can\'t reach the Loader Hub</h2><p>Check your signal or Wi-Fi, then reload.</p><button onclick="location.reload()" style="font-size:18px;padding:10px 18px">Reload</button></body>',{headers:{"Content-Type":"text/html"}}));
   try{const x=await Promise.race([net,new Promise((_,j)=>setTimeout(j,3000))]);return x.real?x.n:saved}catch(err){return saved}
  })());
  return;
 }
 e.respondWith(caches.match(r).then(m=>m||fetch(r).then(n=>{caches.open(V).then(c=>keep(c,r,n,false));return n})));
});
