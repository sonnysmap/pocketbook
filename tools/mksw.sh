#!/bin/sh
# Rewrites sw.js with a new cache version. Run after changing any app file.
cd "$(dirname "$0")/.."
FILES='"./", "index.html", "style.css", "app.js", "config.js", "lock.js", "vendor.js", "seed.js", "intro.js", "art.js", "flags-data.js", "flags.js", "flags.json", "passport-data.js", "passport.js", "map.json", "daily-data.js", "guests-data.js", "guests.js", "hole-data.js", "hole.js", "sky-data.js", "sky-map.js", "sky.js", "daily.js", "manifest.webmanifest", "home.jpg", "icon-192-v3.png", "icon-512-v3.png", "icon-maskable-v3.png", "apple-touch-icon-v3.png", "fonts/figtree.woff2", "fonts/gloock.woff2"'
V=$(cat index.html style.css app.js config.js vendor.js seed.js lock.js intro.js art.js flags-data.js flags.js flags.json passport-data.js passport.js map.json daily-data.js guests-data.js guests.js hole-data.js hole.js sky-data.js sky-map.js sky.js daily.js manifest.webmanifest home.jpg fonts/*.woff2 | sha1sum | cut -c1-10)
cat > sw.js <<JS
const V='pb-$V';const FILES=[$FILES];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(r,{ignoreSearch:true})||(r.mode==='navigate'?await c.match('index.html'):null);
  const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}).catch(()=>null);
  return hit||await net||new Response('Offline',{status:503})}))});
JS
echo "sw $V"
