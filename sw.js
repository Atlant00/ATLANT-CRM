const cacheName='atlant-crm-shell-1.0.1-1';
const assets=[
  "atlant-streak.js",
  "styles/glass.css",
  "src/glass.js",
  "src/model.js",
  "src/store.js",
  "src/cloud.js",
  "src/ui.js",
  "src/views.js",
  "src/forms.js",
  "src/app.js",
  "assets/veil.svg",
  "assets/icon.svg",
  "manifest.webmanifest",
  "index.html",
  "styles/tokens.css",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "styles/app.css"
];
const paths=new Set(assets.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('atlant-crm-shell-')&&name!==cacheName)await caches.delete(name);
  await self.clients.claim();
  for(const client of await self.clients.matchAll({type:"window"}))if(client.url.startsWith(self.registration.scope))client.postMessage("crm-shell-ready");
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const url=new URL(req.url);url.search='';url.hash='';
  const key=url.href===self.registration.scope?new URL('index.html',url).href:url.href;
  if(!paths.has(key))return;
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(key)).then(hit=>hit||fetch(req)));
});
