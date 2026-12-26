const CACHE='racing2d-v21';
const CORE=['./','./index.html','./style.css','./app.js','./manifest.json','./icon-192.png','./icon-512.png','./car-vermelho.png','./car-azul.png','./car-prata.png','./car-preto.png','./car-branco.png','./car-amarelo.png','./title-concept.png','./car-reference-sheet.png','bg_costa.png','bg_serra.png','bg_deserto.png','bg_circuito.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('racing2d-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
function put(req,res){if(res&&res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy))}return res}
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  const code=req.mode==='navigate'||url.pathname.endsWith('/')||/\.(html|js|css|json)$/.test(url.pathname);
  if(code){
    // código: rede primeiro (atualizações chegam), cache se offline
    e.respondWith(fetch(req).then(res=>put(req,res)).catch(()=>caches.match(req).then(r=>r||caches.match('./index.html'))));
    return;
  }
  // imagens: cache primeiro
  e.respondWith(caches.match(req).then(r=>r||fetch(req).then(res=>put(req,res))));
});
