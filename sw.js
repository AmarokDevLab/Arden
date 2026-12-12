const CACHE_NAME='arden-quest-pwa-v62-heroes-animales';
const ASSETS=['./juego.html','./src/main.js','./src/game.js','./src/render.js','./src/ui.js','./src/input.js','./src/audio.js','./src/data.js','./src/dungeon.js','./src/sprites.js','./src/art.js','./src/util.js','./src/style.css','./arden_el_caballero_pwa.html','./manifest.webmanifest','./icons/arden-192.png','./icons/arden-512.png','./icons/apple-touch-icon.png','./assets/arden_banner.jpg','./assets/arden_labyrinth.jpg','./assets/tutorial-exploration.png','./assets/tutorial-map.png','./coop.js'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(names=>Promise.all(names.filter(name=>name.startsWith('arden-quest-pwa-')&&name!==CACHE_NAME).map(name=>caches.delete(name)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 // Navegación: red primero para recibir siempre la versión nueva; sin conexión usa la copia guardada.
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(req,copy))}return response}).catch(()=>caches.match(req).then(cached=>cached||caches.match('./juego.html'))));
  return;
 }
 // Recursos: se sirven al instante desde la caché y se revalidan en segundo plano,
 // de modo que una actualización de coop.js o de las imágenes llega sin esperar otra versión.
 event.respondWith(caches.open(CACHE_NAME).then(async cache=>{
  const cached=await cache.match(req);
  const network=fetch(req).then(response=>{if(response.ok)cache.put(req,response.clone());return response}).catch(()=>cached);
  event.waitUntil(network.catch(()=>{}));
  return cached||network;
 }));
});
