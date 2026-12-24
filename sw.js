const SHELL='shell-v40';
const FILES=['./','index.html','app.css','app.js','manifest.json','icon-192.png','icon-512.png','lib/maplibre-gl.js','lib/maplibre-gl.css','lib/pdf.min.js','lib/pdf.worker.min.js','data/routes_index.json','data/poi.geojson','data/search.json','data/networks.json','data/network_areas.geojson','data/network_links.geojson','data/link_suggest.json','data/overview.geojson','data/wilderness.geojson','data/blm_areas.geojson','data/sheets.json','data/blm_maps.json','data/blm_docs.json','data/blm_units.geojson','data/areas.geojson','data/extra_maps.json','data/rules.json','data/owners.json','lib/fonts/Open Sans Semibold/0-255.pbf','lib/fonts/Open Sans Semibold/256-511.pbf','lib/fonts/Open Sans Semibold/8192-8447.pbf'];
self.addEventListener('install',e=>{ e.waitUntil((async()=>{ const c=await caches.open(SHELL);
  await Promise.all(FILES.map(async f=>{ const u=new URL(f,self.registration.scope); const r=await fetch(u,{cache:'no-cache'}); if(!r.ok) throw new Error(f);
    await c.put(f==='./'||f==='index.html'?new URL('index.html',self.registration.scope).href:u.origin+u.pathname, r); }));
  await self.skipWaiting(); })()); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
// Caches: SHELL = app + data (this version); 'map-tiles' = tiles the user saved for offline;
// 'tiles-recent' = tiles seen while browsing, capped; 'mvum-pdfs' = official maps and saved data.
// Every lookup goes to one named cache by exact URL. (caches.match() across all caches with ignoreSearch
// scans every stored entry; with tens of thousands of tiles cached that made each request crawl.)
const RECENT='tiles-recent', RECENT_MAX=4000; let puts=0;
async function trimRecent(){ const c=await caches.open(RECENT); const k=await c.keys(); if(k.length>RECENT_MAX) for(const r of k.slice(0,k.length-Math.round(RECENT_MAX*0.75))) await c.delete(r); }
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  const isTile=url.hostname==='basemap.nationalmap.gov'||url.hostname==='server.arcgisonline.com'||url.hostname==='clarity.maptiles.arcgis.com';
  const isPdf=url.pathname.endsWith('.pdf')||url.pathname.includes('/sheets/');
  const isShell=url.origin===self.location.origin && !isPdf;
  if(!isShell && !isTile && !isPdf) return;   // anything else: straight to the network
  e.respondWith((async()=>{
    if(isShell){
      // stale-while-revalidate: answer from the cache at once, refresh in the background
      const c=await caches.open(SHELL);
      const key=req.mode==='navigate'?new URL('index.html',self.registration.scope).href:url.origin+url.pathname;
      let hit=await c.match(key);
      if(!hit && url.pathname.includes('/data/')) hit=await (await caches.open('mvum-pdfs')).match(url.href);
      const net=fetch(req,{cache:'no-cache'}).then(r=>{ if(r.ok) c.put(key,r.clone()); return r; }).catch(()=>null);
      if(hit){ e.waitUntil(net); return hit; }
      const r=await net; if(r) return r;
      return new Response('',{status:504,statusText:'offline'});
    }
    if(isTile){
      const saved=await (await caches.open('map-tiles')).match(req.url); if(saved) return saved;
      const rc=await caches.open(RECENT); const hit=await rc.match(req.url); if(hit) return hit;
      try{ const r=await fetch(req); if(r.ok){ rc.put(req.url,r.clone()); if(++puts%200===0) e.waitUntil(trimRecent()); } return r; }
      catch(err){ return new Response('',{status:504,statusText:'offline'}); }
    }
    const pc=await caches.open('mvum-pdfs'); const hit=await pc.match(req.url); if(hit) return hit;
    try{ const r=await fetch(req); if(r.ok) pc.put(req.url,r.clone()); return r; }
    catch(err){ return new Response('',{status:504,statusText:'offline'}); }
  })());
});
