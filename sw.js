const SHELL='shell-v34';
const FILES=['./','index.html','app.css','app.js','manifest.json','icon-192.png','icon-512.png','lib/maplibre-gl.js','lib/maplibre-gl.css','lib/pdf.min.js','lib/pdf.worker.min.js','data/routes_index.json','data/poi.geojson','data/search.json','data/networks.json','data/network_areas.geojson','data/network_links.geojson','data/link_suggest.json','data/overview.geojson','data/wilderness.geojson','data/blm_areas.geojson','data/sheets.json','data/blm_maps.json','data/blm_docs.json','data/blm_units.geojson','data/areas.geojson','data/county_roads.geojson','data/extra_maps.json','data/rules.json','data/owners.json','lib/fonts/Open Sans Semibold/0-255.pbf','lib/fonts/Open Sans Semibold/256-511.pbf','lib/fonts/Open Sans Semibold/8192-8447.pbf'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  const isTile=url.hostname==='basemap.nationalmap.gov'||url.hostname==='server.arcgisonline.com'||url.hostname==='clarity.maptiles.arcgis.com';
  const isPdf=url.pathname.endsWith('.pdf')||url.pathname.includes('/sheets/');
  const isShell=url.origin===self.location.origin && !isPdf && !url.pathname.includes('/lib/');
  e.respondWith((async()=>{
    if(isShell){
      // App code and data: network first so updates show up right away; cached copy when offline or slow.
      try{
        const r=await Promise.race([fetch(req,{cache:'no-cache'}), new Promise((_,rej)=>setTimeout(()=>rej('slow'),5000))]);
        if(r.ok){ const c=await caches.open(SHELL); c.put(req,r.clone()); }
        return r;
      }catch(err){
        const hit=await caches.match(req,{ignoreSearch:true}); if(hit) return hit;
        if(req.mode==='navigate'){ const s=await caches.match('index.html'); if(s) return s; }
        return new Response('',{status:504,statusText:'offline'});
      }
    }
    const hit=await caches.match(req,{ignoreSearch:true}); if(hit) return hit;
    try{
      const r=await fetch(req);
      if(r.ok && (isTile||isPdf)){ const c=await caches.open(isTile?'map-tiles':'mvum-pdfs'); c.put(req,r.clone()); }
      return r;
    }catch(err){
      if(req.mode==='navigate'){ const s=await caches.match('index.html'); if(s) return s; }
      return new Response('',{status:504,statusText:'offline'});
    }
  })());
});
