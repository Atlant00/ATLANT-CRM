const cacheName='atlant-crm-shell-1.0.6-1';
const assets=[
  "src/analytics.js",
  "styles/analytics.css",
  "atlant-streak.js",
  "styles/glass.css",
  "styles/editor.css",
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
  // Install only after every versioned shell resource is available.
  await cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('atlant-crm-shell-')&&name!==cacheName)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const url=new URL(req.url);url.search='';url.hash='';
  const key=url.href===self.registration.scope?new URL('index.html',url).href:url.href;
  if(!paths.has(key))return;
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(key)).then(hit=>hit||fetch(req)));
});
