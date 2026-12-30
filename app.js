{
'use strict';
const $ = s => document.querySelector(s);
const TILE = {
  img: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
  topo: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
  eimg: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  clar: 'https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  etopo: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
  roads: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  places: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
};
let namesOn = store0('names', true);
const BASES=['img','eimg','clar','topo','etopo'];
const BASENAME={img:'USGS imagery',eimg:'Esri imagery',clar:'Esri Clarity',topo:'USGS topo',etopo:'Esri topo'};
const isImg=b=>b==='img'||b==='eimg'||b==='clar';
function store0(k,d){ try{ const v=localStorage.getItem(k); return v===null?d:JSON.parse(v); }catch(e){ return d; } }
const COLOR0 = {nomvum:'#00b8ff', county:'#00a3a3', ride:'#0a63ff', open:'#ff8a00', closed:'#8b8f94', nosxs:'#e0201b', wide:'#9b1dff', special:'#ff00c8', private:'#e0b77a', fsclosed:'#f4f4f4'};
const _ls=(k,d)=>{ try{ const v=localStorage.getItem(k); return v===null?d:JSON.parse(v); }catch(e){ return d; } };
const COLOR = Object.assign({},COLOR0,_ls('colors',{}));   // the rider can recolor routes in the legend
let SIMPLE=!!_ls('simpleColors',false);                    // all rideable classes in one color
const KIND = {
  ride:['Rideable yearlong','#0a63ff'], seasonal:['Seasonal','#d97700'], nosxs:['NO SxS – highway-legal only','#e0201b'],
  wide:['Trail over 50 in – check MVUM','#9b1dff'], county:['County road – ATV-open by ordinance','#00a3a3'], nomvum:['Open road – forest has no MVUM','#00b8ff'], special:['Special designation – check MVUM','#c0009a'], private:['Private road – no public right (unposted roads: see note)','#b8864b'], fsclosed:['Closed Forest Service road – no motor vehicles','#6b6f74']
};
let LAYF = (()=>{ try{ const v=JSON.parse(localStorage.getItem('layers')||'{}'); return v.fsc!==false; }catch(e){ return true; } })();
let LAYP = (()=>{ try{ const v=JSON.parse(localStorage.getItem('layers')||'{}'); return v.priv!==false; }catch(e){ return true; } })();
let todayOn = true, sheets = [], routes = null, base = (()=>{ try{ const b=JSON.parse(localStorage.getItem('base')); return ['img','eimg','clar','topo','etopo'].includes(b)?b:'img'; }catch(e){ return 'img'; } })(), BLM = null, RULES = null, AREAS = null;
const store = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
function toast(msg, ms=2500){ const s=$('#status'); s.textContent=msg; s.classList.remove('hidden'); clearTimeout(toast.t); if(ms) toast.t=setTimeout(()=>s.classList.add('hidden'), ms); }

/* ---------- dates ---------- */
const now = new Date(); const TODAY = (now.getMonth()+1)*100 + now.getDate();
const inRange = (t,[a,b]) => a<=b ? (t>=a && t<=b) : (t>=a || t<=b);
const fmt = n => String(Math.floor(n/100)).padStart(2,'0')+'/'+String(n%100).padStart(2,'0');
function status(p){
  if(p.c!=='seasonal') return p.c;
  if(p.open) return p.open.some(r=>inRange(TODAY,r)) ? 'open' : 'closed';
  if(p.closed) return p.closed.some(r=>inRange(TODAY,r)) ? 'closed' : 'open';
  return 'closed'; // gated, dates not recorded: treat as closed until verified
}

/* ---------- map ---------- */
let INSUG=null;
const view = (()=>{ const sm=location.hash.match(/^#sug=([\w-]+)/);
  if(sm){ try{ const s=JSON.parse(decodeURIComponent(escape(atob(sm[1].replace(/-/g,'+').replace(/_/g,'/'))))); history.replaceState(null,'',location.pathname+location.search); INSUG=s; return {c:s.ll,z:15}; }catch(e){} }
  const m=location.hash.match(/^#map=([\d.]+)\/(-?[\d.]+)\/(-?[\d.]+)/); if(m){ history.replaceState(null,'',location.pathname+location.search); return {c:[+m[3],+m[2]],z:+m[1]}; } return store.get('view', {c:[-121.55,44.2], z:10}); })();
// tools for the map's builder (near-miss review): on with ?dev=1, off with ?dev=0, or on automatically once this phone has reviews
const DEV=(()=>{ const q=new URLSearchParams(location.search); if(q.has('dev')) store.set('dev',q.get('dev')!=='0'); const v=store.get('dev',null); return v===null?Object.keys(store.get('linkrev',{})).length>0:!!v; })();
document.body.classList.toggle('dev',DEV);
if(INSUG && DEV){ const L=store.get('sugs',[]), k=INSUG.at+'|'+INSUG.ll.join(','); if(!L.some(x=>x.at+'|'+x.ll.join(',')===k)){ L.push(INSUG); store.set('sugs',L); } }
const map = new maplibregl.Map({
  container:'map', center:view.c, zoom:view.z, maxZoom:18, attributionControl:{compact:true},
  style:{version:8, glyphs:new URL('lib/fonts/',location.href).href+'{fontstack}/{range}.pbf', sources:{
      roads:{type:'raster', tiles:[TILE.roads], tileSize:256, maxzoom:19, attribution:'Road &amp; place names: Esri and its data providers'},
      places:{type:'raster', tiles:[TILE.places], tileSize:256, maxzoom:19},
      img:{type:'raster', tiles:[TILE.img], tileSize:256, maxzoom:16, attribution:'USGS The National Map'},
      topo:{type:'raster', tiles:[TILE.topo], tileSize:256, maxzoom:16, attribution:'USGS The National Map'},
      eimg:{type:'raster', tiles:[TILE.eimg], tileSize:256, maxzoom:19, attribution:'Imagery: Esri, Maxar, Earthstar Geographics'},
      clar:{type:'raster', tiles:[TILE.clar], tileSize:256, maxzoom:19, attribution:'Imagery: Esri World Imagery (Clarity)'},
      etopo:{type:'raster', tiles:[TILE.etopo], tileSize:256, maxzoom:19, attribution:'Topo: Esri, USGS, NOAA'}},
    layers:BASES.map(k=>({id:k,type:'raster',source:k,layout:{visibility:k===base?'visible':'none'}})).concat([
      {id:'ref-roads',type:'raster',source:'roads',paint:{'raster-opacity':0.85},layout:{visibility:namesOn?'visible':'none'}},
      {id:'ref-places',type:'raster',source:'places',layout:{visibility:namesOn?'visible':'none'}}])}
});
window.sxsMap=map;
map.addControl(new maplibregl.ScaleControl({unit:'imperial'}), 'bottom-left');
map.on('moveend', ()=>store.set('view',{c:map.getCenter().toArray(), z:map.getZoom()}));

function lineColor(){
  const R=COLOR.ride, c=k=>SIMPLE?R:COLOR[k];
  return ['match',['get', todayOn ? 'st' : 'st0'], 'ride',R,'open',c('open'),'closed',COLOR.closed,'nosxs',COLOR.nosxs,'wide',c('wide'),'county',c('county'),'nomvum',c('nomvum'),COLOR.special];
}
function applyColors(){
  for(const id of ['routes','ov']) if(map.getLayer(id)) map.setPaintProperty(id,'line-color',lineColor());
  if(map.getLayer('routes-private')) map.setPaintProperty('routes-private','line-color',COLOR.private);
  if(map.getLayer('routes-fsclosed')) map.setPaintProperty('routes-fsclosed','line-color',COLOR.fsclosed);
  legendColors();
}
function legendColors(){
  document.querySelectorAll('.legend li[data-k]').forEach(li=>{ const k=li.dataset.k, merged=SIMPLE&&['open','wide','county','nomvum'].includes(k);
    const col=merged?COLOR.ride:COLOR[k]; li.querySelector('i').style.setProperty('--c',col); const inp=li.querySelector('input'); if(inp) inp.value=col; li.classList.toggle('merged',merged); });
}
// Start as soon as the style is ready, not on 'load' (which waits for the base-map imagery to arrive;
// a slow USGS/Esri tile server held the routes back for 20-30 s).
const _ready=[]; let _isReady=false;
function onReady(fn){ if(_isReady) setTimeout(fn,0); else _ready.push(fn); }
map.once('load',()=>{ window.__tLoad=performance.now(); });
map.once('style.load',()=>{ _isReady=true; window.__tStyle=performance.now(); for(const f of _ready.splice(0)) f(); });
onReady( async ()=>{
  toast('Loading routes…', 0);
  const J=u=>fetch(u).then(x=>x.json());
  const [ri, a, s, bm, bd, em, ru, ar] = await Promise.all([J('data/routes_index.json'), J('data/blm_areas.geojson'), J('data/sheets.json'), J('data/blm_maps.json'), J('data/blm_docs.json'),
    J('data/extra_maps.json'), J('data/rules.json'), J('data/areas.geojson')]);
  sheets = s.concat(bm, em); BLM = bd; RULES = ru; AREAS = ar; indexPolys(ar);
  RIDX = ri; const r = {type:'FeatureCollection', features: []}; routes = r;
  ar.features.forEach(f=>{ if(f.properties.t==='tma') f.properties.on = tmaToday(f.properties)==='active' ? 1 : 0; });
  map.addSource('zones',{type:'geojson',data:{type:'FeatureCollection',features:ar.features.filter(f=>f.properties.t==='tma')}});
  map.addLayer({id:'tma',type:'fill',source:'zones',layout:{visibility:'none'},paint:{'fill-color':'#7b1fa2','fill-opacity':['case',['==',['get','on'],1],0.28,0.04]}});
  map.addLayer({id:'tma-edge',type:'line',source:'zones',layout:{visibility:'none'},paint:{'line-color':'#6a1b9a','line-width':['case',['==',['get','on'],1],2.6,1.2],'line-dasharray':[3,2]}});
  map.addSource('own',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addSource('wild',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'wild',type:'fill',source:'wild',paint:{'fill-color':['match',['get','t'],'W','#b71c1c','#e65100'],'fill-opacity':['match',['get','t'],'W',0.16,0.10]}});
  map.addLayer({id:'wild-edge',type:'line',source:'wild',filter:['==',['get','t'],'W'],paint:{'line-color':'#8e0000','line-opacity':0.9,'line-width':['interpolate',['linear'],['zoom'],7,1.2,12,2.6]}});
  map.addLayer({id:'wsa-edge',type:'line',source:'wild',filter:['!=',['get','t'],'W'],paint:{'line-color':'#e65100','line-opacity':0.9,'line-dasharray':[3,2],'line-width':['interpolate',['linear'],['zoom'],7,1,12,2.2]}});
  map.addLayer({id:'wild-name',type:'symbol',source:'wild',minzoom:8,layout:{'text-field':['get','n'],'text-font':['Open Sans Semibold'],'text-size':12,'symbol-placement':'point','text-max-width':8,'text-optional':true},paint:{'text-color':'#7f0000','text-halo-color':'#fff','text-halo-width':1.5}});
  loadWild().then(d=>{ map.getSource('wild').setData(d); setWild(); });
  map.addLayer({id:'own',type:'fill',source:'own',layout:{visibility:'none'},paint:{'fill-color':['match',['get','k'],'v','#ff3b30','i','#ff9f0a','t','#a05a2c','s','#34c759','#8e8e93'],'fill-opacity':0.2}});
  map.addLayer({id:'own-edge',type:'line',source:'own',layout:{visibility:'none'},minzoom:10,paint:{'line-color':['match',['get','k'],'v','#c4261d','i','#c77600','t','#6e3b16','s','#1f8a3e','#636366'],'line-width':1}});
  prepFeats(r.features);
  map.addSource('areas',{type:'geojson',data:a});
  map.addLayer({id:'areas',type:'fill',source:'areas',layout:{visibility:'none'},paint:{'fill-color':['match',['get','k'],'Open','#18b84a','Limited to Designated','#ff9000','#e0201b'],'fill-opacity':0.22}});
  map.addLayer({id:'areas-edge',type:'line',source:'areas',layout:{visibility:'none'},paint:{'line-color':['match',['get','k'],'Open','#0d8a35','Limited to Designated','#c76d00','#b3261e'],'line-width':1.5}});
  map.addSource('routes',{type:'geojson',data:r,tolerance:0.2});
  map.addLayer({id:'routes-private',type:'line',source:'routes',minzoom:10.5,filter:['==',['get','c'],'private'],layout:{visibility:LAYP?'visible':'none'},paint:{'line-color':COLOR.private,'line-opacity':0.9,'line-dasharray':[2,1.5],'line-width':['interpolate',['linear'],['zoom'],10.5,1,14,2.6]}});
  map.addSource('marks',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'marks-halo',type:'line',source:'marks',paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],10,3,14,6],'line-opacity':0.8}});
  map.addLayer({id:'marks',type:'line',source:'marks',paint:{'line-color':'#9c27b0','line-dasharray':[2,1],'line-width':['interpolate',['linear'],['zoom'],10,1.6,14,3.4]}});
  loadMarks();
  map.addSource('overview',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'ov-halo',type:'line',source:'overview',paint:{'line-color':'#ffffff','line-opacity':0.5,'line-width':['interpolate',['linear'],['zoom'],5,['match',['get','mj'],2,2.4,1.4],9,['match',['get','mj'],2,4,3]]}});
  map.addLayer({id:'ov',type:'line',source:'overview',paint:{'line-color':lineColor(),'line-width':['interpolate',['linear'],['zoom'],5,['match',['get','mj'],2,1.6,0.8],9,['match',['get','mj'],2,2.6,1.6]]}});
  fetch('data/overview.geojson').then(r=>r.json()).then(d=>{ for(const f of d.features){ const p=f.properties; p.st=status(p); p.st0=p.c==='seasonal'?'open':p.c; } map.getSource('overview').setData(d); lastThr=-1; applySpur(); if(map.getZoom()<DETZ().tiles) toast('Showing long routes statewide – zoom in for every road',3000); }).catch(()=>{});
  map.addLayer({id:'routes-fsclosed',type:'line',source:'routes',minzoom:11.5,filter:['==',['get','c'],'fsclosed'],layout:{visibility:LAYF?'visible':'none'},paint:{'line-color':COLOR.fsclosed,'line-opacity':0.85,'line-dasharray':[0.6,1.6],'line-width':['interpolate',['linear'],['zoom'],11.5,1,15,2.6]}});
  map.addLayer({id:'routes-halo',type:'line',source:'routes',filter:['!',['in',['get','c'],['literal',['private','fsclosed']]]],paint:{'line-color':'#ffffff','line-opacity':0.55,'line-width':['interpolate',['linear'],['zoom'],9,2,14,6]}});
  map.addLayer({id:'routes',type:'line',source:'routes',filter:['!',['in',['get','c'],['literal',['private','fsclosed']]]],paint:{'line-color':lineColor(),'line-width':['interpolate',['linear'],['zoom'],9,1.4,14,4],'line-dasharray':[2.2,1.4]}});
  map.addLayer({id:'sel',type:'line',source:'routes',filter:['==',['id'],-1],paint:{'line-color':'#ffe600','line-width':['interpolate',['linear'],['zoom'],9,5,14,10],'line-opacity':0.75}},'routes');
  map.addLayer({id:'route-labels',type:'symbol',source:'routes',minzoom:12.5,layout:{visibility:namesOn?'visible':'none',
    'symbol-placement':'line','text-field':['get','l'],'text-font':['Open Sans Semibold'],'text-size':['interpolate',['linear'],['zoom'],12.5,12,16,15],
    'symbol-spacing':260,'text-max-angle':60,'text-padding':2},
    paint:{'text-color':'#0b1f44','text-halo-color':'#ffffff','text-halo-width':1.8}});
  addPoiLayers();
  map.addSource('track',{type:'geojson',data:trackGeo()});
  map.addLayer({id:'track',type:'line',source:'track',paint:{'line-color':'#111','line-width':3.5}});
  $('#oAllMb').textContent = Math.round(sheets.reduce((t,x)=>t+x.mb,0)+RIDX.tiles.reduce((t,x)=>t+x.mb/5,0));
  const upd=()=>{ const v=offlineSet(); $('#oPdfMb').textContent=Math.max(1,Math.round(v.mb)); }; map.on('moveend',upd); upd();
  lastThr=-1; applySpur();
  map.on('moveend', loadTilesInView); await loadTilesInView();
});
/* ---------- route tiles: load the 1-degree files the view needs ---------- */
let RIDX=null, nextId=0; const tileState={};
function prepFeats(fs){ for(const f of fs){ const p=f.properties; if(typeof p.d==='number') p.d=RIDX.descs[p.d]; p.l=shortName(p); f.id=nextId++; p.st=status(p); p.st0=p.c==='seasonal'?'open':p.c; } }
// Route tiles. Zoomed in (>= mjOnly): quarter-degree tiles with every road (data/rq). Zoomed out: one-degree
// tiles with only the longer roads (data/rm). Only tiles near the view stay in memory, under a feature budget,
// so the phone never holds more than it needs.
const TF={}, SEEN={}, BUDGET=70000; let ACT='';
const qset=()=>RIDX.q||RIDX.tiles, mset=()=>RIDX.m||RIDX.tiles;
function activeSet(){ const z=map.getZoom(); return (FOCUS&&FOCUS.small)||z>=DETZ().mjOnly ? 'q' : 'm'; }
function evictTiles(changed){
  const b=map.getBounds(), pad=0.25, now=Date.now(), act=activeSet();
  const near=t=>t.b[0]<=b.getEast()+pad && t.b[2]>=b.getWest()-pad && t.b[1]<=b.getNorth()+pad && t.b[3]>=b.getSouth()-pad;
  const L=act==='q'?qset():mset(), pre=act==='q'?'data/rq/':'data/rm/';
  for(const t of L) if(TF[t.f] && near(t)) SEEN[t.f]=now;
  const keep=new Set(FOCUS&&FOCUS.small?FOCUS.q:[]);
  let have=Object.keys(TF), tot=have.reduce((a,f)=>a+TF[f].length,0);
  if(tot>BUDGET){
    for(const f of have.filter(f=>!keep.has(f) && SEEN[f]<now).sort((a,c)=>(a.startsWith(pre)-c.startsWith(pre))||(SEEN[a]-SEEN[c]))){
      tot-=TF[f].length; delete TF[f]; delete tileState[f]; changed=true; if(tot<=BUDGET) break; }
  }
  if(act!==ACT){ ACT=act; changed=true; }
  if(changed){ routes.features=[].concat(...Object.keys(TF).filter(f=>f.startsWith(pre)||!RIDX.q).map(f=>TF[f])); map.getSource('routes').setData(routesData()); }
  if(changed && !window.__booted && routes.features.length){ window.__booted=1; const t=(performance.now()/1000).toFixed(1);
    try{ localStorage.setItem('boot',JSON.stringify({t,st:((window.__tStyle||0)/1000).toFixed(1),at:Date.now(),sw:!!(navigator.serviceWorker&&navigator.serviceWorker.controller)})); }catch(e){} }
}
async function loadTilesInView(){
  if(!RIDX) return; const b=map.getBounds(), z=map.getZoom(), act=activeSet();
  const pad=act==='q'?0.1:0.25, W=b.getWest()-pad, E=b.getEast()+pad, S=b.getSouth()-pad, N=b.getNorth()+pad;
  const inBox=t=>t.b[0]<=E && t.b[2]>=W && t.b[1]<=N && t.b[3]>=S;
  let need;
  if(FOCUS && FOCUS.small) need=qset().filter(t=>!tileState[t.f] && (FOCUS.q.includes(t.f) || (FOCUS_ALL && act==='q' && inBox(t))));
  else{ if(z<DETZ().tiles){ evictTiles(false); return; } need=(act==='q'?qset():mset()).filter(t=>!tileState[t.f] && inBox(t)); }
  if(!need.length){ evictTiles(false); return; }
  need.forEach(t=>tileState[t.f]='loading'); toast('Loading routes…',0);
  // tiles in the actual view first; each one shows as soon as it arrives
  const inV=t=>t.b[0]<=b.getEast() && t.b[2]>=b.getWest() && t.b[1]<=b.getNorth() && t.b[3]>=b.getSouth();
  need.sort((x,y)=>inV(y)-inV(x));
  let pend=null; const flush=()=>{ pend=null; evictTiles(true); };
  await Promise.all(need.map(t=>fetch(t.f).then(x=>x.json()).then(d=>{ tileState[t.f]='ok'; const fs=d.features; prepFeats(fs); TF[t.f]=fs; SEEN[t.f]=Date.now();
    if(!pend) pend=setTimeout(flush,120); }).catch(e=>{ delete tileState[t.f]; })));
  if(pend){ clearTimeout(pend); flush(); }
  toast(FOCUS?`${FOCUS.n} – ${FOCUS.mi.toLocaleString()} mi loaded`:`${routes.features.length.toLocaleString()} routes loaded`);
}
window.loadTilesInView=loadTilesInView;

map.on('click', e=>{
  if(Date.now()-swallowTap<700) return;  // that tap only closed a panel
  if(PLAN.on){ planTap(e.lngLat); return; }
  if(ED.on){ edTap(e.lngLat); return; }
  const p=e.point, b=[[p.x-14,p.y-14],[p.x+14,p.y+14]];
  if(map.getLayer('medit-pt')){ const mh=map.queryRenderedFeatures(b,{layers:['medit-pt','medit-line']}); if(mh.length){ showEditCard(mh[0].properties.id); return; } }
  if(DEV&&map.getLayer('sugs')){ const sh=map.queryRenderedFeatures(b,{layers:['sugs']}); if(sh.length){ const s=SUGS.find(x=>sugKey(x)===sh[0].properties.k); if(s){ showSug(s); return; } } }
  const ph = map.getLayer('poi') ? map.queryRenderedFeatures(b,{layers:['poi']}) : [];
  if(ph.length){ showPoi(ph[0]); return; }
  if(map.getLayer('imports')){ const ih=map.queryRenderedFeatures(b,{layers:['imports-pts','imports']}); if(ih.length){ showImport(ih[0], e.lngLat, b); return; } }
  if(map.getLayer('net-links') && map.getLayoutProperty('net-links','visibility')!=='none'){ const lh=map.queryRenderedFeatures([[e.point.x-12,e.point.y-12],[e.point.x+12,e.point.y+12]],{layers:['net-links-pt','net-links']}); if(lh.length){ showLinkCard(lh[0].properties); return; } }
  if(map.getLayer('net-area') && map.getLayoutProperty('net-area','visibility')!=='none' && map.getZoom()<10.5){ const nh=map.queryRenderedFeatures(b,{layers:['net-area','net-label']}); if(nh.length){ showNetCard(+nh[0].properties.id); return; } }
  if(map.getLayer('ov') && map.getLayoutProperty('ov','visibility')!=='none'){ const oh=map.queryRenderedFeatures(b,{layers:['ov']}); if(oh.length){ const q=oh[0].properties; toast(`${q.n} – ${q.km} km route. Zooming in for details…`,2500); map.easeTo({center:e.lngLat,zoom:Math.max(DETZ().ovOff+0.6,map.getZoom()+2)}); return; } }
  let hits = map.queryRenderedFeatures(b,{layers:['routes']});
  if(!hits.length && map.getLayer('marks')){ const mh=map.queryRenderedFeatures(b,{layers:['marks']}); if(mh.length){ const m=MARKS.find(x=>x.id===mh[0].properties.id); if(m){ showCard({id:-1,properties:m.props,geometry:m.geom}, e.lngLat); return; } } }
  if(!hits.length && map.getLayer('routes-private') && map.getLayoutProperty('routes-private','visibility')!=='none') hits = map.queryRenderedFeatures(b,{layers:['routes-private']});
  if(!hits.length && map.getLayer('routes-fsclosed') && map.getLayoutProperty('routes-fsclosed','visibility')!=='none') hits = map.queryRenderedFeatures(b,{layers:['routes-fsclosed']});
  if(hits.length && hits[0].properties.g){ toast(`${hits[0].properties.n||'Road'} – zooming in for details…`,2000); map.easeTo({center:e.lngLat,zoom:DETZ().mjOnly+0.6}); return; }
  if(hits.length){ showCard(hits[0], e.lngLat); return; }
  if(!$('#card').classList.contains('hidden')){ closeCard(); return; }
  showAreaCard(e.lngLat);
});

function shortName(p){
  let n=(p.n||'').replace(/\s*\(.*?\)\s*/g,' ').replace(/^NO SxS - /,'').replace(/^County rd - /,'Co Rd ').trim();
  if(p.s==='CO') return n;
  if(n==='BLM'||!n) return '';
  let m=n.match(/^BLM ([A-Z]{1,4} \d+[A-Z]?) .*(Ohv Trail|Trail)/i); if(m) return m[1];
  n=n.replace(/^(FR \S+) \d{5,}$/,'$1').replace(/^BLM (\d+)-00\b/,'BLM $1');
  return n.length>28 ? n.slice(0,27)+'…' : n;
}
/* ---------- route card ---------- */
let selected = null;
function closeCard(){ $('#cKind').style.color=''; $('#card').classList.add('hidden'); map.setFilter('sel',['==',['id'],-1]); if(map.getLayer('imports-sel')) map.setFilter('imports-sel',['==',['get','id'],'']); selected=null; }
async function showCard(f, ll){ $('#cKind').style.color=''; if(map.getLayer('imports-sel')) map.setFilter('imports-sel',['==',['get','id'],'']);
  for(const k of ['open','closed','links']) if(typeof f.properties[k]==='string'){ try{ f.properties[k]=JSON.parse(f.properties[k]); }catch(e){} }
  const p = f.properties, st = status(p);
  selected = {f, ll};
  map.setFilter('sel',['==',['id'],f.id]);
  const [label,col] = KIND[p.c] || KIND.special;
  const k=$('#cKind'); k.textContent = p.s==='CO' ? label : `${label} · ${p.s==='FS'?'Forest Service':'BLM'}`; k.style.setProperty('--k',col);
  $('#cName').textContent = p.n;
  const t=$('#cToday');
  if(p.c==='seasonal'){
    const rng = p.open ? 'Open '+p.open.map(r=>fmt(r[0])+'–'+fmt(r[1])).join(', ') : p.closed ? 'Closed '+p.closed.map(r=>fmt(r[0])+'–'+fmt(r[1])).join(', ') : 'Gated seasonally – dates not recorded by BLM';
    t.textContent = (st==='open'?'Open today. ':'Closed today. ')+rng; t.className='today '+(p.open||p.closed ? st : 'unk');
    if(!p.open && !p.closed) t.textContent='Gated seasonally – dates not recorded by BLM. Obey gate and signs.';
  } else if(p.c==='fsclosed'){ t.textContent='Closed to all motor vehicles'; t.className='today closed';
  } else if(p.c==='private'){ t.textContent='No public access – landowner permission needed'; t.className='today closed'; }
  else if(p.c==='nosxs' && p.doc){ k.textContent='Closed to ATVs – Lake County Code 10.05.230'; t.textContent='Closed to ATVs (crossing allowed)'; t.className='today closed'; }
  else if(p.c==='nosxs'){ t.textContent='Not legal for SxS'; t.className='today closed'; }
  else if(p.c==='county' && ['Lakeview','Sumpter','Lakeside','John Day','Sweet Home'].includes(p.co)){ k.textContent = p.co==='Lakeside' ? 'Lakeside ATV business route' : (p.n||'').includes('access route') ? 'State highway – ATV Highway Access Route' : `Town of ${p.co} street – ATV-open by ordinance`; t.textContent='Open to ATVs – see town rules below'; t.className='today open'; }
  else if(p.c==='county'){ const cr=RULES.counties[p.co]||{}; t.textContent = cr.s==='all' ? 'Open to ATVs (all county roads)' : 'Open to ATVs – a few roads in this county are closed; obey signs'; t.className='today '+(cr.s==='all'?'open':'unk'); }
  else if(p.c==='nomvum'){ t.textContent='Open unless gated, signed or blocked – verify'; t.className='today unk'; }
  else { t.textContent = p.c==='ride' ? 'Open today' : ''; t.className='today open'; }
  $('#cDesc').textContent = p.c==='private' ? '' : p.d;
  const box=$('#cSheets'); box.innerHTML='';
  $('#cSrc').textContent='';
  $('#card').classList.remove('hidden');
  netLine(p, box);
  if(p.doc){ const a=el('a','btn',p.doc.startsWith('http')?'County code (official)':'Town ordinance (official PDF)'); a.href=p.doc; a.target='_blank'; box.appendChild(a); }
  if(p.s==='CO'){ await renderSpot(ll, box, {county:true}); return; }
  if(p.c==='private'){ privateNote(f, box); await renderSpot(ll, box, {land:true}); return; }
  if(p.c==='fsclosed'){ await renderSpot(ll, box, {}); return; }
  if(p.s!=='FS'){ await renderBlm(ll, box); await renderSpot(ll, box, {}); return; }
  $('#cSrc').textContent='Finding this spot on the official MVUM…';
  const found = await sheetsAt(ll.lng, ll.lat, 'fs');
  if(!found.length){ $('#cSrc').textContent = p.c==='nomvum' ? 'No Motor Vehicle Use Map is published for this part of the forest.' : 'No georeferenced MVUM sheet covers this spot yet – check the forest MVUM.'; await renderSpot(ll, box, {}); return; }
  for(const h of found.slice(0,2)){
    const b1=document.createElement('button'); b1.className='btn'; b1.textContent=`Open ${h.s.title}`;
    b1.onclick=()=>openViewer(h.s, ll.lng, ll.lat, true); box.appendChild(b1);
  }
  const off=document.createElement('a'); off.className='btn ghost'; off.href=found[0].s.pdf; off.target='_blank'; off.rel='noopener';
  off.textContent='Official PDF (unmodified)'; box.appendChild(off);
  $('#cSrc').textContent = found[0].d<20 ? `Printed on ${found[0].s.title}.` : `Nearest printed route on ${found[0].s.title} is ${Math.round(found[0].d)} pt away – this road may not be printed on the current MVUM.`;
  await renderSpot(ll, box, {});
}

/* ---------- MVUM georeference ---------- */
const poly = (s,lon,lat)=>{ const u=lon-s.o[0], v=lat-s.o[1], T=[1,u,v,u*u,u*v,v*v,u*u*u,u*u*v,u*v*v,v*v*v];
  let x=0,y=0; for(let i=0;i<10;i++){ x+=s.cx[i]*T[i]; y+=s.cy[i]*T[i]; } return [x,y]; };
function inQuad(q,x,y){ let c=false; for(let i=0,j=q.length-1;i<q.length;j=i++){ const [xi,yi]=q[i],[xj,yj]=q[j];
  if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) c=!c; } return c; }
const pieceCache = {};
async function pieces(s){ if(!pieceCache[s.id]) pieceCache[s.id]=fetch(`sheets/${s.id}.json`).then(r=>r.json()); return pieceCache[s.id]; }
function segDist(px,py,a,b){ const dx=b[0]-a[0], dy=b[1]-a[1], L=dx*dx+dy*dy; let t=L?((px-a[0])*dx+(py-a[1])*dy)/L:0; t=Math.max(0,Math.min(1,t));
  return Math.hypot(px-a[0]-t*dx, py-a[1]-t*dy); }
async function sheetsAt(lon,lat,kind){
  const out=[];
  for(const s of sheets){
    if((s.kind==='blm')!==(kind==='blm')) continue;
    if(!inQuad(s.quad,lon,lat)) continue;
    const [x,y]=poly(s,lon,lat); const f=s.frame;
    if(x<f[0]||x>f[2]||y<f[1]||y>f[3]) continue;
    if(s.kind==='blm'){ out.push({s,d:0}); continue; }
    const P=(await pieces(s)).pieces||{}; let d=1e9;
    for(const k in P) for(const ln of P[k]) for(let i=1;i<ln.length;i++){ const dd=segDist(x,y,ln[i-1],ln[i]); if(dd<d) d=dd; }
    out.push({s,d});
  }
  return out.sort((a,b)=>a.d-b.d);
}

/* ---------- MVUM viewer (official PDF rendered by pdf.js + removable color layer) ---------- */
// pdf.js loads only when an official map is first opened (it isn't needed to start the app)
let pdfjsP=null;
function getPdfjs(){ return pdfjsP||(pdfjsP=new Promise((ok,bad)=>{ const sc=document.createElement('script'); sc.src='lib/pdf.min.js';
  sc.onload=()=>{ const p=window['pdfjs-dist/build/pdf']; p.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js'; ok(p); }; sc.onerror=()=>{ pdfjsP=null; bad(new Error('pdf.js')); }; document.head.appendChild(sc); })); }
const V = {sheet:null, page:null, z:1, cx:0, cy:0, R:null, task:null, color:true, pin:null, docs:{}};
const stage=$('#vStage'), cv=$('#vCanvas'), svg=$('#vSvg');
async function openViewer(s, lon, lat, color){
  V.sheet=s; V.color=color; setSeg();
  $('#viewer').classList.remove('hidden');
  $('#vTitle').textContent=s.title; $('#vSub').textContent='Loading…';
  const isB=s.kind==='blm';
  $('#vBusy').classList.remove('hidden'); $('#vBusy').textContent=`Loading official ${isB?'BLM map':'MVUM'} (${s.mb} MB)…`;
  $('.seg').classList.toggle('hidden', isB);
  const [x,y]=poly(s,lon,lat); V.pin=[x,y]; V.cx=x; V.cy=y;
  V.z = Math.max(0.6, Math.min(2.2, stage.clientWidth/650));
  cv.width=1; svg.innerHTML='';
  try{
    if(!V.docs[s.id]) V.docs[s.id]=getPdfjs().then(pdfjs=>pdfjs.getDocument({url:s.pdf, disableRange:true, disableStream:true}).promise);
    const doc=await V.docs[s.id]; V.page=await doc.getPage(1);
    let made=''; try{ const m=await doc.getMetadata(); const d=(m.info&&m.info.CreationDate)||''; made=d.slice(2,6)+'-'+d.slice(6,8)+'-'+d.slice(8,10); }catch(e){}
    $('#vSub').textContent = `${isB?'Official '+s.forest+' map':'Official USDA Forest Service MVUM'}${made?' · file dated '+made:''}`;
    const P=await pieces(s); drawPieces(P);
    footer(s);
    update(); render();
  }catch(e){ $('#vBusy').textContent='Could not load this map. Save official maps for offline use from the ☰ menu.'; }
}
function footer(s){
  const f=$('#vFoot'); f.innerHTML='';
  const a=document.createElement('a'); a.href=s.pdf; a.target='_blank'; a.rel='noopener'; a.textContent='Open full official PDF';
  const b=document.createElement('a'); b.href=s.src; b.target='_blank'; b.rel='noopener'; b.textContent='Source: '+new URL(s.src).hostname.replace(/^www\./,'');
  const c=document.createElement('span'); c.innerHTML='File SHA‑256: <code></code>'; c.querySelector('code').textContent=s.sha256;
  const d=document.createElement('span'); d.textContent= s.kind==='blm' ? 'Unmodified official file. Yellow pin = spot you tapped, blue dot = you.' : 'Color layer is drawn on top; “Official only” shows the unmodified file.';
  f.append(a,b,c,d);
}
const NS='http://www.w3.org/2000/svg';
const PCOL={yr:'#0a63ff',sea:'#ff8a00',hl:'#e0201b',t4:'#9b1dff',spec:'#ff00c8'};
let gPieces, gMarks;
function drawPieces(P){
  svg.innerHTML=''; gPieces=document.createElementNS(NS,'g'); gMarks=document.createElementNS(NS,'g');
  for(const k of ['hl','yr','sea','t4','spec']){
    if(!P.pieces||!P.pieces[k]) continue;
    const p=document.createElementNS(NS,'path');
    p.setAttribute('d', P.pieces[k].map(l=>'M'+l.map(q=>q.join(' ')).join('L')).join(''));
    p.setAttribute('fill','none'); p.setAttribute('stroke',PCOL[k]); p.setAttribute('stroke-width', k==='hl'?4.5:5.5);
    p.setAttribute('stroke-opacity','0.5'); p.setAttribute('stroke-linecap','round'); p.setAttribute('stroke-linejoin','round');
    gPieces.appendChild(p);
  }
  svg.append(gPieces,gMarks); gPieces.style.display=V.color?'':'none';
}
function mark(x,y,fill,r){ const c=document.createElementNS(NS,'circle'); c.setAttribute('cx',x); c.setAttribute('cy',y); c.setAttribute('r',r);
  c.setAttribute('fill',fill); c.setAttribute('stroke','#fff'); c.setAttribute('stroke-width',3); return c; }
function update(){
  const W=stage.clientWidth, H=stage.clientHeight, ox=W/2-V.cx*V.z, oy=H/2-V.cy*V.z;
  if(gPieces) gPieces.setAttribute('transform',`translate(${ox} ${oy}) scale(${V.z})`);
  if(gMarks){ gMarks.innerHTML='';
    if(V.pin){ const c=mark(V.pin[0]*V.z+ox, V.pin[1]*V.z+oy,'#ffe600',9); c.setAttribute('stroke','#111'); gMarks.appendChild(c); }
    if(gps && V.sheet){ const [x,y]=poly(V.sheet,gps[0],gps[1]); const f=V.sheet.frame;
      if(x>=f[0]&&x<=f[2]&&y>=f[1]&&y<=f[3]) gMarks.appendChild(mark(x*V.z+ox,y*V.z+oy,'#0a63ff',8)); }
  }
  if(V.R){ const s=V.z/V.R.z, tx=ox-s*V.R.ox, ty=oy-s*V.R.oy; cv.style.transform=`translate(${tx}px,${ty}px) scale(${s})`; }
}
let rtimer;
function scheduleRender(){ clearTimeout(rtimer); rtimer=setTimeout(render,180); }
async function render(){
  if(!V.page) return;
  const W=stage.clientWidth, H=stage.clientHeight, dpr=Math.min(window.devicePixelRatio||1,2);
  const z=V.z, ox=W/2-V.cx*z, oy=H/2-V.cy*z;
  if(V.task){ try{ V.task.cancel(); }catch(e){} }
  const tmp=document.createElement('canvas'); tmp.width=Math.round(W*dpr); tmp.height=Math.round(H*dpr);
  const ctx=tmp.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,tmp.width,tmp.height);
  const vp=V.page.getViewport({scale:z*dpr});
  $('#vBusy').classList.remove('hidden'); $('#vBusy').textContent='Rendering…';
  V.task=V.page.render({canvasContext:ctx, viewport:vp, transform:[1,0,0,1,ox*dpr,oy*dpr]});
  try{ await V.task.promise; }catch(e){ return; }
  cv.width=tmp.width; cv.height=tmp.height; cv.style.width=W+'px'; cv.style.height=H+'px';
  cv.getContext('2d').drawImage(tmp,0,0);
  V.R={z,ox,oy}; cv.style.transform='none'; update();
  $('#vBusy').classList.add('hidden');
}
/* pan / pinch / wheel */
const ptrs=new Map(); let g0=null;
function gest(){ const a=[...ptrs.values()]; if(a.length===1) return {x:a[0].x,y:a[0].y,d:0};
  return {x:(a[0].x+a[1].x)/2, y:(a[0].y+a[1].y)/2, d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}; }
function zoomAbout(sx,sy,nz){ nz=Math.max(0.12,Math.min(8,nz)); const W=stage.clientWidth,H=stage.clientHeight;
  const px=V.cx+(sx-W/2)/V.z, py=V.cy+(sy-H/2)/V.z; V.z=nz; V.cx=px-(sx-W/2)/V.z; V.cy=py-(sy-H/2)/V.z; }
stage.addEventListener('pointerdown',e=>{ stage.setPointerCapture(e.pointerId); const r=stage.getBoundingClientRect();
  ptrs.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top}); g0=gest(); });
stage.addEventListener('pointermove',e=>{ if(!ptrs.has(e.pointerId)) return; const r=stage.getBoundingClientRect();
  ptrs.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top}); const g=gest();
  if(g0 && ptrs.size===2 && g0.d>0){ zoomAbout(g0.x,g0.y,V.z*g.d/g0.d); }
  if(g0){ V.cx-=(g.x-g0.x)/V.z; V.cy-=(g.y-g0.y)/V.z; }
  g0=g; update(); scheduleRender(); });
const up=e=>{ ptrs.delete(e.pointerId); g0=ptrs.size?gest():null; };
stage.addEventListener('pointerup',up); stage.addEventListener('pointercancel',up);
stage.addEventListener('wheel',e=>{ e.preventDefault(); const r=stage.getBoundingClientRect();
  zoomAbout(e.clientX-r.left,e.clientY-r.top,V.z*Math.exp(-e.deltaY/400)); update(); scheduleRender(); },{passive:false});
stage.addEventListener('dblclick',e=>{ const r=stage.getBoundingClientRect(); zoomAbout(e.clientX-r.left,e.clientY-r.top,V.z*2); update(); scheduleRender(); });
function setSeg(){ $('#vColor').classList.toggle('on',V.color); $('#vOfficial').classList.toggle('on',!V.color); if(gPieces) gPieces.style.display=V.color?'':'none'; }
$('#vColor').onclick=()=>{ V.color=true; setSeg(); };
$('#vOfficial').onclick=()=>{ V.color=false; setSeg(); };
$('#vClose').onclick=()=>{ $('#viewer').classList.add('hidden'); if(V.task) try{V.task.cancel();}catch(e){} };
window.addEventListener('resize',()=>{ if(!$('#viewer').classList.contains('hidden')){ update(); scheduleRender(); } });

/* ---------- GPS + track ---------- */
let gps=null, watch=null, follow=false, meMarker=null, recording=false;
let track=store.get('track',[]);
function trackGeo(){ return {type:'FeatureCollection',features:track.length>1?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:track.map(p=>[p[0],p[1]])}}]:[]}; }
function startGps(){
  if(watch!==null) return;
  if(!navigator.geolocation){ toast('Location not available in this browser'); return; }
  watch=navigator.geolocation.watchPosition(pos=>{
    gps=[pos.coords.longitude,pos.coords.latitude];
    if(!meMarker){ const el=document.createElement('div'); el.className='me'; meMarker=new maplibregl.Marker({element:el}).setLngLat(gps).addTo(map); }
    meMarker.setLngLat(gps);
    if(follow){ map.easeTo({center:gps, zoom:Math.max(map.getZoom(),13)}); follow=false; }
    if(recording){ const last=track[track.length-1];
      if(!last || Math.hypot((gps[0]-last[0])*80000,(gps[1]-last[1])*111000)>8){ track.push([+gps[0].toFixed(6),+gps[1].toFixed(6),Date.now()]); store.set('track',track);
        const s=map.getSource('track'); if(s) s.setData(trackGeo()); } }
    if(!$('#viewer').classList.contains('hidden')) update();
  }, err=>toast('Location: '+err.message,4000), {enableHighAccuracy:true, maximumAge:5000, timeout:20000});
}
$('#btnLocate').onclick=()=>{ follow=true; $('#btnLocate').classList.add('on'); startGps(); if(gps) map.easeTo({center:gps,zoom:Math.max(map.getZoom(),13)}); };
$('#btnTrack').onclick=()=>{ recording=!recording; $('#btnTrack').classList.toggle('on',recording); startGps();
  toast(recording?'Recording track – keep the screen on':'Track paused'); };

/* ---------- top bar ---------- */
$('#btnToday').onclick=e=>{ todayOn=!todayOn; e.currentTarget.classList.toggle('on',todayOn); e.currentTarget.setAttribute('aria-pressed',todayOn);
  applyColors(); };
function setBase(b){ base=b; for(const k of BASES) map.setLayoutProperty(k,'visibility',k===b?'visible':'none');
  $('#btnBase').textContent=isImg(b)?'Imagery':'Topo'; try{ localStorage.setItem('base',JSON.stringify(b)); }catch(e){} setNames(namesOn);
  for(const x of document.querySelectorAll('#basepick [data-b]')) x.classList.toggle('on',x.dataset.b===b); }
$('#btnBase').onclick=()=>togglePanel('basepick');
for(const x of document.querySelectorAll('#basepick [data-b]')) x.onclick=()=>{ setBase(x.dataset.b); $('#basepick').classList.add('hidden'); };
onReady(()=>setBase(base));
function setNames(on){ namesOn=on; try{ localStorage.setItem('names',JSON.stringify(on)); }catch(e){} setTimeout(()=>{ lastThr=-1; applySpur(); },0);
  // USGS Topo already prints names; only add the reference overlay on imagery
  vis(['ref-roads','ref-places'], on && isImg(base)); vis(['route-labels'], on); }
$('#lNames').checked=namesOn; $('#lNames').onchange=e=>setNames(e.target.checked);
onReady(()=>setNames(namesOn));
/* panels (Layers, ☰ menu): same behaviour – toggle with their button, × closes, tap outside closes */
const PANELS={layers:'#btnBlm',menu:'#btnMenu',search:'#btnSearch',basepick:'#btnBase'};
let swallowTap=0;
function openPanel(id){ for(const k in PANELS) if(k!==id) $('#'+k).classList.add('hidden'); $('#'+id).classList.remove('hidden'); if(id==='menu'){ refreshStore(); trackInfo(); } if(id==='search'){ loadSearch(); setTimeout(()=>$('#sq').focus(),50); runSearch(); } }
function togglePanel(id){ if($('#'+id).classList.contains('hidden')) openPanel(id); else $('#'+id).classList.add('hidden'); }
$('#btnBlm').onclick=()=>togglePanel('layers');
document.addEventListener('pointerdown',e=>{
  for(const [id,btn] of Object.entries(PANELS)){ const p=$('#'+id);
    if(p.classList.contains('hidden') || p.contains(e.target) || $(btn).contains(e.target)) continue;
    p.classList.add('hidden'); if(e.target.closest && e.target.closest('#map')) swallowTap=Date.now(); }
},true);
function vis(ids,on){ ids.forEach(l=>map.getLayer(l)&&map.setLayoutProperty(l,'visibility',on?'visible':'none')); }
function syncChip(){ const any=['lBlm','lOwn','lTma','lPoi','lCamp','lWild','lNet'].some(i=>$('#'+i).checked); $('#btnBlm').classList.toggle('on',any); }
const LAY=store.get('layers',{});
$('#lBlm').onchange=e=>{ vis(['areas','areas-edge'],e.target.checked); LAY.blm=e.target.checked; store.set('layers',LAY); syncChip(); };
$('#lTma').onchange=e=>{ vis(['tma','tma-edge'],e.target.checked); LAY.tma=e.target.checked; store.set('layers',LAY); syncChip(); };
$('#lOwn').onchange=async e=>{ const on=e.target.checked; LAY.own=on; store.set('layers',LAY); syncChip();
  if(on){ toast('Loading land ownership…',0); const d=await loadOwn(); map.getSource('own').setData(d); toast('Land ownership shown'); } vis(['own','own-edge'],on); };
if(LAY.stage===undefined) LAY.stage=true;
$('#lStage').onchange=e=>{ LAY.stage=e.target.checked; store.set('layers',LAY); poiFilter(); };
$('#lPoi').onchange=e=>{ LAY.poi=e.target.checked; store.set('layers',LAY); poiFilter(); syncChip(); };
$('#lCamp').onchange=e=>{ LAY.camp=e.target.checked; store.set('layers',LAY); poiFilter(); syncChip(); };
$('#lFsc').checked=LAYF; $('#lFsc').onchange=e=>{ LAYF=LAY.fsc=e.target.checked; store.set('layers',LAY); lastThr=-1; applySpur(); };
$('#lPriv').checked=LAYP; $('#lPriv').onchange=e=>{ LAYP=LAY.priv=e.target.checked; store.set('layers',LAY); lastThr=-1; applySpur(); };
$('#lNet').checked=LAY.net!==false;   // on unless turned off
syncChip(); $('#lNet').onchange=e=>{ LAY.net=e.target.checked; store.set('layers',LAY); setNetAreas(); setLinks(); syncChip(); };
if(LAY.wild===undefined) LAY.wild=true; $('#lWild').checked=LAY.wild; $('#lWild').onchange=e=>{ LAY.wild=e.target.checked; store.set('layers',LAY); setWild(); syncChip(); };
$('#lStage').checked=LAY.stage; $('#lPoi').checked=!!LAY.poi; $('#lCamp').checked=!!LAY.camp;
onReady(()=>setTimeout(()=>{ for(const [k,id] of [['blm','lBlm'],['tma','lTma'],['own','lOwn']]) if(LAY[k]){ $('#'+id).checked=true; $('#'+id).dispatchEvent(new Event('change')); } },1500));
$('#btnMenu').onclick=()=>{ togglePanel('menu'); revCount();
  try{ const b=JSON.parse(localStorage.getItem('boot')||'null'); if(b) $('#bootInfo').textContent=`Last open: routes on screen after ${b.t} s (map ready ${b.st||'?'} s)${b.sw?'':' – offline cache not active'}`; }catch(e){} };
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{ const id=b.dataset.close; if(id==='card') closeCard(); else $('#'+id).classList.add('hidden'); });


/* ---------- BLM designation lookup + official documents ---------- */
let unitsP=null;
function loadUnits(){
  if(!unitsP) unitsP=fetch('data/blm_units.geojson').then(r=>r.json()).then(d=>{
    for(const f of d.features){ let a=180,b=90,c=-180,e=-90; for(const [x,y] of f.geometry.coordinates[0]){ if(x<a)a=x; if(y<b)b=y; if(x>c)c=x; if(y>e)e=y; } f.bb=[a,b,c,e]; }
    return d; });
  return unitsP;
}
function inRing(r,x,y){ let c=false; for(let i=0,j=r.length-1;i<r.length;j=i++){ const [xi,yi]=r[i],[xj,yj]=r[j];
  if(((yi>y)!==(yj>y)) && (x<(xj-xi)*(y-yi)/(yj-yi)+xi)) c=!c; } return c; }
async function unitsAt(lon,lat){
  const d=await loadUnits(), out=[];
  for(const f of d.features){ const b=f.bb; if(lon<b[0]||lon>b[2]||lat<b[1]||lat>b[3]) continue;
    const R=f.geometry.coordinates; if(inRing(R[0],lon,lat) && !R.slice(1).some(h=>inRing(h,lon,lat))) out.push({p:f.properties, plan:d.plans[f.properties.p]}); }
  return out;
}
const el=(t,c,txt)=>{ const e=document.createElement(t); if(c) e.className=c; if(txt!=null) e.textContent=txt; return e; };
function linkList(items){ const u=el('ul','links'); for(const l of items){ const li=el('li'); const a=el('a',null,l.t); a.href=l.u; a.target='_blank'; a.rel='noopener'; li.appendChild(a); u.appendChild(li); } return u; }
function planBlock(pl){ const d=el('div','plan'); d.appendChild(el('b',null,pl.t)); if(pl.note) d.appendChild(el('div','small',pl.note)); if(pl.links.length) d.appendChild(linkList(pl.links)); return d; }
async function renderBlm(ll, box){
  const src=$('#cSrc'); src.textContent='Looking up the BLM designation here…';
  let hits=[]; try{ hits=await unitsAt(ll.lng, ll.lat); }catch(e){ src.textContent='BLM designation data not available offline yet. Save official maps from the ☰ menu.'; return; }
  src.textContent='';
  const wrap=el('div','blm');
  if(!hits.length){
    wrap.appendChild(el('p',null,'No BLM OHV designation is recorded at this exact spot. It may be private, state, county or Forest Service land. Follow posted signs.'));
  }
  const seen=new Set();
  for(const h of hits){
    const p=h.p, key=p.k+'|'+h.plan+'|'+p.o; if(seen.has(key)) continue; seen.add(key);
    const tag=el('div','dsg',p.k); tag.dataset.k=p.k; wrap.appendChild(tag);
    wrap.appendChild(el('p',null,BLM.dsg[p.k]||''));
    const of=BLM.offices[p.o];
    const bits=[of?`${of.n}, ${of.d}`:p.o]; if(p.r) bits.push(BLM.reasons[p.r]||p.r); if(p.x&&p.x.trim()) bits.push(p.x.trim());
    wrap.appendChild(el('div','small',bits.join(' · ')));
    if(p.rc==='Season') wrap.appendChild(el('p','warn','Seasonal restrictions apply in this area. The dates are in the plan or area map below; BLM’s data does not list them.'));
    if(p.rc==='Other'||p.rc==='Permit') wrap.appendChild(el('p','warn','Additional restrictions apply here. Check the plan and signs.'));
    const pl=BLM.plans[h.plan]; const docs=el('div','docs'); docs.appendChild(el('div','lbl','Set by'));
    if(pl) docs.appendChild(planBlock(pl));
    const base=(BLM.base[p.o]||[]).filter(b=>!pl||b.t!==pl.t);
    if(base.length){ docs.appendChild(el('div','lbl','Base plan for this field office')); base.forEach(b=>docs.appendChild(planBlock(b))); }
    if(of){ docs.appendChild(el('div','lbl','Closures & alerts')); docs.appendChild(linkList([{t:`${of.d} – current alerts and closure orders`,u:of.u}, BLM.general[0]])); }
    wrap.appendChild(docs);
  }
  const maps=(await sheetsAt(ll.lng, ll.lat, 'blm')).filter(m=>m.s.id.startsWith('blm-'));
  if(maps.length){
    const m=el('div','docs'); m.appendChild(el('div','lbl','Official BLM area map'));
    for(const {s} of maps){
      const b=el('button','btn',`Open ${s.title} map`); b.onclick=()=>openViewer(s, ll.lng, ll.lat, false); m.appendChild(b);
      for(const n of (BLM.mapnotes[s.id]||[])) m.appendChild(el('p','note',n));
    }
    m.appendChild(el('p','small','Where this area map is more specific than the designation data below, follow the map and posted signs.'));
    wrap.insertBefore(m, wrap.firstChild);
  }
  wrap.appendChild(el('div','small','BLM legal status comes from the plan decisions linked here, plus any closure orders and posted signs. Plan links need a connection; the area maps and designations work offline once saved.'));
  box.appendChild(wrap);
}
async function showAreaCard(ll){
  closeCard();
  $('#cKind').textContent='Spot check'; $('#cKind').style.setProperty('--k','#6b4f1d');
  $('#cName').textContent=`${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`;
  $('#cToday').textContent=''; $('#cToday').className='today'; $('#cDesc').textContent='Who manages this spot and what rules apply here. Tap a route instead to check that route.';
  $('#cSrc').textContent='';
  const box=$('#cSheets'); box.innerHTML=''; $('#card').classList.remove('hidden');
  const hits=await unitsAt(ll.lng, ll.lat).catch(()=>[]);
  if(hits.length) await renderBlm(ll, box);
  await renderSpot(ll, box, {county:true, land:true});
}

/* ---------- landowner lookup from county assessor records (needs internet) ---------- */
let OWNERS=null;
async function ownersCfg(){ if(!OWNERS) OWNERS=await fetch('data/owners.json').then(r=>r.json()); return OWNERS; }
async function agsQuery(url, params, ms=9000){
  const ctl=new AbortController(); const t=setTimeout(()=>ctl.abort(),ms);
  try{ const body=new URLSearchParams(Object.assign({f:'json',returnGeometry:'false',outFields:'*'},params));
    const r=await fetch(url+'/query',{method:'POST',body,signal:ctl.signal}); const j=await r.json(); if(j.error) throw new Error(j.error.message); return j.features||[]; }
  finally{ clearTimeout(t); }
}
const pick=(a,fs)=>fs.map(f=>a[f]).filter(v=>v!=null && String(v).trim() && String(v).trim()!=='0').map(v=>String(v).replace(/\s+/g,' ').trim());
window.lookupOwner=lookupOwner;
async function lookupOwner(county, lon, lat){
  const C=await ownersCfg(), src=C.src[county], pt={geometry:`${lon},${lat}`,geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects'};
  const out={county, assessor:C.assessor[county]};
  if(src){
    const f=(await agsQuery(src.url,pt))[0];
    if(f){ let a=f.attributes; out.lot=pick(a,src.lot).join(' ');
      if(src.join){ const v=a[src.join.from]; const g=v?(await agsQuery(src.join.url,{where:`${src.join.key}='${String(v).replace(/'/g,"''")}'`}))[0]:null; a=g?g.attributes:{}; }
      out.name=[...new Set(pick(a,src.name))]; out.addr=pick(a,src.addr).join(', '); out.by=src.by; return out; }
  }
  if(C.owrd.counties.includes(county)){
    const f=(await agsQuery(C.owrd.url,pt))[0];
    if(f){ const a=f.attributes; out.lot=pick(a,C.owrd.lot).join(' '); out.addr=pick(a,C.owrd.addr).join(', ').replace(/^,\s*|,\s*$/g,''); out.acres=a[C.owrd.acres]; out.by=C.owrd.by; out.noName=true; return out; }
  }
  out.none=true; return out;
}
function ownerBlock(county, lon, lat){
  const d=el('div','docs'); d.appendChild(el('div','lbl','Landowner (county tax records)'));
  const b=el('button','btn ghost','Look up landowner'); const res=el('div');
  b.onclick=async()=>{ b.disabled=true; b.textContent='Looking up…'; res.innerHTML='';
    if(!navigator.onLine){ res.appendChild(el('p','warn','Needs an internet connection.')); b.disabled=false; b.textContent='Look up landowner'; return; }
    try{ const o=await lookupOwner(county,lon,lat); b.remove();
      if(o.name&&o.name.length){ res.appendChild(el('b',null,o.name.join(' / '))); }
      else if(o.noName) res.appendChild(el('p','small',`${county} County doesn't publish owner names online; the mailing address and taxlot are below, and the assessor can tell you the owner.`));
      if(o.addr) res.appendChild(el('p',null,'Mailing address: '+o.addr));
      if(o.lot) res.appendChild(el('p','small',`Taxlot ${o.lot}${o.acres?` · ${Math.round(o.acres)} acres`:''}`));
      if(o.none) res.appendChild(el('p','small',`${county} County doesn't publish parcel owners in a form the app can read. The assessor's office can look it up by location.`));
      if(o.by) res.appendChild(el('div','small','Source: '+o.by+'. Public assessment record; may lag recent sales.'));
      const L=[{t:`${county} County Assessor`,u:o.assessor},{t:'ORMAP – statewide taxlot maps',u:'https://ormap.net/'}];
      res.appendChild(linkList(L));
      res.appendChild(el('p','small','Tax records list a mailing address, not a phone number. A letter, or a call to the assessor or a local OHV club, is the usual way to ask for permission.'));
    }catch(e){ b.disabled=false; b.textContent='Try again'; res.appendChild(el('p','warn',`Couldn't reach the ${county} County records right now.`)); res.appendChild(linkList([{t:`${county} County Assessor`,u:(OWNERS&&OWNERS.assessor[county])||'https://www.oregon.gov/dor/programs/property/pages/county-contact.aspx'}])); }
  };
  d.append(b,res); return d;
}

/* ---------- spot rules: closures, land, county, fire ---------- */
const IDX=[];
function bbOf(f){ let a=180,b=90,c=-180,e=-90; for(const [x,y] of f.geometry.coordinates[0]){ if(x<a)a=x; if(y<b)b=y; if(x>c)c=x; if(y>e)e=y; } return [a,b,c,e]; }
function indexPolys(fc){ for(const f of fc.features) f.bb=bbOf(f); }
function polysAt(fc,lon,lat){ const out=[]; for(const f of fc.features){ const b=f.bb; if(lon<b[0]||lon>b[2]||lat<b[1]||lat>b[3]) continue;
  const R=f.geometry.coordinates; if(inRing(R[0],lon,lat) && !R.slice(1).some(h=>inRing(h,lon,lat))) out.push(f.properties); } return out; }
function tmaRule(p){ return RULES.tma[p.a] || RULES.tma[p.n] || null; }
function tmaToday(p){ const r=tmaRule(p); if(!r) return 'unknown'; if(r.p) return 'active'; if(r.r && r.r.some(x=>inRange(TODAY,x))) return 'active'; if(r.h) return 'season'; return 'inactive'; }
let ownP=null;
let wildP=null;
function loadWild(){ if(!wildP) wildP=fetch('data/wilderness.geojson').then(r=>r.json()).then(d=>{ indexPolys(d); return d; }); return wildP; }
function setWild(){ const v=$('#lWild').checked?'visible':'none'; for(const l of ['wild','wild-edge','wsa-edge','wild-name']) if(map.getLayer(l)) map.setLayoutProperty(l,'visibility',v); }
function loadOwn(){ if(!ownP) ownP=fetch('data/ownership.geojson').then(r=>r.json()).then(d=>{ indexPolys(d); return d; }); return ownP; }
async function renderSpot(ll, box, o){
  const lon=ll.lng, lat=ll.lat, here=polysAt(AREAS,lon,lat), wrap=el('div','spot');
  const tmas=here.filter(p=>p.t==='tma'), county=here.find(p=>p.t==='county'), forest=here.find(p=>p.t==='forest'), odf=here.find(p=>p.t==='odf');
  const extra=(await sheetsAt(lon,lat,'blm')).filter(m=>!m.s.id.startsWith('blm-'));
  try{ const w=polysAt(await loadWild(),lon,lat);
    for(const p of w){ const d=el('div','docs'); d.appendChild(el('div','lbl',p.t==='W'?'Wilderness':'Wilderness Study Area'));
      const tag=el('div','dsg',p.n+' · '+p.ag); tag.dataset.k=p.t==='W'?'Closed':'Limited to Designated'; d.appendChild(tag);
      d.appendChild(el('p',p.t==='W'?'warn':null, p.t==='W'
        ? 'Designated wilderness: closed to all motor vehicles and mechanized transport (including bikes and carts) under the Wilderness Act. Roads and trails inside are for foot and horse travel only.'
        : 'BLM manages this area to keep it eligible for wilderness. Motor vehicles only on routes BLM has designated or left open – no cross-country travel and no new routes. Check the BLM OHV designation and posted signs.'));
      d.appendChild(linkList([{t:'Wilderness.net – about this area',u:'https://wilderness.net/visit-wilderness/?search='+encodeURIComponent(p.n)}]));
      wrap.appendChild(d); }
  }catch(e){}
  // closures / TMAs
  if(tmas.length){
    const d=el('div','docs'); d.appendChild(el('div','lbl','Hunting & wildlife road closures (ODFW)'));
    for(const p of tmas){ const r=tmaRule(p)||{}, st=tmaToday(p);
      const tag=el('div','dsg',(p.a?p.a+' ':'')+p.n); tag.dataset.k= st==='active'?'Closed':st==='season'?'Limited to Designated':'Unknown'; d.appendChild(tag);
      d.appendChild(el('p', st==='active'?'warn':null, (st==='active'?'IN EFFECT TODAY. ':st==='season'?'Active during hunting seasons: ':st==='inactive'?'Not in effect today. ':'')+(r.t||r.h||(r.p?'Permanent closure: only roads marked open are open.':'See ODFW regulations for dates.'))));
      if(p.x===0) d.appendChild(el('p','warn','No public access / no hunting zone.'));
    }
    d.appendChild(linkList([{t:'ODFW travel management area regulations',u:RULES.tmaRegs},{t:'ODFW TMA maps',u:RULES.tmaMaps}]));
    wrap.appendChild(d);
  }
  if(extra.length){
    const m=el('div','docs'); m.appendChild(el('div','lbl','Other official maps for this spot'));
    for(const {s} of extra){ const b=el('button','btn ghost',`Open ${s.title} map`); b.onclick=()=>openViewer(s,lon,lat,false); m.appendChild(b); }
    wrap.appendChild(m);
  }
  // land ownership
  if(o.land || $('#lOwn').checked){
    try{ const own=polysAt(await loadOwn(),lon,lat)[0];
      if(own){ const d=el('div','docs'); d.appendChild(el('div','lbl','Land ownership'));
        d.appendChild(el('b',null,RULES.land[own.k]+(own.m?` (${own.m})`:''))); d.appendChild(el('p',null,RULES.landnote[own.k])); wrap.appendChild(d); }
    }catch(e){}
  }
  // landowner lookup (online, on request)
  if(county) wrap.appendChild(ownerBlock(county.n, lon, lat));
  // county
  const towns=county?Object.entries(RULES.cityRules||{}).filter(([k,v])=>v.co===county.n):[];
  if(county && (o.county || RULES.counties[county.n] || towns.length)){
    const c=RULES.counties[county.n], d=el('div','docs'); d.appendChild(el('div','lbl',`${county.n} County roads`));
    d.appendChild(el('p',null,c?c.t:RULES.default)); if(c&&c.warn) d.appendChild(el('p','warn',c.warn));
    if(c && c.s!=='none') d.appendChild(el('p','small',RULES.req));
    d.appendChild(linkList((c?c.links:[]).concat([{t:'OPRD: ATV use on county and city roads',u:RULES.oprd}])));
    for(const [k,v] of towns){ d.appendChild(el('b',null,`Town of ${k}`)); d.appendChild(el('p',null,v.t)); if(v.links.length) d.appendChild(linkList(v.links)); }
    if(o.county) d.appendChild(el('div','small',RULES.cities));
    wrap.appendChild(d);
  }
  // fire & closures
  const f=el('div','docs'); f.appendChild(el('div','lbl','Fire restrictions & closure orders'));
  const L=[];
  if(forest && RULES.forests[forest.n]){ const sl=RULES.forests[forest.n]; L.push({t:`${forest.n.replace(' National Forests',' NF').replace(' National Forest',' NF')}: fire restrictions`,u:`https://www.fs.usda.gov/r06/${sl}/fire`},{t:`${forest.n.replace(' National Forests',' NF').replace(' National Forest',' NF')}: alerts & closure orders`,u:`https://www.fs.usda.gov/r06/${sl}/alerts`}); }
  if(odf && RULES.odf[odf.n]) L.push({t:`ODF ${odf.n} district: regulated closure proclamation (PDF)`,u:`https://www.oregon.gov/odf/fire/Documents/RU${RULES.odf[odf.n]}.pdf`},{t:'ODF fire restrictions map (tap your spot)',u:RULES.fire.pfr});
  if(['Deschutes National Forest','Ochoco National Forest'].includes(forest&&forest.n) || (county && ['Deschutes','Crook','Jefferson'].includes(county.n))) L.push({t:'Central Oregon Fire Info (current stage)',u:RULES.fire.co});
  L.push({t:'BLM Oregon/Washington fire restrictions',u:RULES.fire.blm});
  f.appendChild(el('p',(new Date().getMonth()>=4&&new Date().getMonth()<=9)?'warn':'small',RULES.fire.note));
  f.appendChild(linkList(L)); wrap.appendChild(f);
  box.appendChild(wrap);
}

/* ---------- offline ---------- */
async function refreshStore(){
  const o=$('#oStore');
  if(!('caches' in window)){ o.textContent='Offline storage is not available here. Add this page to your Home Screen and open it from there.'; return; }
  try{ const est=await navigator.storage.estimate(); const p=navigator.storage.persisted?await navigator.storage.persisted():false;
    o.textContent=`Stored offline: ${(est.usage/1e6).toFixed(0)} MB of ${(est.quota/1e6).toFixed(0)} MB allowed. ${p?'Protected from automatic cleanup.':'Not yet protected from cleanup.'}`;
  }catch(e){ o.textContent='Storage size unknown.'; }
}
async function cacheUrls(name, urls, label, msgEl){
  const c=await caches.open(name); let done=0, failed=0; const m=msgEl||$('#oMsg');
  try{ if(navigator.storage.persist) await navigator.storage.persist(); }catch(e){}
  const q=[...urls]; const work=async()=>{ while(q.length){ const u=q.shift();
      try{ if(!(await c.match(u))){ const r=await fetch(u,{mode:'cors'}); if(r.ok) await c.put(u,r); else failed++; } }catch(e){ failed++; }
      done++; m.textContent=`${label}: ${done} / ${urls.length}${failed?` (${failed} failed)`:''}`; } };
  await Promise.all([work(),work(),work(),work()]);
  m.textContent=`${label}: saved ${done-failed} of ${urls.length}.`; refreshStore();
}
function offlineSet(all){
  const b=map.getBounds(), W=b.getWest(), E=b.getEast(), S=b.getSouth(), N=b.getNorth();
  const hit=bb=>bb[0]<=E && bb[2]>=W && bb[1]<=N && bb[3]>=S;
  const sh=all?sheets:sheets.filter(s=>{ const xs=s.quad.map(q=>q[0]), ys=s.quad.map(q=>q[1]); return hit([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]); });
  const tl=RIDX?(all?RIDX.tiles:RIDX.tiles.filter(t=>hit(t.b))):[];
  const nws=[...new Set(routes?routes.features.filter(f=>f.properties.nw&&f.geometry.coordinates.some(c=>c[0]>=W&&c[0]<=E&&c[1]>=S&&c[1]<=N)).map(f=>+f.properties.nw):[])];
  const urls=sh.map(s=>s.pdf).concat(sh.map(s=>`sheets/${s.id}.json`), ['data/blm_units.geojson','data/ownership.geojson','data/wilderness.geojson','data/graph/index.json'], tl.map(t=>t.f), all?[...Array(GIDXC.big).keys()].map(i=>`data/graph/g/${i+1}.json`).concat((GIDXC.small||[]).map(b=>`data/graph/g/s${b}.json`)):[...new Set(nws.map(r=>graphUrl(r,GIDXC)))]).map(u=>new URL(u,location.href).href);
  return {urls, mb: sh.reduce((t,x)=>t+x.mb,0)+tl.reduce((t,x)=>t+x.mb/5,0)+3};
}
$('#oPdfs').onclick=()=>cacheUrls('mvum-pdfs', offlineSet(false).urls, 'Official maps & routes (this view)');
$('#oAll').onclick=()=>{ if(confirm('Download every official map and all statewide routes? This is several hundred MB – use Wi-Fi.')) cacheUrls('mvum-pdfs', offlineSet(true).urls, 'Everything statewide'); };
$('#oTiles').onclick=()=>{
  const b=map.getBounds(), z0=Math.max(8,Math.floor(map.getZoom())), urls=[];
  const t=(lon,lat,z)=>{ const n=2**z, x=Math.floor((lon+180)/360*n), r=lat*Math.PI/180; return [x, Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n)]; };
  for(let z=z0; z<=Math.min(16,z0+4); z++){ const [x0,y0]=t(b.getWest(),b.getNorth(),z), [x1,y1]=t(b.getEast(),b.getSouth(),z);
    const sets=[TILE[base]].concat(namesOn&&isImg(base)?[TILE.roads,TILE.places]:[]);
    for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(const T of sets) urls.push(T.replace('{z}',z).replace('{x}',x).replace('{y}',y)); }
  if(urls.length>9000){ $('#oMsg').textContent=`That view needs ${urls.length} tiles. Zoom in closer and try again (limit 9,000).`; return; }
  cacheUrls('map-tiles', urls, `Map tiles z${z0}–${Math.min(16,z0+4)}`);
};
function trackInfo(){
  const mi = track.reduce((s,p,i)=> i ? s+Math.hypot((p[0]-track[i-1][0])*80000,(p[1]-track[i-1][1])*111000)/1609.34 : 0, 0);
  $('#tInfo').textContent = track.length ? `${track.length} points, ${mi.toFixed(1)} mi.` : 'No track recorded.';
  const gpx='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="SxS Routes" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>SxS track</name><trkseg>'+
    track.map(p=>`<trkpt lat="${p[1]}" lon="${p[0]}"><time>${new Date(p[2]).toISOString()}</time></trkpt>`).join('')+'</trkseg></trk></gpx>';
  const a=$('#tGpx'); if(a.dataset.url) URL.revokeObjectURL(a.dataset.url); a.dataset.url=URL.createObjectURL(new Blob([gpx],{type:'application/gpx+xml'})); a.href=a.dataset.url;
}
$('#tClear').onclick=()=>{ track=[]; store.set('track',track); const s=map.getSource('track'); if(s) s.setData(trackGeo()); trackInfo(); };

if('serviceWorker' in navigator){
  const hadCtrl=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{});
  // when a new version takes over, reload once so the new code is running
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(hadCtrl && !window.__reloaded){ window.__reloaded=true; location.reload(); } });
}

/* ---------- points of interest, riding areas & staging ---------- */
const POIK={area:['Riding area','#e8590c','A'],staging:['OHV staging','#f08c00','S'],falls:['Waterfall','#1c7ed6','W'],nature:['Natural feature','#2b8a3e','N'],
  history:['Historic site','#7048e8','H'],lookout:['Fire lookout','#c92a2a','L'],view:['Viewpoint / interpretive','#0b7285','V'],camp:['Campground','#5c940d','C']};
function addPoiLayers(){
  map.addSource('poi',{type:'geojson',data:'data/poi.geojson'});
  const col=['match',['get','k']]; for(const [k,v] of Object.entries(POIK)) col.push(k,v[1]); col.push('#555');
  const let_=['match',['get','k']]; for(const [k,v] of Object.entries(POIK)) let_.push(k,v[2]); let_.push('?');
  map.addLayer({id:'poi',type:'circle',source:'poi',paint:{'circle-color':col,'circle-radius':['interpolate',['linear'],['zoom'],6,['match',['get','k'],'area',6,3.5],11,['match',['get','k'],'area',11,8],15,12],
    'circle-stroke-color':'#fff','circle-stroke-width':1.5,'circle-opacity':['step',['zoom'],['match',['get','k'],'area',1,0],8,1],'circle-stroke-opacity':['step',['zoom'],['match',['get','k'],'area',1,0],8,1]}});
  map.addLayer({id:'poi-letter',type:'symbol',source:'poi',minzoom:9.5,layout:{'text-field':let_,'text-font':['Open Sans Semibold'],'text-size':11,'text-allow-overlap':true},paint:{'text-color':'#fff'}});
  map.addLayer({id:'poi-name',type:'symbol',source:'poi',minzoom:11,layout:{'text-field':['get','n'],'text-font':['Open Sans Semibold'],'text-size':12,'text-offset':[0,1.3],'text-anchor':'top','text-max-width':10,'text-optional':true},
    paint:{'text-color':'#1b1b1b','text-halo-color':'#fff','text-halo-width':1.6}});
  poiFilter();
}
function poiFilter(){
  if(!map.getLayer('poi')) return;
  const ks=[]; if($('#lStage').checked) ks.push('area','staging'); if($('#lPoi').checked) ks.push('falls','nature','history','lookout','view'); if($('#lCamp').checked) ks.push('camp');
  const f=['in',['get','k'],['literal',ks]]; ['poi','poi-letter','poi-name'].forEach(l=>map.setFilter(l,f));
}
function showPoi(f){
  closeCard(); let p=f.properties; for(const k of ['links','also']) if(typeof p[k]==='string'){ try{ p[k]=JSON.parse(p[k]); }catch(e){} }
  const [label,col]=POIK[p.k]||['Place','#555'];
  const c=f.geometry.coordinates, ll={lng:c[0],lat:c[1]};
  $('#cKind').textContent=label+(p.type&&p.k!=='area'?' · '+p.type:''); $('#cKind').style.setProperty('--k',col);
  $('#cName').textContent=p.n; const t=$('#cToday'); t.textContent=''; t.className='today';
  if(p.k==='staging' && (p.camp===true||p.camp==='true'||p.toilet===true||p.toilet==='true')){ t.textContent=[ (p.camp===true||p.camp==='true')?'Camping':'' , (p.toilet===true||p.toilet==='true')?'Toilet':'' ].filter(Boolean).join(' · '); t.className='today open'; }
  $('#cDesc').textContent=p.desc|| (p.area?`Staging area for ${p.area}.`:'') || (p.place||'');
  const box=$('#cSheets'); box.innerHTML='';
  const dl=document.createElement('dl'); dl.className='pinfo';
  for(const [k,lab] of [['classes','ATV classes'],['diff','Trail difficulty'],['season','Season'],['sound','Sound limit'],['req','Other requirements'],['act','Activity'],['dir','Getting there'],['contact','Contact'],['place','Location']]){
    if(p[k]){ dl.appendChild(el('dt','',lab)); dl.appendChild(el('dd','',String(p[k]))); } }
  if(dl.children.length) box.appendChild(dl);
  const btns=el('div','row');
  const nav=el('a','btn','Directions'); nav.href=`https://www.google.com/maps/dir/?api=1&destination=${c[1]},${c[0]}`; nav.target='_blank'; btns.appendChild(nav);
  if(p.url){ const a=el('a','btn ghost',p.src==='Wikipedia'?'Wikipedia':'More info'); a.href=p.url; a.target='_blank'; btns.appendChild(a); }
  for(const l of (Array.isArray(p.links)?p.links:[])){ if(!l.u||l.u===p.url) continue; const a=el('a','btn ghost',l.t||'Link'); a.href=l.u; a.target='_blank'; btns.appendChild(a); }
  box.appendChild(btns);
  $('#cSrc').textContent=`Source: ${p.src}${Array.isArray(p.also)&&p.also.length?' (also '+p.also.join(', ')+')':''}. ${c[1].toFixed(5)}, ${c[0].toFixed(5)}. Check access and route legality before riding there.`;
  $('#card').classList.remove('hidden');
  renderSpot(ll, box, {county:true, land:true});
}
window.showPoi=showPoi;

/* ---------- imported tracks (GPX / KML / KMZ / GeoJSON), kept in IndexedDB ---------- */
const IDB={ db:null,
  open(){ return this.db||(this.db=new Promise((ok,no)=>{ const r=indexedDB.open('sxs-imports',2); r.onupgradeneeded=()=>{ const d=r.result; if(!d.objectStoreNames.contains('tracks')) d.createObjectStore('tracks',{keyPath:'id'}); if(!d.objectStoreNames.contains('marks')) d.createObjectStore('marks',{keyPath:'id'}); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); })); },
  async tx(mode,fn,store='tracks'){ const db=await this.open(); return new Promise((ok,no)=>{ const t=db.transaction(store,mode), st=t.objectStore(store); const r=fn(st); t.oncomplete=()=>ok(r&&r.result); t.onerror=()=>no(t.error); }); },
  all(){ return this.tx('readonly',s=>s.getAll()); }, put(o){ return this.tx('readwrite',s=>s.put(o)); }, del(id){ return this.tx('readwrite',s=>s.delete(id)); } };
// imported-track colors: picked to stand apart from the route palette (blue/teal/orange/red/purple/magenta, all dashed)
const ICOL=['#ffe600','#7cff00','#ff5fa2','#ffffff','#00ffd5','#ffab40','#b388ff','#c6ff00'];
const ICOL_OLD=['#e6007e','#00b3a4','#ff6d00','#6a1b9a','#2e7d32','#c62828','#0277bd','#795548'];
let IMPORTS=[];
async function unzipFirstKml(buf){ // minimal zip reader for KMZ (stored or deflate)
  const v=new DataView(buf), u8=new Uint8Array(buf);
  let e=buf.byteLength-22; while(e>=0 && v.getUint32(e,true)!==0x06054b50) e--; if(e<0) throw new Error('Not a KMZ/zip file');
  let p=v.getUint32(e+16,true); const n=v.getUint16(e+10,true); const ents=[];
  for(let k=0;k<n;k++){ const meth=v.getUint16(p+10,true), csz=v.getUint32(p+20,true), fnl=v.getUint16(p+28,true), exl=v.getUint16(p+30,true), cml=v.getUint16(p+32,true), off=v.getUint32(p+42,true);
    ents.push({name:new TextDecoder().decode(u8.subarray(p+46,p+46+fnl)),meth,csz,off}); p+=46+fnl+exl+cml; }
  const en=ents.find(x=>/doc\.kml$/i.test(x.name))||ents.find(x=>/\.kml$/i.test(x.name)); if(!en) throw new Error('No KML inside the KMZ');
  const lo=en.off, start=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true), data=u8.subarray(start,start+en.csz);
  if(en.meth===0) return new TextDecoder().decode(data);
  const ds=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return await new Response(ds).text();
}
function parseXmlTrack(txt,kind){
  const x=new DOMParser().parseFromString(txt,'application/xml'); if(x.querySelector('parsererror')) throw new Error('File could not be read');
  const T=(n,s)=>{ const e=n.getElementsByTagName(s)[0]; return e?e.textContent.trim():''; };
  const feats=[]; const md=x.getElementsByTagName('metadata')[0], doc=x.getElementsByTagName('Document')[0], trk0=x.getElementsByTagName('trk')[0]||x.getElementsByTagName('rte')[0];
  const kid=(n,s)=>n?[...n.children].find(c=>c.localName===s):null;
  const name=(kind==='gpx' ? (md&&T(md,'name'))||(trk0&&T(trk0,'name')) : (kid(doc,'name')||{}).textContent||'').trim();
  if(kind==='gpx'){
    for(const trk of [...x.getElementsByTagName('trk'),...x.getElementsByTagName('rte')]){ const nm=T(trk,'name');
      const segs=trk.tagName==='rte'?[trk]:[...trk.getElementsByTagName('trkseg')];
      for(const sg of segs){ const c=[...sg.getElementsByTagName(trk.tagName==='rte'?'rtept':'trkpt')].map(p=>[+p.getAttribute('lon'),+p.getAttribute('lat')]).filter(q=>isFinite(q[0])&&isFinite(q[1]));
        if(c.length>1) feats.push({type:'Feature',properties:{n:nm},geometry:{type:'LineString',coordinates:c}}); } }
    for(const w of x.getElementsByTagName('wpt')) feats.push({type:'Feature',properties:{n:T(w,'name')},geometry:{type:'Point',coordinates:[+w.getAttribute('lon'),+w.getAttribute('lat')]}});
  } else {
    const cc=s=>s.trim().split(/\s+/).map(t=>t.split(',').map(Number)).filter(q=>q.length>=2&&isFinite(q[0])&&isFinite(q[1])).map(q=>[q[0],q[1]]);
    for(const pm of x.getElementsByTagName('Placemark')){ const nm=T(pm,'name');
      for(const ls of pm.getElementsByTagName('LineString')){ const c=cc(T(ls,'coordinates')); if(c.length>1) feats.push({type:'Feature',properties:{n:nm},geometry:{type:'LineString',coordinates:c}}); }
      for(const tr of pm.getElementsByTagNameNS('*','Track')){ const c=[...tr.getElementsByTagNameNS('*','coord')].map(e=>e.textContent.trim().split(/\s+/).map(Number)).map(q=>[q[0],q[1]]); if(c.length>1) feats.push({type:'Feature',properties:{n:nm},geometry:{type:'LineString',coordinates:c}}); }
      for(const pg of pm.getElementsByTagName('Polygon')){ const c=cc(T(pg,'coordinates')); if(c.length>1) feats.push({type:'Feature',properties:{n:nm},geometry:{type:'LineString',coordinates:c}}); }
      for(const pt of pm.getElementsByTagName('Point')){ const c=cc(T(pt,'coordinates')); if(c.length) feats.push({type:'Feature',properties:{n:nm},geometry:{type:'Point',coordinates:c[0]}}); } }
  }
  return {name,feats};
}
function parseGeoJSON(txt){
  const g=JSON.parse(txt), out=[]; const fs=g.type==='FeatureCollection'?g.features:g.type==='Feature'?[g]:[{type:'Feature',properties:{},geometry:g}];
  for(const f of fs){ const gm=f.geometry; if(!gm) continue; const nm=(f.properties&&(f.properties.name||f.properties.title||f.properties.n))||'';
    const add=(t,c)=>out.push({type:'Feature',properties:{n:nm},geometry:{type:t,coordinates:c}});
    if(gm.type==='LineString') add('LineString',gm.coordinates.map(q=>[q[0],q[1]]));
    else if(gm.type==='MultiLineString'||gm.type==='Polygon') gm.coordinates.forEach(l=>add('LineString',l.map(q=>[q[0],q[1]])));
    else if(gm.type==='MultiPolygon') gm.coordinates.forEach(pg=>pg.forEach(l=>add('LineString',l.map(q=>[q[0],q[1]]))));
    else if(gm.type==='Point') add('Point',[gm.coordinates[0],gm.coordinates[1]]);
    else if(gm.type==='MultiPoint') gm.coordinates.forEach(q=>add('Point',[q[0],q[1]])); }
  return {name:'',feats:out};
}
function lenMi(f){ if(f.geometry.type!=='LineString') return 0; const c=f.geometry.coordinates; let s=0; for(let i=1;i<c.length;i++){ const k=Math.cos(c[i][1]*Math.PI/180); s+=Math.hypot((c[i][0]-c[i-1][0])*111320*k,(c[i][1]-c[i-1][1])*110540); } return s/1609.34; }
async function importFile(file){
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  let r;
  if(ext==='kmz') r=parseXmlTrack(await unzipFirstKml(await file.arrayBuffer()),'kml');
  else { const txt=await file.text();
    if(ext==='gpx'||/<gpx[\s>]/.test(txt.slice(0,500))) r=parseXmlTrack(txt,'gpx');
    else if(ext==='kml'||/<kml[\s>]/.test(txt.slice(0,500))) r=parseXmlTrack(txt,'kml');
    else r=parseGeoJSON(txt); }
  if(!r.feats.length) throw new Error('No tracks, routes or waypoints found');
  // A file with several named tracks (an onX markups export, for one) becomes one entry per track
  const base=r.name||file.name.replace(/\.[^.]+$/,''), lines=r.feats.filter(f=>f.geometry.type==='LineString');
  const names=[...new Set(lines.map(f=>f.properties.n||''))];
  const groups=names.length>1 ? names.map(n=>({name:n||base,feats:lines.filter(f=>(f.properties.n||'')===n)})) : [{name:base,feats:r.feats}];
  if(names.length>1){ const w=r.feats.filter(f=>f.geometry.type==='Point'); if(w.length) groups.push({name:base+' – waypoints',feats:w}); }
  const out=[];
  for(const g of groups){
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    const t={id,name:g.name,file:file.name,color:ICOL[IMPORTS.length%ICOL.length],on:true,added:Date.now(),
      mi:g.feats.reduce((s,f)=>s+lenMi(f),0),lines:g.feats.filter(f=>f.geometry.type==='LineString').length,pts:g.feats.filter(f=>f.geometry.type==='Point').length,feats:g.feats};
    await IDB.put(t); IMPORTS.push(t); out.push(t);
  }
  return out;
}
function importsGeo(){ const fs=[]; for(const t of IMPORTS) if(t.on) t.feats.forEach((f,i)=>fs.push({type:'Feature',properties:{n:f.properties.n||'',t:t.name,col:t.color,id:t.id,li:i},geometry:f.geometry})); return {type:'FeatureCollection',features:fs}; }
// keep imported tracks above every route/overview layer (route layers can be added after these)
// any layer added later (overlays, POIs, wilderness…) goes beneath the imported tracks
{ const _add=map.addLayer.bind(map), TOP=new Set(['imports-sel','imports-halo','imports','imports-pts','imports-names','track','track-halo']);
  map.addLayer=(l,before)=>{ if(!before&&!TOP.has(l.id)&&map.getLayer('imports-sel')) before='imports-sel'; return _add(l,before); }; }
function raiseImports(){ for(const id of ['imports-sel','imports-halo','imports','imports-pts','imports-names','track']) if(map.getLayer(id)) map.moveLayer(id); }
function refreshImports(){ const s=map.getSource('imports'); if(s) s.setData(importsGeo()); renderImportList(); }
function bboxOf(t){ let b=[180,90,-180,-90]; for(const f of t.feats){ const cs=f.geometry.type==='Point'?[f.geometry.coordinates]:f.geometry.coordinates; for(const c of cs){ b[0]=Math.min(b[0],c[0]); b[1]=Math.min(b[1],c[1]); b[2]=Math.max(b[2],c[0]); b[3]=Math.max(b[3],c[1]); } } return b; }
function zoomTo(t){ const b=bboxOf(t); $('#menu').classList.add('hidden'); map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:60,maxZoom:15}); }
/* ---------- tap an imported track / waypoint ---------- */
function nearestAlong(coords, ll){ // miles from start to the vertex nearest the tap, total miles
  let best=1e9, at=0, run=0, tot=0;
  for(let i=0;i<coords.length;i++){ if(i){ const k=Math.cos(coords[i][1]*Math.PI/180); run+=Math.hypot((coords[i][0]-coords[i-1][0])*111320*k,(coords[i][1]-coords[i-1][1])*110540)/1609.34; }
    const k=Math.cos(ll.lat*Math.PI/180), d=Math.hypot((coords[i][0]-ll.lng)*k,coords[i][1]-ll.lat); if(d<best){ best=d; at=run; } }
  return [at,run];
}
function showImport(f, ll, box){
  const t=IMPORTS.find(x=>x.id===f.properties.id); if(!t) return;
  closeCard(); map.setFilter('imports-sel',['==',['get','id'],t.id]);
  const isPt=f.geometry.type==='Point', p=f.properties;
  $('#cKind').textContent=isPt?'Waypoint · imported':'Imported track'; $('#cKind').style.setProperty('--k',t.color==='#ffffff'?'#888':t.color);
  { const h=t.color.replace('#',''), lum=(0.299*parseInt(h.slice(0,2),16)+0.587*parseInt(h.slice(2,4),16)+0.114*parseInt(h.slice(4,6),16)); $('#cKind').style.color=(t.color!=='#ffffff'&&lum>150)?'#111':''; }
  $('#cName').textContent=isPt?(p.n||'Waypoint'):t.name;
  const td=$('#cToday'); td.className='today'; td.textContent='';
  $('#cDesc').textContent=isPt?`From “${t.name}”.`:'';
  const bx=$('#cSheets'); bx.innerHTML='';
  const dl=document.createElement('dl'); dl.className='pinfo';
  const add=(k,v)=>{ if(v){ dl.appendChild(el('dt','',k)); dl.appendChild(el('dd','',v)); } };
  if(isPt){ const c=f.geometry.coordinates; add('Coordinates',`${c[1].toFixed(5)}, ${c[0].toFixed(5)}`); }
  else {
    const full=t.feats[p.li]&&t.feats[p.li].geometry.type==='LineString'?t.feats[p.li]:t.feats.find(g=>g.geometry.type==='LineString');
    if(full){ const [at,len]=nearestAlong(full.geometry.coordinates, ll);
      td.textContent=`${at.toFixed(1)} mi from start · ${(len-at).toFixed(1)} mi to end`; td.className='today open';
      if(t.lines>1) add('This line',`${p.n?p.n+' – ':''}${len.toFixed(1)} mi`); }
    add('Total length',t.mi?t.mi.toFixed(1)+' mi':'');
    add('Lines',t.lines>1?String(t.lines):''); add('Waypoints',t.pts?String(t.pts):'');
    add('Tapped at',`${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`);
  }
  add('File',t.file); add('Imported',t.added?new Date(t.added).toLocaleDateString():'');
  bx.appendChild(dl);
  const row=el('div','row');
  const z=el('button','btn','Zoom to track'); z.onclick=()=>zoomTo(t); row.appendChild(z);
  if(isPt){ const c=f.geometry.coordinates; const nav=el('a','btn ghost','Directions'); nav.href=`https://www.google.com/maps/dir/?api=1&destination=${c[1]},${c[0]}`; nav.target='_blank'; row.appendChild(nav); }
  // the route under the track is still reachable
  const under=map.queryRenderedFeatures(box,{layers:['routes','routes-private','routes-fsclosed'].filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none')});
  if(under.length){ const r=el('button','btn ghost','Route here: '+(shortName(under[0].properties)||'details')); r.onclick=()=>showCard(under[0], ll); row.appendChild(r); }
  const rn=el('button','btn ghost','Rename'); rn.onclick=async()=>{ const n=prompt('Track name',t.name); if(n&&n.trim()){ t.name=n.trim(); await IDB.put(t); refreshImports(); showImport(f,ll,box); } }; row.appendChild(rn);
  const h=el('button','btn ghost','Hide'); h.onclick=async()=>{ t.on=false; await IDB.put(t); refreshImports(); closeCard(); toast(`“${t.name}” hidden – show it again from ☰ › Imported tracks`); }; row.appendChild(h);
  const d=el('button','btn ghost','Delete'); d.onclick=async()=>{ if(!confirm(`Delete "${t.name}" from this device?`)) return; await IDB.del(t.id); IMPORTS=IMPORTS.filter(x=>x!==t); refreshImports(); closeCard(); }; row.appendChild(d);
  bx.appendChild(row);
  $('#cSrc').textContent='Your imported file, stored only on this device.';
  $('#card').classList.remove('hidden');
}
function renderImportList(){
  const ul=$('#iList'); if(!ul) return; ul.innerHTML='';
  if(!IMPORTS.length){ ul.appendChild(el('li','', 'No imported tracks.')); return; }
  for(const t of IMPORTS){ const li=el('li',t.on?'':'off'); const sw=el('span','sw'); sw.style.background=t.color; li.appendChild(sw);
    const nm=el('span','nm',t.name); nm.appendChild(el('small','',[t.mi?t.mi.toFixed(1)+' mi':'', t.lines?t.lines+' line'+(t.lines>1?'s':''):'', t.pts?t.pts+' waypoint'+(t.pts>1?'s':''):''].filter(Boolean).join(' · '))); li.appendChild(nm);
    const z=el('button','','Zoom'); z.onclick=()=>zoomTo(t);
    const h=el('button','',t.on?'Hide':'Show'); h.onclick=async()=>{ t.on=!t.on; await IDB.put(t); refreshImports(); };
    const d=el('button','','Delete'); d.onclick=async()=>{ if(!confirm(`Delete "${t.name}" from this device?`)) return; await IDB.del(t.id); IMPORTS=IMPORTS.filter(x=>x!==t); refreshImports(); };
    li.append(z,h,d); ul.appendChild(li); }
}
$('#iFile').onchange=async e=>{
  const files=[...e.target.files]; e.target.value=''; let got=[], bad=[];
  for(const f of files){ try{ got=got.concat(await importFile(f)); }catch(err){ bad.push(`${f.name}: ${err.message}`); } }
  refreshImports();
  if(bad.length) toast('Could not import '+bad.join('; '),6000);
  else if(got.length){ toast(got.length>1?`Imported ${got.length} tracks`:`Imported “${got[0].name}”`);
    if(got.length===1) zoomTo(got[0]); else { const all={feats:got.flatMap(t=>t.feats)}; zoomTo(all); } }
};
onReady( async ()=>{
  map.addSource('imports',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  const IW=['interpolate',['linear'],['zoom'],8,3,12,5,15,7];
  map.addLayer({id:'imports-halo',type:'line',source:'imports',filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#111','line-width':['interpolate',['linear'],['zoom'],8,6,12,9,15,12],'line-opacity':0.9}});
  map.addLayer({id:'imports-sel',type:'line',source:'imports',filter:['==',['get','id'],''],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],8,10,12,14,15,18],'line-opacity':0.55,'line-blur':2}});
  map.addLayer({id:'imports',type:'line',source:'imports',filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','col'],'line-width':IW}});
  map.addLayer({id:'imports-pts',type:'circle',source:'imports',filter:['==',['geometry-type'],'Point'],paint:{'circle-color':['get','col'],'circle-radius':5,'circle-stroke-color':'#fff','circle-stroke-width':2}});
  map.addLayer({id:'imports-names',type:'symbol',source:'imports',filter:['==',['geometry-type'],'Point'],minzoom:11,layout:{'text-field':['get','n'],'text-font':['Open Sans Semibold'],'text-size':12,'text-offset':[0,1.1],'text-anchor':'top','text-optional':true},paint:{'text-color':'#222','text-halo-color':'#fff','text-halo-width':1.6}});
  try{ IMPORTS=(await IDB.all()).sort((a,b)=>a.added-b.added); }catch(e){ IMPORTS=[]; }
  for(const t of IMPORTS){ const i=ICOL_OLD.indexOf(t.color); if(i>=0){ t.color=ICOL[i]; try{ await IDB.put(t); }catch(e){} } }
  refreshImports(); raiseImports(); setTimeout(raiseImports,2500);
});
window.importFile=importFile; window.refreshImports=refreshImports;

/* ---------- hide short dead-end spurs when zoomed out ---------- */
const SPUR=Object.assign({len:0.5,zoom:13,ns:12,detail:'normal'}, store.get('spur',{}));
$('#spLen').value=String(SPUR.len); $('#spDet').value=SPUR.detail; $('#spDet').onchange=e=>{ SPUR.detail=e.target.value; store.set('spur',SPUR); lastThr=-1; applySpur(); loadTilesInView(); }; $('#spNs').value=String(SPUR.ns); $('#spZoom').value=String(SPUR.zoom);
function spurThr(){ // metres; full threshold at zoom<=Z-2, fading to 0 at Z
  if(!SPUR.len) return 0; const z=map.getZoom(), Z=+SPUR.zoom;
  const f = z>=Z ? 0 : z<=Z-2 ? 1 : (Z-z)/2; return Math.round(SPUR.len*1609.34*f);
}
let lastThr=-1;
const DETAIL={less:-1,normal:0,more:1};
function DETZ(){ const o=-(DETAIL[SPUR.detail||'normal']||0); // more detail -> switch earlier
  return {ovMajor:6.5+o, ovOff:9+o, tiles:8.5+o, mjOnly:10.5+o, through:11.5+o}; }
function applySpur(){
  const z=map.getZoom(), Z=DETZ();
  const F=!!FOCUS, thr=F?0:spurThr(), ns = F || !SPUR.ns || z>=SPUR.ns, lvl = F?0:z<Z.mjOnly?2:z<Z.through?1:0, ovv = !F && z<Z.ovOff, ovm = z<Z.ovMajor;
  const sig=[thr,ns,lvl,ovv,ovm,SPUR.detail,F,FOCUS_ALL].join('|'); if(sig===lastThr) return; lastThr=sig;
  const keep = thr ? ['any',['==',['coalesce',['get','sp'],0],0],['>=',['get','sp'],thr]] : null;
  const imp = lvl===2 ? ['>=',['coalesce',['get','mj'],0],1] : lvl===1 ? ['any',['>=',['coalesce',['get','mj'],0],1],['==',['coalesce',['get','sp'],0],0]] : null;
  const hideNo = ns ? null : ['!',['in',['get','c'],['literal',['nosxs']]]];
  const set=(id,base,extra)=>{ if(!map.getLayer(id)) return; const parts=[base,keep,imp,hideNo,extra].filter(Boolean); map.setFilter(id, parts.length===0?null:parts.length===1?parts[0]:['all',...parts]); };
  set('routes',['!',['in',['get','c'],['literal',['private','fsclosed']]]]); set('routes-halo',['!',['in',['get','c'],['literal',['private','fsclosed']]]]); set('routes-fsclosed',['==',['get','c'],'fsclosed']);
  set('routes-private',['==',['get','c'],'private']); set('route-labels',['!=',['get','c'],'fsclosed']);
  for(const l of ['routes','routes-halo','routes-private','routes-fsclosed','route-labels','sel']) if(map.getLayer(l)) map.setLayoutProperty(l,'visibility', ovv ? 'none' : (l==='routes-private'&&!LAYP)||(l==='routes-fsclosed'&&!LAYF)||(l==='route-labels'&&!namesOn) ? 'none' : 'visible');
  for(const l of ['ov','ov-halo']) if(map.getLayer(l)){ map.setLayoutProperty(l,'visibility',ovv?'visible':'none'); map.setFilter(l, ovm?['==',['get','mj'],2]:null); }
}
map.on('zoom', applySpur);
$('#spLen').onchange=e=>{ SPUR.len=+e.target.value; store.set('spur',SPUR); lastThr=-1; applySpur(); };
$('#spNs').onchange=e=>{ SPUR.ns=+e.target.value; store.set('spur',SPUR); lastThr=-1; applySpur(); };
$('#spZoom').onchange=e=>{ SPUR.zoom=+e.target.value; store.set('spur',SPUR); lastThr=-1; applySpur(); };

/* ---------- private roads: legal note + personal "known open" marks (stored on this device only) ---------- */
let MARKS=[];
const markId=g=>{ const c=g.coordinates; const a=c[0], b=c[c.length-1]; return [a[0].toFixed(5),a[1].toFixed(5),b[0].toFixed(5),b[1].toFixed(5),c.length].join(','); };
async function loadMarks(){ try{ MARKS=await IDB.tx('readonly',s=>s.getAll(),'marks')||[]; }catch(e){ MARKS=[]; } drawMarks(); }
function drawMarks(){ const s=map.getSource('marks'); if(s) s.setData({type:'FeatureCollection',features:MARKS.map(m=>({type:'Feature',properties:{id:m.id},geometry:m.geom}))}); }
function privateNote(f, box){
  const p=f.properties, g=f.geometry, id=markId(g), m=MARKS.find(x=>x.id===id);
  const d=el('div','pnote');
  d.innerHTML=`<p><b>No public right of way.</b> The land is private and BLM's right-of-way here covers only its own traffic, so riding needs the owner's permission.</p>
  <p><b>Unposted, ungated roads are a gray area.</b> Oregon criminal trespass applies only to land that isn't “open to the public”, which is judged by signs, gates, custom and past use (ORS 164.205). A long-ridden road with no signs or gates may count as open, so a citation is unlikely until you're told to leave or you pass a sign. But signs posted at the property's main entrances can count even where you came in (State v. Hinton, 2006).</p>
  <p><b>It's still the owner's land.</b> They can close it any time or sue for trespass, and an ATV operator owes three times any damage to the property (ORS 821.310).</p>
  <p><b>Lower-risk riding:</b> check the owner's recreation-access program (many timber companies allow motorized use outside fire season), obey fire-season (IFPL) closures, turn around at any sign or closed gate, and leave if asked.</p>`;
  if(m){ const n=el('p','mnote',`Your note (${new Date(m.date).toLocaleDateString()}): ${m.note||'marked as known open'}`); d.appendChild(n); }
  const row=el('div','row');
  const bt=el('button','btn',m?'Edit my note':'Mark as known open (my note)');
  bt.onclick=async()=>{ const note=prompt('Your note for this road (saved only on this phone) – e.g. "no signs or gates, ridden for years, Dec 2026":', m?m.note:''); if(note===null) return;
    const rec={id,note,date:Date.now(),geom:g,props:Object.assign({},p)}; await IDB.tx('readwrite',s=>s.put(rec),'marks'); MARKS=MARKS.filter(x=>x.id!==id).concat([rec]); drawMarks(); toast('Saved on this phone – shown in purple'); closeCard(); };
  row.appendChild(bt);
  if(m){ const rm=el('button','btn ghost','Remove my mark'); rm.onclick=async()=>{ await IDB.tx('readwrite',s=>s.delete(id),'marks'); MARKS=MARKS.filter(x=>x.id!==id); drawMarks(); closeCard(); }; row.appendChild(rm); }
  d.appendChild(row); box.appendChild(d);
}

/* ---------- search: offline index (places, areas, roads, towns) + coordinates + online address fallback ---------- */
let SIDX=null, SIDXP=null, searchPin=null;
const SKIND={town:['Town','#37474f'],road:['Road / trail','#0a63ff'],area:['Riding area','#e8590c'],staging:['OHV staging','#f08c00'],camp:['Campground','#5c940d'],
  falls:['Waterfall','#1c7ed6'],nature:['Natural feature','#2b8a3e'],history:['Historic site','#7048e8'],lookout:['Fire lookout','#c92a2a'],view:['Viewpoint','#0b7285'],
  wild:['Wilderness','#8e0000'],wsa:['Wilderness Study Area','#e65100'],peak:['Peak','#6d4c41'],pass:['Pass','#6d4c41'],lake:['Lake','#0277bd'],park:['Park / forest','#2e7d32'],coord:['Coordinates','#111'],network:['Riding network','#2b8a3e'],addr:['Address (online)','#555']};
const SRANK={town:0,network:1,area:1,staging:2,wild:3,wsa:3,falls:4,nature:4,lookout:4,history:5,view:5,peak:5,lake:5,park:5,pass:5,camp:6,road:7};
const norm=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9.\- ]+/g,' ').replace(/\s+/g,' ').trim();
function loadSearch(){ if(!SIDXP) SIDXP=fetch('data/search.json').then(r=>r.json()).then(d=>{ SIDX=d.map(e=>({n:e[0],k:e[1],lo:e[2],la:e[3],x:(e[4]||'').split('|')[0],nw:+((e[4]||'').split('|')[1]||0),s:' '+norm(e[0]+(e[1]==='network'?' '+(e[4]||'').split('|')[0]:'')).replace(/-/g,' ')})); runSearch(); }).catch(()=>{ $('#snote').textContent='Search index could not load – check your connection once, then it works offline.'; }); return SIDXP; }
function parseCoord(q){
  const t=q.trim().toUpperCase().replace(/,/g,' ').replace(/[°º]/g,' ').replace(/[′']/g,' ').replace(/[″"]/g,' ').replace(/\s+/g,' ');
  const nums=[...t.matchAll(/(-?\d+(?:\.\d+)?)\s*([NSEW])?/g)].map(m=>[parseFloat(m[1]),m[2]||'']);
  if(nums.length<2||nums.length>6||/[A-DF-MO-RT-VX-Z]/.test(t.replace(/[NSEW]/g,''))) return null;
  const half=nums.length/2; if(!Number.isInteger(half)) return null;
  const dms=arr=>{ let v=Math.abs(arr[0][0])+(arr[1]?arr[1][0]/60:0)+(arr[2]?arr[2][0]/3600:0); const h=arr[arr.length-1][1]; if(arr[0][0]<0||h==='S'||h==='W') v=-v; return [v,h]; };
  let [a,ha]=dms(nums.slice(0,half)), [b,hb]=dms(nums.slice(half));
  let lat,lon;
  if(ha==='E'||ha==='W'||hb==='N'||hb==='S') { lon=a; lat=b; } else if(ha==='N'||ha==='S'||hb==='E'||hb==='W') { lat=a; lon=b; }
  else if(Math.abs(a)>90) { lon=a; lat=b; } else { lat=a; lon=b; }
  if(lon>0 && lon>100 && lon<130) lon=-lon;   // Oregon is west longitude; allow "121.6" without minus
  if(Math.abs(lat)>90||Math.abs(lon)>180) return null;
  return {n:`${lat.toFixed(5)}, ${lon.toFixed(5)}`,k:'coord',lo:lon,la:lat};
}
function miles(lo,la){ const c=map.getCenter(); const k=Math.cos(c.lat*Math.PI/180); return Math.hypot((lo-c.lng)*69.17*k,(la-c.lat)*69.05); }
let sTimer=null, geoCtl=null;
function runSearch(){
  const q=$('#sq').value, ul=$('#sres'); ul.innerHTML='';
  const qn=norm(q); if(!qn){ return; }
  const out=[]; const co=parseCoord(q); if(co) out.push(co);
  if(SIDX){
    const toks=qn.replace(/-/g,' ').split(' ').filter(Boolean);
    const isNum=/^\d/.test(toks[0]);
    for(const e of SIDX){
      let ok=true; for(const t of toks){ if(!e.s.includes(' '+t)){ ok=false; break; } }
      if(!ok) continue;
      const full=e.s.trim();
      const score=(full===toks.join(' ')?0:full.startsWith(toks.join(' '))?1:2)*10 + (isNum&&e.k==='road'?0:SRANK[e.k]??8) + Math.min(miles(e.lo,e.la)/200,3);
      out.push(Object.assign({sc:score},e));
    }
    out.sort((a,b)=>(a.sc??-1)-(b.sc??-1));
  } else ul.appendChild(el('li','', 'Loading search index…'));
  for(const e of out.slice(0,60)){
    const [lab,col]=SKIND[e.k]||['Place','#555']; const li=el('li'); const d=el('span','dot'); d.style.background=col; li.appendChild(d);
    const t=el('span','t'); t.appendChild(el('b','',e.n)); t.appendChild(el('small','',lab+(e.x&&e.k!=='road'?' · '+e.x:''))); li.appendChild(t);
    if(e.k!=='coord') li.appendChild(el('span','dist',miles(e.lo,e.la).toFixed(0)+' mi'));
    li.onclick=()=>goTo(e); ul.appendChild(li);
  }
  if(out.length>60) ul.appendChild(el('li','', `${out.length-60} more – keep typing to narrow it down`));
  // online address/place lookup (only when nothing local matched well)
  clearTimeout(sTimer);
  if(!co && q.trim().length>=4 && !/^(fr|blm|tr|\d)/i.test(q.trim()) && navigator.onLine && out.filter(e=>e.sc<20).length<3){
    sTimer=setTimeout(async()=>{
      try{ if(geoCtl) geoCtl.abort(); geoCtl=new AbortController();
        const u='https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&maxLocations=6&outFields=Type,Region&searchExtent=-124.8,41.9,-116.4,46.3&location='+map.getCenter().lng+','+map.getCenter().lat+'&SingleLine='+encodeURIComponent(q+', Oregon');
        const r=await (await fetch(u,{signal:geoCtl.signal})).json();
        if($('#sq').value!==q) return;
        const seenA=new Set(); for(const c of (r.candidates||[]).filter(c=>c.score>=80 && !seenA.has(c.address) && seenA.add(c.address))){
          const e={n:c.address,k:'addr',lo:c.location.x,la:c.location.y,x:c.attributes&&c.attributes.Type||''};
          const li=el('li'); const d=el('span','dot'); d.style.background='#555'; li.appendChild(d);
          const t=el('span','t'); t.appendChild(el('b','',e.n)); t.appendChild(el('small','','Online lookup'+(e.x?' · '+e.x:''))); li.appendChild(t);
          li.appendChild(el('span','dist',miles(e.lo,e.la).toFixed(0)+' mi')); li.onclick=()=>goTo(e); ul.appendChild(li);
        }
      }catch(err){}
    },450);
  }
}
$('#sq').addEventListener('input',runSearch);
$('#sq').addEventListener('keydown',ev=>{ if(ev.key==='Enter'){ const li=$('#sres li'); if(li&&li.onclick) li.onclick(); } });
$('#btnSearch').onclick=()=>togglePanel('search');
async function goTo(e){
  $('#search').classList.add('hidden'); if(document.activeElement) document.activeElement.blur();
  const z={town:12,road:13.5,wild:10,wsa:10.5,park:11,lake:13,peak:13.5,pass:13.5,coord:14.5,addr:15}[e.k]||14;
  if(e.k==='network' && e.nw){ focusNetwork(e.nw); return; }
  if(searchPin) searchPin.remove();
  searchPin=new maplibregl.Marker({color:'#d6336c'}).setLngLat([e.lo,e.la]).setPopup(new maplibregl.Popup({offset:24,closeButton:false}).setText(e.n+(e.k==='coord'?'':' · '+e.la.toFixed(5)+', '+e.lo.toFixed(5)))).addTo(map);
  map.flyTo({center:[e.lo,e.la],zoom:Math.max(z,map.getZoom()>z+2?z:z),speed:1.6});
  if(['area','staging','camp','falls','nature','history','lookout','view'].includes(e.k)){
    map.once('moveend',async()=>{ const d=await (await fetch('data/poi.geojson')).json(); const f=d.features.find(f=>f.properties.n===e.n && Math.abs(f.geometry.coordinates[0]-e.lo)<1e-4 && Math.abs(f.geometry.coordinates[1]-e.la)<1e-4); if(f) showPoi(f); });
  } else { searchPin.togglePopup(); }
}
window.parseCoord=parseCoord;

/* ---------- riding networks: focus on one connected legal network ---------- */
let NETS=null, NETP=null, FOCUS=null, FOCUS_ALL=false;
function loadNets(){ return NETP||(NETP=fetch('data/networks.json').then(r=>r.json()).then(d=>{ NETS=d; NETS.byId={}; for(const n of d.big) NETS.byId[n.id]=n; return d; }).catch(e=>{ NETP=null; throw e; })); }
// Focused on a big network and zoomed out: draw every road of it (spurs too) from its route-planner graph,
// which holds the whole network at full detail in one small file, instead of the major-roads-only tiles.
function routesData(){
  if(!FOCUS) return routes;
  const useG=FOCUS.gf && !FOCUS.small && activeSet()==='m', mine=f=>FOCUS.ids.has(f.properties.nw);
  const own=useG?FOCUS.gf:routes.features.filter(mine);
  return {type:'FeatureCollection',features:FOCUS_ALL?(useG?own.concat(routes.features.filter(f=>!mine(f))):routes.features):own};
}
async function focusGraphFeats(n){
  const fs=[];
  for(const r of n.ids){ let G; try{ G=await graphFor(r); }catch(e){ return null; }
    for(let e=0;e<G.nE;e++){ const a=G.attrs[G.A[e]]; if(a.kind>=2) continue;   // crossings / approved links aren't roads to draw
      const cs=[]; for(let j=G.OFF[e];j<G.OFF[e+1];j++) cs.push([G.CO[2*j],G.CO[2*j+1]]);
      const c=a.kind===1?'special':a.c, st=c==='seasonal'?(a.closedToday?'closed':'open'):c;
      fs.push({type:'Feature',id:nextId++,properties:{n:a.n,l:a.n,c,st,st0:c==='seasonal'?'open':c,nw:r,g:1,mj:1,sp:0},geometry:{type:'LineString',coordinates:cs}}); } }
  return fs;
}
async function netLine(p, box){
  if(!p.nw) return;
  const d=el('div','netline'); box.prepend(d);
  try{ await loadNets(); }catch(e){ return; }
  const n=NETS.byId[p.nw];
  if(!n){ const mi=NETS.mi[p.nw-1]||0; d.appendChild(el('span','',`Isolated piece – links to only ${mi<1?'under 1':mi.toFixed(1)} mi of legal route${mi>=1.5?'s':''} without using roads closed to SxS.`)); return; }
  if(FOCUS && FOCUS.ids.has(n.id)){ d.appendChild(el('span','',`Part of the network you're riding: #${n.id} ${n.n} (${n.mi.toLocaleString()} mi).`)); return; }
  d.appendChild(el('span','',`Part of riding network #${n.id} ${n.n} – ${n.mi.toLocaleString()} mi you can ride without leaving legal routes.`));
  const b=el('button','btn','Focus on this network'); b.onclick=()=>focusNetwork(n.id); d.appendChild(b);
}
async function focusNetwork(id, opts={}){
  try{ await loadNets(); }catch(e){ toast('Network list needs a connection once.'); return; }
  const n0=NETS.byId[id]; if(!n0) return; await loadLinks().catch(()=>{});
  const n=groupNet(id); n.small=!!(n.q&&n.q.length&&n.q.length<=16);  // small networks: load all of it; big ones load what's in view
  if(!n.small) focusGraphFeats(n).then(fs=>{ if(FOCUS===n && fs){ n.gf=fs; map.getSource('routes').setData(routesData()); } });
  FOCUS=n; FOCUS_ALL=false; store.set('focus',id); closeCard(); $('#search').classList.add('hidden');
  $('#fName').textContent=`#${n.id} ${n.n}`+(n.ids.size>1?` + ${n.ids.size-1} joined`:''); $('#fMeta').textContent=`${n.mi.toLocaleString()} mi · ${n.m}${n.s?` · ${n.s} mi seasonal`:''}`;
  $('#fAll').setAttribute('aria-pressed','false'); $('#fAll').classList.remove('on');
  document.body.classList.add('focused'); $('#fMsg').textContent=''; placeFocus();
  setFocusOpacity(); map.getSource('routes').setData(routesData());
  lastThr=-1; applySpur(); setLinks(); await loadTilesInView();
  const nb=offlineNet(); $('#fSave').textContent=`Save offline (~${Math.max(1,Math.round(nb.mb))} MB)`;
  if(!opts.keepView) map.fitBounds([[n.b[0],n.b[1]],[n.b[2],n.b[3]]],{padding:{top:120,bottom:60,left:30,right:30},maxZoom:12.5});
}
function exitFocus(){
  FOCUS=null; FOCUS_ALL=false; store.set('focus',0); document.body.classList.remove('focused');
  setFocusOpacity(); map.getSource('routes').setData(routes); lastThr=-1; applySpur(); setLinks(); loadTilesInView();
}
const OP0={};
function setFocusOpacity(){
  const dim=FOCUS&&FOCUS_ALL;
  for(const [id,prop] of [['routes','line-opacity'],['routes-halo','line-opacity'],['routes-private','line-opacity'],['routes-fsclosed','line-opacity'],['route-labels','text-opacity']]){
    if(!map.getLayer(id)) continue; if(!(id in OP0)) OP0[id]=map.getPaintProperty(id,prop)??1;
    map.setPaintProperty(id,prop, dim ? ['case',['in',['get','nw'],['literal',[...FOCUS.ids]]],OP0[id],typeof OP0[id]==='number'?OP0[id]*0.3:0.3] : OP0[id]);
  }
}
// what "Save offline" fetches: the network's route tiles, the official maps it touches, and base-map tiles along its roads
function offlineNet(){
  const n=FOCUS, hit=bb=>bb[0]<=n.b[2] && bb[2]>=n.b[0] && bb[1]<=n.b[3] && bb[3]>=n.b[1];
  const sh=sheets.filter(s=>{ const xs=s.quad.map(q=>q[0]), ys=s.quad.map(q=>q[1]); return hit([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]); });
  const tl=(RIDX.q||RIDX.tiles).filter(t=>(n.q||n.t).includes(t.f));
  const data=sh.map(s=>s.pdf).concat(sh.map(s=>`sheets/${s.id}.json`),['data/blm_units.geojson','data/ownership.geojson','data/wilderness.geojson','data/networks.json','data/graph/index.json'],tl.map(t=>t.f),[...n.ids].map(r=>graphUrl(r,GIDXC))).map(u=>new URL(u,location.href).href);
  const T=(lon,lat,z)=>{ const k=2**z, r=lat*Math.PI/180; return [Math.floor((lon+180)/360*k), Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*k)]; };
  const feats=routes.features.filter(f=>n.ids.has(f.properties.nw)), sets=[TILE[base]].concat(namesOn&&isImg(base)?[TILE.roads,TILE.places]:[]);
  let tiles=new Set(), zmax=10;
  for(let z=10; z<=15; z++){
    const add=new Set();
    for(const f of feats){ const c=f.geometry.coordinates, step=z<13?8:z<15?3:1; for(let i=0;i<c.length;i+=step){ const [x,y]=T(c[i][0],c[i][1],z); add.add(z+'/'+x+'/'+y); } }
    if((tiles.size+add.size)*sets.length>12000) break;
    for(const t of add) tiles.add(t); zmax=z;
  }
  const map_=[...tiles].flatMap(t=>{ const [z,x,y]=t.split('/'); return sets.map(S=>S.replace('{z}',z).replace('{x}',x).replace('{y}',y)); });
  return {data, tiles:map_, zmax, mb: sh.reduce((t,x)=>t+x.mb,0)+tl.reduce((t,x)=>t+x.mb/5,0)+3+map_.length*0.025};
}
function placeFocus(){ $('#focus').style.top=($('#bar').getBoundingClientRect().bottom+6)+'px'; }
addEventListener('resize',placeFocus);
$('#fX').onclick=exitFocus;
$('#fAll').onclick=()=>{ FOCUS_ALL=!FOCUS_ALL; $('#fAll').classList.toggle('on',FOCUS_ALL); $('#fAll').setAttribute('aria-pressed',String(FOCUS_ALL));
  setFocusOpacity(); map.getSource('routes').setData(routesData()); lastThr=-1; applySpur(); loadTilesInView(); };
$('#fFit').onclick=()=>{ const n=FOCUS; if(n) map.fitBounds([[n.b[0],n.b[1]],[n.b[2],n.b[3]]],{padding:{top:120,bottom:60,left:30,right:30},maxZoom:12.5}); };
$('#fSave').onclick=async()=>{ const o=offlineNet(), m=$('#fMsg');
  await cacheUrls('mvum-pdfs', o.data, 'Routes & official maps', m);
  await cacheUrls('map-tiles', o.tiles, `Map along the roads (zoom 10–${o.zmax})`, m);
  m.textContent=`Saved for offline: ${FOCUS?FOCUS.n:'network'} – routes, official maps and map tiles to zoom ${o.zmax}.`; };
onReady(()=>{ const id=store.get('focus',0); if(id){ const go=()=>RIDX?focusNetwork(id,{keepView:true}):setTimeout(go,300); go(); } });
window.focusNetwork=focusNetwork;

/* ---------- riding networks: shaded footprints for the zoomed-out map ---------- */
const NPAL=['#c8323e','#00798c','#d99a1e','#2f5fa8','#7a4aa0','#1f9a7a','#e2622f','#8a5a3c','#c2477f','#4a7d2a'];
let netAreasP=null;
function setNetAreas(){
  const on=$('#lNet').checked;
  if(on && !netAreasP){
    netAreasP=fetch('data/network_areas.geojson').then(r=>r.json()).then(d=>{
      const col=['to-color',['at',['%',['get','id'],NPAL.length],['literal',NPAL]]];
      map.addSource('netareas',{type:'geojson',data:d});
      const before=map.getLayer('routes-fsclosed')?'routes-fsclosed':undefined;
      map.addLayer({id:'net-area',type:'fill',source:'netareas',filter:['!',['has','lbl']],maxzoom:11,paint:{'fill-color':col,'fill-opacity':['interpolate',['linear'],['zoom'],5,0.42,8,0.32,10.5,0]}},before);
      map.addLayer({id:'net-edge',type:'line',source:'netareas',filter:['!',['has','lbl']],maxzoom:11,paint:{'line-color':col,'line-width':1.4,'line-opacity':['interpolate',['linear'],['zoom'],5,0.9,10.5,0]}},before);
      map.addLayer({id:'net-label',type:'symbol',source:'netareas',filter:['has','lbl'],minzoom:5,maxzoom:10.5,
        layout:{'text-field':['get','t'],'text-font':['Open Sans Semibold'],'text-size':['interpolate',['linear'],['zoom'],5,['case',['>=',['get','mi'],500],12,10],9,13],'text-max-width':10,'text-padding':4,
          'symbol-sort-key':['-',0,['get','mi']]},
        paint:{'text-color':'#fff','text-halo-color':col,'text-halo-width':2.2,'text-opacity':['interpolate',['linear'],['zoom'],5,['case',['>=',['get','mi'],250],1,0],6.5,['case',['>=',['get','mi'],100],1,0],8,1]}});
    }).catch(()=>{ netAreasP=null; toast('Network areas need a connection once.'); });
  }
  (netAreasP||Promise.resolve()).then(()=>{ for(const l of ['net-area','net-edge','net-label']) if(map.getLayer(l)) map.setLayoutProperty(l,'visibility',on?'visible':'none'); });
}
async function showNetCard(id){
  try{ await loadNets(); }catch(e){ return; }
  const n=NETS.byId[id]; if(!n) return; closeCard();
  $('#cKind').textContent='Riding network'; $('#cKind').style.setProperty('--k','#2b8a3e');
  $('#cName').textContent=`#${n.id} ${n.n}`; const t=$('#cToday'); t.textContent=`${n.mi.toLocaleString()} mi of legal routes, all connected`; t.className='today open';
  $('#cDesc').textContent='You can ride anywhere in this network without using a road closed to SxS. Routes join only where they touch, or cross a road at the same intersection.';
  const box=$('#cSheets'); box.innerHTML=''; const dl=document.createElement('dl'); dl.className='pinfo';
  const add=(k,v)=>{ if(v){ dl.appendChild(el('dt','',k)); dl.appendChild(el('dd','',v)); } };
  add('Managed by',Object.entries(n.mg||{}).map(([k,v])=>`${k} ${v.toLocaleString()} mi`).join(', ')); add('Counties',n.co); add('Seasonal',n.s?`${n.s} mi open part of the year`:'none');
  box.appendChild(dl);
  try{ const d=await loadLinks(); const ls=d.features.filter(x=>x.properties.a===n.id||x.properties.b===n.id).sort((x,y)=>x.properties.m-y.properties.m).slice(0,6);
    if(ls.length){ box.appendChild(el('div','small','Almost connects to (not counted):'));
      const ul=document.createElement('ul'); ul.className='nlinks';
      for(const x of ls){ const q=x.properties, o=NETS.byId[q.a===n.id?q.b:q.a]; const li=document.createElement('li');
        li.textContent=`${o?'#'+o.id+' '+o.n+' ('+o.mi.toLocaleString()+' mi)':'#'+(q.a===n.id?q.b:q.a)} – ${q.k==='gap'?fmtLen(q.m)+' gap, no mapped road':fmtLen(q.m)+' on '+q.r+' ('+LKIND[q.k]+')'}`; ul.appendChild(li); }
      box.appendChild(ul); } }catch(e){}
  const row=el('div','row'); const f=el('button','btn','Focus on this network'); f.onclick=()=>focusNetwork(n.id); row.appendChild(f);
  const z=el('button','btn ghost','Zoom to it'); z.onclick=()=>{ closeCard(); map.fitBounds([[n.b[0],n.b[1]],[n.b[2],n.b[3]]],{padding:60,maxZoom:12}); }; row.appendChild(z);
  box.appendChild(row); $('#cSrc').textContent='Built from Forest Service MVUM, BLM route designations and county ATV ordinances. Check posted signs and closures.';
  $('#card').classList.remove('hidden');
}
onReady(()=>setTimeout(()=>{ if($('#lNet').checked){ setNetAreas(); setLinks(); } },1200));

/* ---------- near-links between networks: where two networks almost meet, and what's in the way ---------- */
const LKIND={nosxs:'highway-legal-only road',hwy:'state highway',paved:'paved FS road, SxS not confirmed',check:'FS passenger-car road, SxS not confirmed',closed:'closed FS road',private:'private road',blmprivate:'BLM road on private land',gap:'no mapped road'};
let linksP=null, LINKS=null;
const RVCOL=['case',['==',['feature-state','rv'],'y'],'#18b84a',['==',['feature-state','rv'],'n'],'#8b8f94',['==',['get','rv'],'y'],'#18b84a',['==',['get','rv'],'n'],'#8b8f94','#ff6a13'];
function loadLinks(){
  return linksP||(linksP=fetch('data/network_links.geojson').then(r=>r.json()).then(d=>{
    map.addSource('netlinks',{type:'geojson',data:d,promoteId:'id'}); LINKS=d;
    map.addLayer({id:'net-links',type:'line',source:'netlinks',layout:{'line-cap':'round',visibility:'none'},paint:{'line-color':RVCOL,'line-width':['interpolate',['linear'],['zoom'],7,1.6,13,2.5],'line-dasharray':[1,2],'line-opacity':['interpolate',['linear'],['zoom'],7,0.95,12,0.8,14,0]}});
    map.addLayer({id:'net-links-pt',type:'circle',source:'netlinks',layout:{visibility:'none'},paint:{'circle-radius':['interpolate',['linear'],['zoom'],7,4,13,9],'circle-color':['interpolate',['linear'],['zoom'],12,'rgba(255,255,255,1)',14,'rgba(255,255,255,0)'],'circle-stroke-color':RVCOL,'circle-stroke-width':3}});
    paintReviews(); return d;
  }).catch(e=>{ linksP=null; throw e; }));
}
// links show with the network-areas layer (zoom 7+) and, in focus, the focused network's links at any zoom
async function setLinks(){
  const want=$('#lNet').checked||FOCUS;
  if(!want && !linksP) return;
  try{ await loadLinks(); }catch(e){ return; }
  const fi=FOCUS?['literal',[...FOCUS.ids]]:null, f=FOCUS?['any',['in',['get','a'],fi],['in',['get','b'],fi]]:true;
  for(const id of ['net-links','net-links-pt']){ map.setFilter(id,f===true?null:f); map.setLayoutProperty(id,'visibility',want?'visible':'none'); map.setLayerZoomRange(id,FOCUS?0:7,24); }
  if(map.getLayer('net-links-pt')) map.moveLayer('net-links'), map.moveLayer('net-links-pt');
}
function fmtLen(m){ return m<300?`${Math.round(m*3.281)} ft (${m} m)`:`${(m/1609.34).toFixed(m<1609?2:1)} mi`; }
async function showLinkCard(p){
  try{ await loadNets(); }catch(e){}
  const A=NETS&&NETS.byId[p.a], B=NETS&&NETS.byId[p.b]; closeCard();
  const mine=DEV?REV[p.id]:null, d=mine?mine.d:p.rv, same=p.a===p.b;
  const gap=p.k==='gap'?`${fmtLen(+p.m)} gap – no mapped road`:`${fmtLen(+p.m)} on ${p.r} – ${LKIND[p.k]}`;
  $('#cKind').textContent=d==='y'?'Judged connection':d==='n'?'Judged: no connection':'Near miss – not checked';
  $('#cKind').style.setProperty('--k',d==='y'?'#18b84a':d==='n'?'#8b8f94':'#ff6a13');
  $('#cName').textContent=(same||!A||!B)?(p.k==='gap'?'Gap between two roads':`Along ${p.r}`):`#${A.id} ${A.n} ↔ #${B.id} ${B.n}`;
  const t=$('#cToday'); t.className='today '+(d==='y'?'open':'closed'); t.textContent=gap;
  $('#cDesc').textContent=(d==='y'?'The map treats these roads as connected here, so the riding areas on each side are joined. This is a judgment by the map\'s editor (imagery and riding experience), not something an official map shows – check the ground before you count on it. '
    :d==='n'?'The map\'s editor checked this spot and judged there\'s no legal way through, so the riding areas stay separate here. '
    :'Two riding areas come close here but the official data doesn\'t connect them. Nobody has checked it yet, so the map keeps them separate. ')+(d==='y'?'':p.t);
  const box=$('#cSheets'); box.innerHTML=''; const row=el('div','row');
  for(const N of [A,B]) if(N && (!FOCUS||FOCUS.id!==N.id)){ const b=el('button','btn',`Focus #${N.id} ${N.n}`); b.onclick=()=>focusNetwork(N.id); row.appendChild(b); }
  box.appendChild(row);
  if(DEV){ await loadSug(); } const sg=DEV&&SUG[p.id]; if(sg) box.appendChild(el('div','small',`Claude (imagery): ${SUGL[sg.s][0]}. ${sg.t}`));
  const rr=el('div','row');
  const yb=el('button','btn'+(mine&&mine.d==='y'?'':' ghost'),'✓ Connects'), nb=el('button','btn'+(mine&&mine.d==='n'?'':' ghost'),'✗ Doesn\'t connect'), rv=el('button','btn ghost','Review all near-misses');
  yb.onclick=()=>{ decide(p.id,'y'); showLinkCard(p); }; nb.onclick=()=>{ decide(p.id,'n'); showLinkCard(p); }; rv.onclick=()=>startReview(p.id);
  rr.append(yb,nb,rv); if(DEV) box.appendChild(rr);
  if(DEV&&mine) box.appendChild(el('div','small',`Your review: ${mine.d==='y'?'connects':'doesn\'t connect'}${mine.r?' – '+mine.r:''}${mine.note?' – “'+mine.note+'”':''}`));
  $('#cSrc').textContent=d?'Judged connections are shown as dotted lines: green = connected, gray = not connected.':'Networks only join where legal routes touch or cross a road at the same spot.';
  $('#card').classList.remove('hidden');
}

/* ---------- near-miss review: mark each link as connecting or not; approved links join networks ---------- */
let REV=store.get('linkrev',{}), RVL=[], RVI=0, RVPENDING=null, SUG={}, sugP=null;
const SUGL={y:['Road visible – likely connects','y','Road visible in imagery'],c:['Straight road crossing – likely connects','y','OK to cross here'],n:['Nothing visible – likely doesn\'t connect','n','Really not connected'],l:['Joined only by a road outside the legal network – your call',null,null],u:['Can\'t tell from imagery',null,null]};
function loadSug(){ return sugP||(sugP=fetch('data/link_suggest.json').then(r=>r.ok?r.json():{}).then(d=>SUG=d).catch(()=>({}))); }
const SORD={y:0,c:1,n:2,l:3,u:4};
const RVR={y:['Roads meet – map is a little off','OK to cross here','That road is open to SxS','Other'],n:['Really not connected','Gated or closed','Private / no access','Other']};
function saveRev(){ store.set('linkrev',REV); revCount(); }
function revCount(){ if(!LINKS){ const e=$('#rvCount'); if(e) e.textContent=''; if(map.isStyleLoaded()) loadLinks().then(()=>revCount()).catch(()=>{}); return; }
  const open=LINKS?LINKS.features.filter(f=>!f.properties.rv):[], n=open.filter(f=>REV[f.properties.id]).length, t=open.length||358; const e=$('#rvCount'); if(e) e.textContent=`${n} of ${t} reviewed`+(n?` · ${Object.values(REV).filter(r=>r.d==='y').length} connect`:''); }
function paintReviews(){ if(!map.getSource('netlinks')||!LINKS) return; for(const f of LINKS.features){ const r=REV[f.properties.id]; map.setFeatureState({source:'netlinks',id:f.properties.id},{rv:r?r.d:null}); } revCount(); }
function decide(id,d,reason,note){
  const f=LINKS&&LINKS.features.find(x=>x.properties.id===id); if(!f) return; const p=f.properties;
  REV[id]=Object.assign(REV[id]&&REV[id].d===d?REV[id]:{}, {d,m:p.m,k:p.k,r0:p.r,g:f.geometry.coordinates,t:Date.now()});
  if(reason!==undefined) REV[id].r=reason; if(note!==undefined) REV[id].note=note;
  saveRev(); paintReviews();
}
// networks joined by your approved links (and by reviews already built into the data)
function groupNet(id){
  const par={}, find=x=>{ while(par[x]!==undefined && par[x]!==x) x=par[x]; return x; };
  const byId={}; for(const f of (LINKS?LINKS.features:[])) byId[f.properties.id]=f.properties;
  for(const [lid,r] of Object.entries(REV)){ const q=byId[lid]; if(r.d==='y' && q && !q.rv && q.a && q.b){ const a=find(q.a), b=find(q.b); if(a!==b) par[a]=b; } }
  const root=find(id), ids=new Set(); for(const n of NETS.big) if(find(n.id)===root) ids.add(n.id); ids.add(id);
  const base=NETS.byId[id], g=Object.assign({},base,{ids,id});
  if(ids.size>1){ const ms=[...ids].map(i=>NETS.byId[i]).filter(Boolean);
    g.mi=ms.reduce((t,x)=>t+x.mi,0); g.s=ms.reduce((t,x)=>t+(x.s||0),0); g.t=[...new Set(ms.flatMap(x=>x.t))]; g.q=[...new Set(ms.flatMap(x=>x.q||[]))];
    g.b=[Math.min(...ms.map(x=>x.b[0])),Math.min(...ms.map(x=>x.b[1])),Math.max(...ms.map(x=>x.b[2])),Math.max(...ms.map(x=>x.b[3]))];
    g.m=[...new Set(ms.flatMap(x=>x.m.split(' · ')))].slice(0,3).join(' · '); }
  return g;
}
async function startReview(fromId){
  try{ await loadNets(); await loadLinks(); await loadSug(); }catch(e){ toast('Near-misses need a connection once.'); return; }
  const pf=$('#rvOrder').value==='picks', so=p=>{ const g=SUG[p.id]; return g?SORD[g.s]:5; };
  RVL=LINKS.features.filter(f=>!f.properties.rv).sort((x,y)=>pf?(so(x.properties)-so(y.properties))||(x.properties.m-y.properties.m):x.properties.m-y.properties.m);
  // resume right after the last one you looked at; skipped ones come back once you reach the end
  let last=null; try{ last=localStorage.getItem('rvLast'); }catch(e){}
  const li=last?RVL.findIndex(f=>f.properties.id===last):-1, open=i=>!REV[RVL[i].properties.id];
  let start=-1; for(let i=Math.max(0,li); i<RVL.length; i++) if(open(i)){ start=i; break; }
  if(start<0) for(let i=0; i<RVL.length; i++) if(open(i)){ start=i; break; }
  RVI=fromId? Math.max(0,RVL.findIndex(f=>f.properties.id===fromId)) : Math.max(0,start);
  if(FOCUS) exitFocus();
  closeCard(); $('#menu').classList.add('hidden'); document.body.classList.add('reviewing'); $('#rvSug').innerHTML='';
  for(const id of ['net-links','net-links-pt']) map.setLayoutProperty(id,'visibility','none');
  if(!map.getLayer('rev-a')){
    const w=['interpolate',['linear'],['zoom'],10,8,16,16];
    map.addLayer({id:'rev-a',type:'line',source:'routes',filter:['==',['get','nw'],-1],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#18b84a','line-width':w,'line-opacity':0.55}},'routes-halo');
    map.addLayer({id:'rev-b',type:'line',source:'routes',filter:['==',['get','nw'],-1],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#c03cff','line-width':w,'line-opacity':0.55}},'routes-halo');
    map.addSource('rev-ends',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    map.addLayer({id:'rev-ends',type:'circle',source:'rev-ends',paint:{'circle-radius':['interpolate',['linear'],['zoom'],10,9,16,18],'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#ffe600','circle-stroke-width':2.5}});
  }
  placeReview(); revShow();
}
function revShow(){
  RVPENDING=null; $('#rvReasons').innerHTML=''; $('#rvNote').value=''; $('#rvStep2').hidden=true;
  if(RVI>=RVL.length){ const k=RVL.findIndex(x=>!REV[x.properties.id]); if(k>=0) RVI=k; }
  const f=RVL[RVI]; if(!f){ $('#rvTitle').textContent='All done 🎉'; return; }
  const p=f.properties, A=NETS.byId[p.a], B=NETS.byId[p.b], mine=REV[p.id];
  try{ localStorage.setItem('rvLast',p.id); }catch(e){}
  const done=RVL.filter(x=>REV[x.properties.id]).length, skipped=RVL.slice(0,RVI).filter(x=>!REV[x.properties.id]).length;
  $('#rvPos').textContent=`${RVI+1} of ${RVL.length} · ${done} reviewed`+(skipped?` · ${skipped} skipped earlier`:'');
  $('#rvTitle').textContent=p.k==='gap'?`${fmtLen(p.m)} gap – no mapped road`:`${fmtLen(p.m)} on ${p.r} – ${LKIND[p.k]}`;
  $('#rvNets').innerHTML='';
  const sa=el('span','rva',A?`#${A.id} ${A.n} (${A.mi.toLocaleString()} mi)`:'#'+p.a), sb=el('span','rvb',B?`#${B.id} ${B.n} (${B.mi.toLocaleString()} mi)`:'#'+p.b);
  $('#rvNets').append(sa,document.createTextNode(' ↔ '),sb);
  $('#rvMine').textContent=mine?`Your review: ${mine.d==='y'?'connects':'doesn\'t connect'}${mine.r?' – '+mine.r:''}`:'';
  const g=SUG[p.id], sb2=$('#rvSug'); sb2.innerHTML='';
  if(g){ const L=SUGL[g.s]; sb2.appendChild(el('div','rvs '+g.s,`Claude (imagery): ${L[0]}`)); sb2.appendChild(el('div','small',g.t));
    if(L[1] && !mine){ const ag=el('button','chip '+(L[1]==='y'?'yes':'no'),'Agree ✓'); ag.onclick=()=>{ decide(p.id,L[1],L[2]); RVI=Math.min(RVL.length,RVI+1); revShow(); }; sb2.appendChild(ag); } }
  map.setFilter('rev-a',['==',['get','nw'],p.a]); map.setFilter('rev-b',['==',['get','nw'],p.b]);
  const e2=p.e?(typeof p.e==='string'?JSON.parse(p.e):p.e):[f.geometry.coordinates[0],f.geometry.coordinates.at(-1)];
  map.getSource('rev-ends').setData({type:'FeatureCollection',features:e2.map(c=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:c}}))});
  const c=f.geometry.coordinates, xs=c.map(q=>q[0]), ys=c.map(q=>q[1]), pad=0.004;
  const cam=map.cameraForBounds([[Math.min(...xs)-pad,Math.min(...ys)-pad],[Math.max(...xs)+pad,Math.max(...ys)+pad]],{padding:{top:220,bottom:40,left:30,right:30},maxZoom:16});
  if(cam) map.jumpTo(cam);
}
function revPick(d){
  const f=RVL[RVI]; if(!f) return; RVPENDING=d; decide(f.properties.id,d);
  $('#rvReasons').innerHTML=''; for(const r of RVR[d]){ const b=el('button','chip',r); b.onclick=()=>{ decide(f.properties.id,d,r,$('#rvNote').value.trim()||undefined); revNext(); }; $('#rvReasons').appendChild(b); }
  $('#rvStep2').hidden=false; $('#rvMine').textContent=d==='y'?'Marked: connects – why? (optional)':'Marked: doesn\'t connect – why? (optional)';
}
function revNext(){ const f=RVL[RVI]; if(f&&RVPENDING){ const n=$('#rvNote').value.trim(); if(n) decide(f.properties.id,RVPENDING,undefined,n); } RVI=Math.min(RVL.length,RVI+1); revShow(); }
function exitReview(){
  document.body.classList.remove('reviewing'); for(const id of ['rev-a','rev-b']) map.getLayer(id)&&map.setFilter(id,['==',['get','nw'],-1]);
  map.getSource('rev-ends')&&map.getSource('rev-ends').setData({type:'FeatureCollection',features:[]}); setLinks();
}
function placeReview(){ $('#review').style.top=($('#bar').getBoundingClientRect().bottom+6)+'px'; }
addEventListener('resize',placeReview);
$('#rvYes').onclick=()=>revPick('y'); $('#rvNo').onclick=()=>revPick('n');
$('#rvSkip').onclick=()=>{ RVI=Math.min(RVL.length,RVI+1); revShow(); };
$('#rvPrev').onclick=()=>{ RVI=Math.max(0,RVI-1); revShow(); };
$('#rvNext').onclick=revNext; $('#rvX').onclick=exitReview;
$('#rvStart').onclick=()=>startReview();
$('#rvOrder').onchange=()=>{ try{ localStorage.setItem('rvOrder',$('#rvOrder').value); }catch(e){} };
try{ const o=localStorage.getItem('rvOrder'); if(o) $('#rvOrder').value=o; }catch(e){}
// send reviews back (share sheet → attach to Claude, or copy)
function revExport(){
  const out={}; for(const [k,v] of Object.entries(REV)) out[k]=v;
  return JSON.stringify({app:'oregon-sxs-routes',kind:'link_reviews',at:new Date().toISOString(),reviews:out});
}
$('#rvSend').onclick=async()=>{
  const n=Object.keys(REV).length; if(!n){ toast('No reviews yet.'); return; }
  const txt=revExport(), file=new File([txt],`sxs-link-reviews-${n}.json`,{type:'application/json'});
  try{ if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:'SxS near-miss reviews'}); return; } }catch(e){ if(e.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(txt); toast(`Copied ${n} reviews – paste them to Claude.`); }
  catch(e){ const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=file.name; a.click(); }
};
$('#rvClear').onclick=()=>{ if(!confirm('Clear all your near-miss reviews on this phone?')) return; REV={}; saveRev(); paintReviews(); };
setTimeout(revCount,1500);

/* ---------- offline storage: see and clear cached map tiles ---------- */
async function storageInfo(){
  const out=[];
  for(const [name,label] of [['map-tiles','Saved map tiles'],['tiles-recent','Recently viewed tiles'],['mvum-pdfs','Saved official maps & data']]){
    try{ const n=(await (await caches.open(name)).keys()).length; out.push(`${label}: ${n.toLocaleString()}`); }catch(e){}
  }
  try{ const e=await navigator.storage.estimate(); out.push(`Using ${(e.usage/1e6).toFixed(0)} MB`); }catch(e){}
  $('#stInfo').textContent=out.join(' · ');
}
$('#stShow').onclick=storageInfo;
$('#stClear').onclick=async()=>{ if(!confirm('Delete all cached map tiles (saved and recently viewed)? Routes and official maps stay. You can save areas offline again.')) return;
  await caches.delete('map-tiles'); await caches.delete('tiles-recent'); storageInfo(); toast('Map tile cache cleared'); };
/* ---------- route planner ----------
   Auto legs follow legal routes inside one riding network (data/graph/g/<network>.json, built by
   zones/graph.py from the same joins as the network map). Manual legs are straight lines.
   Waypoints can be dragged; the plan survives a reload and saves as a track or a GPX file. */
const GLEGAL=new Set(['ride','seasonal','wide','nomvum','county']);
const GKIND={1:'verify',2:'crossing',3:'approved link'};
let GIDXP=null, GIDXC={big:0}; const GRAPHS=new Map();
function gidx(){ return GIDXP||(GIDXP=fetch('data/graph/index.json').then(r=>r.json()).then(d=>(GIDXC=d)).catch(e=>{ GIDXP=null; throw e; })); }
function graphUrl(r,ix){ return r<=ix.big?`data/graph/g/${r}.json`:`data/graph/g/s${Math.floor(r/1000)}.json`; }
async function graphFor(r){
  if(GRAPHS.has(r)){ const g=GRAPHS.get(r); GRAPHS.delete(r); GRAPHS.set(r,g); return g; }
  const ix=await gidx(); const p=fetch(graphUrl(r,ix)).then(x=>{ if(!x.ok) throw new Error('graph '+x.status); return x.json(); }).then(d=>buildGraph(d[String(r)]));
  GRAPHS.set(r,p); p.catch(()=>GRAPHS.delete(r));
  while(GRAPHS.size>3) GRAPHS.delete(GRAPHS.keys().next().value);   // the biggest networks are a few MB each
  return p;
}
function buildGraph(g){
  const nN=g.n.length/2, X=new Float64Array(nN), Y=new Float64Array(nN);
  for(let i=0;i<nN;i++){ X[i]=g.n[2*i]/1e5; Y[i]=g.n[2*i+1]/1e5; }
  const nE=g.e.length, U=new Int32Array(nE), V=new Int32Array(nE), A=new Int32Array(nE), M=new Float64Array(nE), OFF=new Int32Array(nE+1);
  let tot=0; for(const e of g.e) tot+=2+(e[4]?e[4].length/2:0);
  const CO=new Float64Array(tot*2); let k=0;
  g.e.forEach((e,i)=>{ U[i]=e[0]; V[i]=e[1]; A[i]=e[2]; M[i]=Math.max(e[3],0.5); OFF[i]=k/2;
    let x=g.n[2*e[0]], y=g.n[2*e[0]+1]; CO[k++]=x/1e5; CO[k++]=y/1e5;
    const d=e[4]||[]; for(let j=0;j<d.length;j+=2){ x+=d[j]; y+=d[j+1]; CO[k++]=x/1e5; CO[k++]=y/1e5; }
    CO[k++]=X[e[1]]; CO[k++]=Y[e[1]]; });
  OFF[nE]=k/2;
  // adjacency (CSR)
  const deg=new Int32Array(nN+1); for(let i=0;i<nE;i++){ deg[U[i]+1]++; deg[V[i]+1]++; }
  for(let i=0;i<nN;i++) deg[i+1]+=deg[i];
  const ADJ=new Int32Array(nE*2), fill=deg.slice(0,nN);
  for(let i=0;i<nE;i++){ ADJ[fill[U[i]]++]=i; ADJ[fill[V[i]]++]=i; }
  // grid of edge segments for snapping (0.005° cells, about 400 x 550 m)
  const CELL=0.005, GRID=new Map();
  for(let i=0;i<nE;i++) for(let j=OFF[i];j<OFF[i+1]-1;j++){
    const x0=Math.floor(Math.min(CO[2*j],CO[2*j+2])/CELL), x1=Math.floor(Math.max(CO[2*j],CO[2*j+2])/CELL);
    const y0=Math.floor(Math.min(CO[2*j+1],CO[2*j+3])/CELL), y1=Math.floor(Math.max(CO[2*j+1],CO[2*j+3])/CELL);
    for(let cx=x0;cx<=x1;cx++) for(let cy=y0;cy<=y1;cy++){ const key=cx*100000+cy; let a=GRID.get(key); if(!a) GRID.set(key,a=[]); if(a[a.length-1]!==i) a.push(i); } }
  const attrs=g.a.map(a=>{ const [n,c,open,closed,kind]=a; const st=c==='seasonal'?status({c,open,closed}):c;
    return {n,c,kind,closedToday:st==='closed',f:kind===1?1.6:kind===3?1.3:c==='nomvum'||c==='wide'?1.15:1}; });
  return {nN,nE,X,Y,U,V,A,M,OFF,CO,deg,ADJ,GRID,CELL,attrs};
}
const KX=lat=>111320*Math.cos(lat*Math.PI/180), KY=110540;
// nearest point of the graph to lon/lat within maxm: {e, s (distance along edge from U, metres), pt, d}
function gsnap(G,lon,lat,maxm=400){
  const kx=KX(lat), r=Math.ceil(maxm/(G.CELL*KY))+1, cx=Math.floor(lon/G.CELL), cy=Math.floor(lat/G.CELL);
  let best=null, seen=new Set();
  for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++){ const a=G.GRID.get((cx+dx)*100000+cy+dy); if(!a) continue;
    for(const e of a){ if(seen.has(e)) continue; seen.add(e);
      let along=0; const o0=G.OFF[e], o1=G.OFF[e+1];
      const lens=[]; let ls=0; for(let j=o0;j<o1-1;j++){ const l=Math.hypot((G.CO[2*j+2]-G.CO[2*j])*kx,(G.CO[2*j+3]-G.CO[2*j+1])*KY); lens.push(l); ls+=l; }
      for(let j=o0;j<o1-1;j++){ const ax=G.CO[2*j],ay=G.CO[2*j+1],bx=G.CO[2*j+2],by=G.CO[2*j+3];
        const vx=(bx-ax)*kx, vy=(by-ay)*KY, wx=(lon-ax)*kx, wy=(lat-ay)*KY, L2=vx*vx+vy*vy;
        const t=L2?Math.max(0,Math.min(1,(vx*wx+vy*wy)/L2)):0, d=Math.hypot(wx-vx*t,wy-vy*t), l=lens[j-o0];
        if(d<=maxm && (!best||d<best.d)) best={e,d,pt:[ax+(bx-ax)*t,ay+(by-ay)*t],s:ls?(along+l*t)/ls*G.M[e]:0};
        along+=l; } } }
  return best;
}
// part of edge e between distances s0 and s1 (metres from U; s1 < s0 walks it backwards)
function gsub(G,e,s0,s1){
  const o0=G.OFF[e], o1=G.OFF[e+1], kx=KX(G.CO[2*o0+1]), cum=[0];
  for(let j=o0;j<o1-1;j++) cum.push(cum[cum.length-1]+Math.hypot((G.CO[2*j+2]-G.CO[2*j])*kx,(G.CO[2*j+3]-G.CO[2*j+1])*KY));
  const Ls=cum[cum.length-1]||1, sc=Ls/G.M[e];
  const at=s=>{ s=Math.max(0,Math.min(Ls,s*sc)); let j=1; while(j<cum.length-1 && cum[j]<s) j++; const t=(s-cum[j-1])/((cum[j]-cum[j-1])||1), a=o0+j-1;
    return [G.CO[2*a]+(G.CO[2*a+2]-G.CO[2*a])*t, G.CO[2*a+1]+(G.CO[2*a+3]-G.CO[2*a+1])*t]; };
  const lo=Math.min(s0,s1)*sc, hi=Math.max(s0,s1)*sc, out=[at(Math.min(s0,s1))];
  for(let j=1;j<cum.length-1;j++) if(cum[j]>lo && cum[j]<hi) out.push([G.CO[2*(o0+j)],G.CO[2*(o0+j)+1]]);
  out.push(at(Math.max(s0,s1)));
  return s1<s0?out.reverse():out;
}
function gedge(G,e,fwd){ const o=[]; for(let j=G.OFF[e];j<G.OFF[e+1];j++) o.push([G.CO[2*j],G.CO[2*j+1]]); return fwd?o:o.reverse(); }
// A* between two snapped points; edges closed today are skipped unless allowClosed
function groute(G,a,b,allowClosed){
  const N=G.nN, S=N, T=N+1, g=new Float64Array(N+2).fill(Infinity), pe=new Int32Array(N+2).fill(-1), pn=new Int32Array(N+2).fill(-1), done=new Uint8Array(N+2);
  const bx=b.pt[0], by=b.pt[1], kx=KX(by), h=i=>i===T?0:Math.hypot((G.X[i]-bx)*kx,(G.Y[i]-by)*KY);
  const heap=[]; const push=(i,f)=>{ heap.push([f,i]); let c=heap.length-1; while(c>0){ const p=(c-1)>>1; if(heap[p][0]<=heap[c][0]) break; [heap[p],heap[c]]=[heap[c],heap[p]]; c=p; } };
  const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let c=0; for(;;){ const l=2*c+1, r=l+1; let m=c; if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(r<heap.length&&heap[r][0]<heap[m][0]) m=r; if(m===c) break; [heap[m],heap[c]]=[heap[c],heap[m]]; c=m; } } return top; };
  const blocked=e=>!allowClosed && G.attrs[G.A[e]].closedToday;
  const fa=G.attrs[G.A[a.e]].f, fb=G.attrs[G.A[b.e]].f;
  const relax=(i,c,from,edge)=>{ if(c<g[i]){ g[i]=c; pn[i]=from; pe[i]=edge; push(i,c+h(i)); } };
  relax(G.U[a.e],fa*a.s,S,a.e); relax(G.V[a.e],fa*(G.M[a.e]-a.s),S,a.e);
  if(a.e===b.e) relax(T,fa*Math.abs(a.s-b.s),S,-2);
  const tU=G.U[b.e], tV=G.V[b.e];
  while(heap.length){
    const [,x]=pop(); if(done[x]) continue; done[x]=1; if(x===T) break;
    if(x===tU) relax(T,g[x]+fb*b.s,x,b.e); if(x===tV) relax(T,g[x]+fb*(G.M[b.e]-b.s),x,b.e);
    for(let k=G.deg[x];k<G.deg[x+1];k++){ const e=G.ADJ[k]; if(blocked(e)) continue; const y=G.U[e]===x?G.V[e]:G.U[e]; if(done[y]) continue;
      relax(y,g[x]+G.attrs[G.A[e]].f*G.M[e],x,e); } }
  if(!isFinite(g[T])) return null;
  // walk back: T <- ... <- S
  const steps=[]; let x=T; while(x!==S){ steps.push([pn[x],x,pe[x]]); x=pn[x]; } steps.reverse();
  const coords=[], parts=[]; const add=(cs,e,m)=>{ for(const c of cs){ const l=coords[coords.length-1]; if(!l||l[0]!==c[0]||l[1]!==c[1]) coords.push(c); } const at=G.attrs[G.A[e]]; const lp=parts[parts.length-1]; if(lp&&lp.at===at) lp.m+=m; else parts.push({at,m}); };
  for(const [from,to,e] of steps){
    if(e===-2){ add(gsub(G,a.e,a.s,b.s),a.e,Math.abs(a.s-b.s)); continue; }
    if(from===S){ const toU=to===G.U[e]; add(gsub(G,e,a.s,toU?0:G.M[e]),e,toU?a.s:G.M[e]-a.s); continue; }
    if(to===T){ const fromU=from===G.U[e]; add(gsub(G,e,fromU?0:G.M[e],b.s),e,fromU?b.s:G.M[e]-b.s); continue; }
    add(gedge(G,e,G.U[e]===from),e,G.M[e]);
  }
  return {coords,parts,m:parts.reduce((s,p)=>s+p.m,0)};
}
// the riding network under a tap: nearest legal route among those drawn / loaded
function netAt(ll,px=30){
  const p=map.project(ll), q=map.queryRenderedFeatures([[p.x-px,p.y-px],[p.x+px,p.y+px]],{layers:['routes']}).filter(f=>GLEGAL.has(f.properties.c)&&f.properties.nw);
  const kx=KX(ll.lat); let best=null;
  const scan=fs=>{ for(const f of fs){ const cs=f.geometry.type==='LineString'?f.geometry.coordinates:[].concat(...f.geometry.coordinates);
    for(let i=0;i<cs.length-1;i++){ const ax=cs[i][0],ay=cs[i][1],vx=(cs[i+1][0]-ax)*kx,vy=(cs[i+1][1]-ay)*KY,wx=(ll.lng-ax)*kx,wy=(ll.lat-ay)*KY,L2=vx*vx+vy*vy,t=L2?Math.max(0,Math.min(1,(vx*wx+vy*wy)/L2)):0,d=Math.hypot(wx-vx*t,wy-vy*t);
      if(!best||d<best.d) best={d,nw:+f.properties.nw}; } } };
  scan(q);
  if(!best && routes){ const pad=0.006; scan(routes.features.filter(f=>GLEGAL.has(f.properties.c)&&f.properties.nw&&f.geometry.coordinates.some(c=>Math.abs(c[0]-ll.lng)<pad&&Math.abs(c[1]-ll.lat)<pad))); }
  return best && best.d<500 ? best.nw : null;
}
const PLAN={on:false, mode:store0('planMode','auto'), wps:[], legs:[], speed:store0('planSpeed',15), sel:-1, seq:0};
function planSave(){ store.set('plan',{wps:PLAN.wps.map(w=>({ll:w.ll,nw:w.nw,mode:w.mode}))}); }
function wpEl(i){ const d=document.createElement('div'); d.className='wpt'; return d; }
function planMarkers(){
  PLAN.wps.forEach((w,i)=>{ if(!w.mk){ const el=wpEl(); w.mk=new maplibregl.Marker({element:el,draggable:true}).setLngLat(w.ll).addTo(map);
      el.addEventListener('click',ev=>{ ev.stopPropagation(); PLAN.sel=PLAN.wps.indexOf(w); planRender(); });
      w.mk.on('dragend',()=>{ const ll=w.mk.getLngLat(); planPlace(w,ll).then(()=>planLegs([PLAN.wps.indexOf(w)])); }); }
    const el=w.mk.getElement(); el.style.display=PLAN.on?'':'none'; el.textContent=i===0?'S':i===PLAN.wps.length-1&&i>0?'⚑':String(i); el.classList.toggle('sel',i===PLAN.sel); el.classList.toggle('start',i===0); });
}
async function planPlace(w,ll){   // snap an auto waypoint onto the nearest legal route
  w.ll=[ll.lng,ll.lat]; w.nw=null;
  if(w.mode==='auto'){ const nw=netAt(ll);
    if(nw){ try{ const G=await graphFor(nw), s=gsnap(G,ll.lng,ll.lat,400); if(s){ w.nw=nw; w.ll=s.pt; } }catch(e){ toast('Route data unavailable offline for this area – save it offline first',4000); } } }
  if(w.mk) w.mk.setLngLat(w.ll);
}
async function legFor(a,b){
  const straight=k=>({coords:[a.ll,b.ll],parts:[],m:dist(a.ll,b.ll),k});
  if(b.mode!=='auto') return straight('manual');
  for(const nw of [...new Set([b.nw,a.nw].filter(Boolean))]){
    let G; try{ G=await graphFor(nw); }catch(e){ continue; }
    const sa=gsnap(G,a.ll[0],a.ll[1],400), sb=gsnap(G,b.ll[0],b.ll[1],400); if(!sa||!sb) continue;
    let r=groute(G,sa,sb,!todayOn), closed=false;
    if(!r && todayOn){ r=groute(G,sa,sb,true); closed=!!r; }
    if(r){ r.k='auto'; r.closed=closed; return r; }
  }
  return straight('nolegal');
}
function dist(p,q){ const kx=KX((p[1]+q[1])/2); return Math.hypot((q[0]-p[0])*kx,(q[1]-p[1])*KY); }
async function planLegs(which){   // recompute the legs ending at these waypoints (all if omitted)
  const seq=++PLAN.seq; PLAN.saved=false; PLAN.legs.length=Math.max(0,PLAN.wps.length-1);
  const ks=which?[...new Set(which.flatMap(k=>[k,k+1]))].filter(k=>k>=1&&k<PLAN.wps.length):PLAN.wps.map((_,k)=>k).slice(1);
  $('#plMeta').textContent='Routing…';
  for(const k of ks){ const r=await legFor(PLAN.wps[k-1],PLAN.wps[k]); if(seq!==PLAN.seq) return; PLAN.legs[k-1]=r; planDraw(); }
  planSave(); planRender();
}
function planDraw(){
  const fs=[]; PLAN.legs.forEach((l,i)=>{ if(l) fs.push({type:'Feature',properties:{k:l.k,i},geometry:{type:'LineString',coordinates:l.coords}}); });
  const s=map.getSource('plan'); if(s) s.setData({type:'FeatureCollection',features:fs});
}
function planEnsureLayers(){
  if(map.getSource('plan')) return;
  map.addSource('plan',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'plan-halo',type:'line',source:'plan',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],8,5,14,10]}});
  map.addLayer({id:'plan-line',type:'line',source:'plan',filter:['==',['get','k'],'auto'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ff1f8f','line-width':['interpolate',['linear'],['zoom'],8,3,14,6]}});
  map.addLayer({id:'plan-dash',type:'line',source:'plan',filter:['!=',['get','k'],'auto'],layout:{'line-join':'round'},paint:{'line-color':['match',['get','k'],'nolegal','#e0201b','#6b2bd9'],'line-width':['interpolate',['linear'],['zoom'],8,3,14,6],'line-dasharray':[2,1.2]}});
  for(const id of ['plan-halo','plan-line','plan-dash']) map.moveLayer(id);
}
const fmtMi=m=>(m/1609.34).toFixed(m<16093?1:0);
function planRender(){
  planMarkers();
  const legs=PLAN.legs.filter(Boolean), tot=legs.reduce((s,l)=>s+l.m,0);
  let manual=0, nolegal=0, closed=0; const warn=new Map();
  for(const l of legs){ if(l.k==='manual') manual+=l.m; if(l.k==='nolegal') nolegal+=l.m; if(l.closed) closed++;
    for(const p of l.parts){ const a=p.at; let why='';
      if(a.kind===1) why=a.c==='blmprivate'?'BLM road through private land – access rights not recorded':'Gravel FS road, no MVUM – SxS use not confirmed';
      else if(a.kind===2) why='crossing – cross at about 90°';
      else if(a.kind===3) why=`link you approved in review${a.c&&a.c!=='gap'?' ('+(LKIND[a.c]||a.c).toLowerCase()+')':''}`;
      else if(a.c==='nomvum') why='no MVUM – open unless gated or signed';
      else if(a.c==='wide') why='trail over 50 in – check MVUM width limit';
      else if(a.closedToday) why='seasonal – closed today';
      if(!why) continue; const k=(a.n||'unnamed road')+'|'+why; warn.set(k,(warn.get(k)||0)+p.m); } }
  const h=tot/1609.34/PLAN.speed;
  $('#plMeta').textContent=PLAN.wps.length<2?(PLAN.wps.length?'Tap the map for the next point':'Tap the map to start'):`${fmtMi(tot)} mi · ${h<1?Math.round(h*60)+' min':Math.floor(h)+' h '+String(Math.round(h%1*60)).padStart(2,'0')+' min'} at ${PLAN.speed} mph`;
  const W=$('#plWarn'); W.innerHTML='';
  const line=(cls,txt)=>W.appendChild(el('div',cls,txt));
  if(nolegal) line('bad',`${fmtMi(nolegal)} mi with no legal connection (red dashes) – those points aren't in the same riding network`);
  if(closed) line('bad',`Uses roads closed today (seasonal) – no open way around`);
  if(manual) line('',`${fmtMi(manual)} mi drawn by hand (purple dashes) – not checked against the routes`);
  for(const [k,m] of [...warn].sort((x,y)=>y[1]-x[1]).slice(0,6)){ const [n,why]=k.split('|'); line('',`${fmtMi(Math.max(m,161))} mi · ${n} – ${why}`); }
  $('#plAuto').classList.toggle('on',PLAN.mode==='auto'); $('#plMan').classList.toggle('on',PLAN.mode!=='auto');
  $('#plDel').hidden=PLAN.sel<0||PLAN.sel>=PLAN.wps.length; if(!$('#plDel').hidden) $('#plDel').textContent=`Remove point ${PLAN.sel===0?'S':PLAN.sel}`;
  for(const b of ['#plUndo','#plClear']) $(b).disabled=!PLAN.wps.length;
  for(const b of ['#plSave','#plGpx','#plLoop']) $(b).disabled=PLAN.wps.length<2;
}
async function planTap(ll){
  const w={mode:PLAN.mode}; PLAN.wps.push(w); PLAN.sel=-1;
  await planPlace(w,ll);
  if(PLAN.mode==='auto' && !w.nw) toast('No legal route here – this point stays where you tapped (red dashes until it connects)',3500);
  planLegs([PLAN.wps.length-1]);
}
function planStart(){
  if(document.body.classList.contains('reviewing')) exitReview();
  closeCard(); for(const k in PANELS) $('#'+k).classList.add('hidden');
  PLAN.on=true; document.body.classList.add('planning'); $('#btnPlan').classList.add('on'); planEnsureLayers();
  if(!PLAN.wps.length){ const s=store.get('plan',null); if(s&&s.wps&&s.wps.length){ PLAN.wps=s.wps.map(w=>({ll:w.ll,nw:w.nw,mode:w.mode||'auto'})); planLegs(); } }
  planShow(true); planRender(); planDraw();
}
function planShow(on){ for(const id of ['plan-halo','plan-line','plan-dash']) if(map.getLayer(id)) map.setLayoutProperty(id,'visibility',on?'visible':'none');
  for(const w of PLAN.wps) if(w.mk) w.mk.getElement().style.display=on?'':'none'; }
// closing the planner hides the draft, so saved routes (and their highlight when tapped) aren't covered by it
function planStop(){ PLAN.on=false; document.body.classList.remove('planning'); $('#btnPlan').classList.remove('on'); planShow(false);
  if(PLAN.wps.length>1 && !PLAN.saved) toast('Draft route kept – tap the route button to keep editing, or Save it to show it on the map',4000); }
function planClearAll(){ for(const w of PLAN.wps) w.mk&&w.mk.remove(); PLAN.wps=[]; PLAN.legs=[]; PLAN.sel=-1; PLAN.seq++; planDraw(); planSave(); planRender(); }
function planRemove(k){ const w=PLAN.wps[k]; w.mk&&w.mk.remove(); PLAN.wps.splice(k,1); PLAN.legs.splice(Math.max(0,k-1),1); PLAN.sel=-1;
  // the leg into the point after the removed one now starts from the one before
  if(k>0 && k<PLAN.wps.length) planLegs([k]); else { PLAN.legs.length=Math.max(0,PLAN.wps.length-1); planDraw(); planSave(); planRender(); } }
function planCoords(){ const out=[]; for(const l of PLAN.legs) if(l) for(const c of l.coords){ const p=out[out.length-1]; if(!p||p[0]!==c[0]||p[1]!==c[1]) out.push([+c[0].toFixed(6),+c[1].toFixed(6)]); } return out; }
function planName(){ const tot=PLAN.legs.filter(Boolean).reduce((s,l)=>s+l.m,0); return `Planned route ${fmtMi(tot)} mi – ${new Date().toLocaleDateString()}`; }
$('#btnPlan').onclick=()=>PLAN.on?planStop():planStart();
$('#plX').onclick=planStop;
$('#plAuto').onclick=()=>{ PLAN.mode='auto'; store.set('planMode','auto'); planRender(); };
$('#plMan').onclick=()=>{ PLAN.mode='manual'; store.set('planMode','manual'); planRender(); };
$('#plUndo').onclick=()=>{ if(PLAN.wps.length) planRemove(PLAN.wps.length-1); };
$('#plClear').onclick=()=>{ if(confirm('Clear this route?')) planClearAll(); };
$('#plDel').onclick=()=>{ if(PLAN.sel>=0) planRemove(PLAN.sel); };
$('#plMe').onclick=()=>{ startGps(); if(!gps){ toast('Waiting for your location… tap again in a moment'); return; }
  const w={mode:PLAN.mode}; PLAN.wps.unshift(w); for(const x of PLAN.wps) x.mk&&x.mk.remove(), x.mk=null; PLAN.legs.unshift(null);
  planPlace(w,{lng:gps[0],lat:gps[1]}).then(()=>planLegs([0])); };
$('#plLoop').onclick=()=>{ const s=PLAN.wps[0]; if(!s) return; PLAN.wps.push({mode:PLAN.mode,ll:s.ll.slice(),nw:s.nw}); planLegs([PLAN.wps.length-1]); };
$('#plSpeed').value=String(PLAN.speed);
$('#plSpeed').onchange=e=>{ PLAN.speed=+e.target.value; store.set('planSpeed',PLAN.speed); planRender(); };
$('#plFit').onclick=()=>{ const cs=planCoords(); if(!cs.length) return; let b=[180,90,-180,-90]; for(const c of cs){ b[0]=Math.min(b[0],c[0]); b[1]=Math.min(b[1],c[1]); b[2]=Math.max(b[2],c[0]); b[3]=Math.max(b[3],c[1]); } map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:{top:$('#plan').getBoundingClientRect().bottom+30,bottom:60,left:40,right:80},maxZoom:15}); };
$('#plSave').onclick=async()=>{
  const n=prompt('Name this route',planName()); if(n===null) return;
  const cs=planCoords(), id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const feats=[{type:'Feature',properties:{n:n||planName()},geometry:{type:'LineString',coordinates:cs}}];
  const t={id,name:n||planName(),file:'Route planner',color:ICOL[IMPORTS.length%ICOL.length],on:true,added:Date.now(),mi:lenMi(feats[0]),lines:1,pts:0,feats};
  await IDB.put(t); IMPORTS.push(t); refreshImports(); raiseImports(); for(const id of ['plan-halo','plan-line','plan-dash']) map.moveLayer(id);
  toast(`Saved “${t.name}” – it's in ☰ › Imported tracks`,3500);
};
$('#plGpx').onclick=async()=>{
  const name=planName(), esc=s=>s.replace(/[<&>"]/g,c=>({'<':'&lt;','&':'&amp;','>':'&gt;','"':'&quot;'}[c]));
  const gpx='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="SxS Routes" xmlns="http://www.topografix.com/GPX/1/1">'+
    PLAN.wps.map((w,i)=>`<wpt lat="${w.ll[1].toFixed(6)}" lon="${w.ll[0].toFixed(6)}"><name>${i===0?'Start':i===PLAN.wps.length-1?'End':'Point '+i}</name></wpt>`).join('')+
    `<trk><name>${esc(name)}</name><trkseg>`+planCoords().map(c=>`<trkpt lat="${c[1]}" lon="${c[0]}"/>`).join('')+'</trkseg></trk></gpx>';
  const file=new File([gpx],name.replace(/[^\w .-]+/g,'-')+'.gpx',{type:'application/gpx+xml'});
  try{ if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:name}); return; } }catch(e){ if(e.name==='AbortError') return; }
  const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
// re-route when "Open today" changes (closed seasonal roads are avoided only while it's on)
$('#btnToday').addEventListener('click',()=>{ if(PLAN.wps.length>1) planLegs(); });
gidx().catch(()=>{});
/* ---------- route colors (legend) ---------- */
document.querySelectorAll('.legend li[data-k]').forEach(li=>{ const k=li.dataset.k, i=li.querySelector('i'), lab=document.createElement('label'), inp=document.createElement('input');
  inp.type='color'; inp.value=COLOR[k]; inp.setAttribute('aria-label','Color for: '+li.textContent.trim()); lab.className='sw'; i.replaceWith(lab); lab.append(i,inp);
  inp.oninput=e=>{ if(SIMPLE&&['open','wide','county','nomvum'].includes(k)) return; COLOR[k]=e.target.value; const s=store.get('colors',{}); s[k]=e.target.value; store.set('colors',s); applyColors(); }; });
$('#simpleCol').checked=SIMPLE;
$('#simpleCol').onchange=e=>{ SIMPLE=e.target.checked; store.set('simpleColors',SIMPLE); applyColors(); };
$('#colReset').onclick=()=>{ Object.assign(COLOR,COLOR0); store.set('colors',{}); applyColors(); toast('Colors reset'); };
legendColors(); onReady(()=>setTimeout(applyColors,0));
/* ---------- map edits: connections and disconnections made by the map's editor ----------
   Everyone sees them (data/map_edits.json): a green dashed line where roads were connected by hand,
   a red × where a road is blocked, an orange ‖ where roads look like they meet but don't.
   The editor (dev phones) makes new ones in Edit roads mode; they show at once on that phone, and once
   sent and rebuilt they change the riding networks and route planner for everyone. */
const MAIN_URL='https://jfell.github.io/oregon-sxs-routes/';
const ETYPE={join:'Connection added',cut:'Blocked here',sep:'Roads don\'t connect here'};
const EWHY={join:['Road visible on imagery','I\'ve ridden it','Short track or trail','OK to cross here'],cut:['Locked gate','Washed out / impassable','Private – no access','Closed by the agency'],sep:['Doesn\'t connect','Cliff / drop-off','Fenced','Different levels (over/under)']};
let MEPUB=[], MELOC=store.get('medits',[]);   // MELOC: [{id,t,g,why,note,at}] adds, and {t:'del',id} removals of published edits
const meSave=()=>{ store.set('medits',MELOC); meDraw(); meCount(); };
function meAll(){ const del=new Set(MELOC.filter(e=>e.t==='del').map(e=>e.id)); return MEPUB.filter(e=>!del.has(e.id)).concat(MELOC.filter(e=>e.t!=='del').map(e=>({...e,loc:1}))); }
function meDraw(){
  const s=map.getSource('medits'); if(!s) return;
  s.setData({type:'FeatureCollection',features:meAll().map(e=>({type:'Feature',properties:{id:e.id,t:e.t,loc:e.loc?1:0},geometry:e.t==='join'?{type:'LineString',coordinates:e.g}:{type:'Point',coordinates:e.g[0]}}))});
}
function meLayers(){
  if(map.getSource('medits')) return;
  map.addSource('medits',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'medit-halo',type:'line',source:'medits',minzoom:9,filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round'},paint:{'line-color':'#fff','line-width':6}});
  map.addLayer({id:'medit-line',type:'line',source:'medits',minzoom:9,filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#13a538','line-width':3.5,'line-dasharray':[1.6,1]}});
  map.addLayer({id:'medit-pt',type:'circle',source:'medits',minzoom:9,filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':['interpolate',['linear'],['zoom'],9,5,14,9],'circle-color':['match',['get','t'],'cut','#e0201b','#ff8a00'],'circle-stroke-width':2.5,'circle-stroke-color':['case',['==',['get','loc'],1],'#ffe600','#fff']}});
  map.addLayer({id:'medit-sym',type:'symbol',source:'medits',minzoom:11,filter:['==',['geometry-type'],'Point'],layout:{'text-field':['match',['get','t'],'cut','×','‖'],'text-font':['Open Sans Semibold'],'text-size':13,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':'#fff'}});
  meDraw();
}
onReady(()=>{ meLayers(); fetch('data/map_edits.json').then(r=>r.ok?r.json():{edits:[]}).then(d=>{ MEPUB=d.edits||[]; meDraw(); }).catch(()=>{}); });
function showEditCard(id){
  const e=meAll().find(x=>x.id===id); if(!e) return; closeCard();
  $('#cKind').textContent='Map edit'; $('#cKind').style.setProperty('--k',e.t==='join'?'#13a538':e.t==='cut'?'#e0201b':'#ff8a00');
  $('#cName').textContent=ETYPE[e.t];
  const t=$('#cToday'); t.className='today '+(e.t==='join'?'open':'closed'); t.textContent=e.why||(e.t==='join'?'Riders can get through here':'No way through here');
  $('#cDesc').textContent=(e.note?`“${e.note}” `:'')+(e.t==='join'?'Marked by hand: these roads connect even though the official data shows a gap.':e.t==='cut'?'The road can\'t be ridden through this spot, so the map treats it as two separate roads here.':'The roads come close here but don\'t join, so the map doesn\'t connect them here.');
  const box=$('#cSheets'); box.innerHTML='';
  if(DEV){ const r=el('div','row'), b=el('button','btn ghost',e.loc?'Delete this edit':'Remove this edit'); b.onclick=()=>{ if(!confirm(e.loc?'Delete this edit?':'Remove this edit for everyone? (takes effect when your edits are sent and rebuilt)')) return;
      if(e.loc) MELOC=MELOC.filter(x=>x.id!==e.id); else MELOC.push({t:'del',id:e.id}); meSave(); closeCard(); }; r.appendChild(b); box.appendChild(r);
    if(e.loc) box.appendChild(el('div','small','Not sent yet – ☰ › Edit roads › Send edits.')); }
  $('#cSrc').textContent=e.at?`Map editor · ${new Date(e.at).toLocaleDateString()}`:'Map editor';
  $('#card').classList.remove('hidden');
}
// nearest point on a drawn road to a tap (any road layer), within px pixels
function roadAt(ll,px=22){
  const p=map.project(ll), ls=['routes','routes-fsclosed','routes-private'].filter(l=>map.getLayer(l)&&map.getLayoutProperty(l,'visibility')!=='none');
  const fs=map.queryRenderedFeatures([[p.x-px,p.y-px],[p.x+px,p.y+px]],{layers:ls}); const kx=KX(ll.lat); let best=null;
  for(const f of fs){ const parts=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
    for(const cs of parts) for(let i=0;i<cs.length-1;i++){ const ax=cs[i][0],ay=cs[i][1],vx=(cs[i+1][0]-ax)*kx,vy=(cs[i+1][1]-ay)*KY,wx=(ll.lng-ax)*kx,wy=(ll.lat-ay)*KY,L2=vx*vx+vy*vy,t=L2?Math.max(0,Math.min(1,(vx*wx+vy*wy)/L2)):0,d=Math.hypot(wx-vx*t,wy-vy*t);
      const legal=GLEGAL.has(f.properties.c), score=d-(legal?6:0);
      if(!best||score<best.score) best={score,d,pt:[+(ax+(cs[i+1][0]-ax)*t).toFixed(6),+(ay+(cs[i+1][1]-ay)*t).toFixed(6)],n:f.properties.n||'',legal}; } }
  return best;
}
/* edit mode */
const ED={on:false,tool:'join',a:null,pend:null,mk:[]};
function edMarkers(){ ED.mk.forEach(m=>m.remove()); ED.mk=[]; const pts=ED.pend?(ED.pend.t==='join'?ED.pend.g:[ED.pend.g[0]]):ED.a?[ED.a.pt]:[];
  pts.forEach((p,i)=>{ const d=document.createElement('div'); d.className='wpt'+(i===0?' start':''); d.textContent=ED.pend&&ED.pend.t!=='join'?'!':i===0?'A':'B'; ED.mk.push(new maplibregl.Marker({element:d}).setLngLat(p).addTo(map)); });
  const s=map.getSource('edpend'); if(s) s.setData({type:'FeatureCollection',features:ED.pend&&ED.pend.t==='join'?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:ED.pend.g}}]:[]}); }
function edRender(){
  $('#edJoin').classList.toggle('on',ED.tool==='join'); $('#edCut').classList.toggle('on',ED.tool!=='join');
  const f=$('#edForm'); f.hidden=!ED.pend;
  $('#edMeta').textContent=ED.pend?(ED.pend.t==='join'?`Connect ${ED.pend.na||'road'} → ${ED.pend.nb||'road'} (${Math.round(dist(ED.pend.g[0],ED.pend.g[1]))} m)`:`${ED.pend.n||'Road'} at this spot`)
    :ED.tool==='join'?(ED.a?'Now tap the road to connect it to':'Tap the first road'):'Tap the spot where roads don\'t go through';
  if(ED.pend){ const t=ED.pend.t, w=$('#edWhy'); w.innerHTML='';
    if(t!=='join'){ const tt=el('div','fb'); for(const [k,l] of [['cut','Blocked here'],['sep','Roads don\'t meet here']]){ const b=el('button','chip'+(t===k?' on':''),l); b.onclick=()=>{ ED.pend.t=k; ED.pend.why=''; edRender(); }; tt.appendChild(b); } w.appendChild(tt); }
    const ch=el('div','fb'); for(const r of EWHY[t]){ const b=el('button','chip'+(ED.pend.why===r?' on':''),r); b.onclick=()=>{ ED.pend.why=ED.pend.why===r?'':r; edRender(); }; ch.appendChild(b); } w.appendChild(ch); }
  const n=MELOC.length; $('#edSend').textContent=n?`Send edits (${n})`:'Send edits'; $('#edSend').disabled=!n; $('#edUndo').disabled=!n&&!ED.a&&!ED.pend;
}
function edTap(ll){
  if(ED.pend) return;  // finish or cancel the open one first
  const r=roadAt(ll);
  if(ED.tool==='join'){
    const pt=r?r.pt:[+ll.lng.toFixed(6),+ll.lat.toFixed(6)];
    if(!ED.a){ ED.a={pt,n:r?r.n:''}; if(!r) toast('No road right there – the connection starts where you tapped',2500); }
    else { ED.pend={t:'join',g:[ED.a.pt,pt],na:ED.a.n,nb:r?r.n:'',why:'',note:''}; ED.a=null; }
  } else {
    if(!r){ toast('Tap right on a road',2000); return; }
    ED.pend={t:'cut',g:[r.pt],n:r.n,why:'',note:''};
  }
  $('#edNote').value=''; edMarkers(); edRender();
}
function edStart(tool){
  if(PLAN.on) planStop(); if(document.body.classList.contains('reviewing')) exitReview();
  closeCard(); for(const k in PANELS) $('#'+k).classList.add('hidden');
  ED.on=true; if(tool) ED.tool=tool; document.body.classList.add('editing'); meLayers();
  if(!map.getSource('edpend')){ map.addSource('edpend',{type:'geojson',data:{type:'FeatureCollection',features:[]}}); map.addLayer({id:'edpend',type:'line',source:'edpend',paint:{'line-color':'#13a538','line-width':4,'line-dasharray':[1,1]}}); }
  edMarkers(); edRender();
}
function edStop(){ ED.on=false; ED.a=null; ED.pend=null; edMarkers(); document.body.classList.remove('editing'); }
$('#edJoin').onclick=()=>{ ED.tool='join'; ED.a=null; ED.pend=null; edMarkers(); edRender(); };
$('#edCut').onclick=()=>{ ED.tool='cut'; ED.a=null; ED.pend=null; edMarkers(); edRender(); };
$('#edX').onclick=edStop;
$('#edCancel').onclick=()=>{ ED.pend=null; ED.a=null; edMarkers(); edRender(); };
$('#edOk').onclick=()=>{ const p=ED.pend; if(!p) return;
  const e={id:'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),t:p.t,g:p.g,why:p.why,note:$('#edNote').value.trim(),at:new Date().toISOString()};
  if(p.src) e.src=p.src;
  MELOC.push(e); ED.pend=null; edMarkers(); meSave(); edRender(); if(p.sug) sugDone(p.sug);
  toast(`${ETYPE[e.t]} – shows now on your phone; networks and routing change after you send edits and they're rebuilt`,4000); };
$('#edUndo').onclick=()=>{ if(ED.pend||ED.a){ $('#edCancel').onclick(); return; } if(MELOC.length && confirm('Undo your last unsent edit?')){ MELOC.pop(); meSave(); edRender(); } };
$('#edSend').onclick=async()=>{
  const n=MELOC.length; if(!n) return;
  const txt=JSON.stringify({app:'oregon-sxs-routes',kind:'map_edits',at:new Date().toISOString(),edits:MELOC}), file=new File([txt],`sxs-map-edits-${n}.json`,{type:'application/json'});
  try{ if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:'SxS map edits'}); return; } }catch(e){ if(e.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(txt); toast(`Copied ${n} edits – paste them to Claude.`); }
  catch(e){ const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=file.name; a.click(); }
};
function meCount(){ const n=MELOC.length; if($('#edCount')) $('#edCount').textContent=n?`${n} not sent yet.`:''; }
meCount();
$('#edOpen').onclick=()=>{ $('#menu').classList.add('hidden'); edStart(); };
// edits that came back in the published data are no longer pending on this phone
onReady(()=>setTimeout(()=>{ if(!MEPUB.length) return; const pub=new Set(MEPUB.map(e=>e.id)); const keep=MELOC.filter(e=>e.t==='del'?pub.has(e.id):!pub.has(e.id)); if(keep.length!==MELOC.length){ MELOC=keep; meSave(); } },4000));

/* ---------- report a problem / suggest a road change (everyone), with photos ---------- */
const FBT={join:'These roads connect (map shows a gap)',cut:'Road doesn\'t go through (gate, washout, no connection)',info:'Wrong open/closed or road info',missing:'Missing road or trail',other:'Something else'};
const FB={t:'',ll:null,road:'',photos:[]};
function fbOpen(ll,road){
  FB.t=''; FB.ll=ll?[+ll.lng.toFixed(5),+ll.lat.toFixed(5)]:null; FB.road=road||''; FB.photos=[]; $('#fbNote').value='';
  if(!FB.ll){ const c=map.getCenter(); FB.ll=[+c.lng.toFixed(5),+c.lat.toFixed(5)]; }
  fbRender(); $('#fb').classList.remove('hidden');
}
function fbRender(){
  const T=$('#fbType'); T.innerHTML=''; for(const [k,l] of Object.entries(FBT)){ const b=el('button','chip'+(FB.t===k?' on':''),l); b.onclick=()=>{ FB.t=k; fbRender(); }; T.appendChild(b); }
  $('#fbSpot').textContent=`${FB.road?FB.road+' · ':''}${FB.ll[1].toFixed(5)}, ${FB.ll[0].toFixed(5)}`;
  const P=$('#fbPics'); P.innerHTML='';
  FB.photos.forEach((f,i)=>{ const d=el('div','pic'); const im=document.createElement('img'); im.src=URL.createObjectURL(f); const x=el('button','',`×`); x.setAttribute('aria-label','Remove photo'); x.onclick=()=>{ FB.photos.splice(i,1); fbRender(); }; d.append(im,x); P.appendChild(d); });
  $('#fbAdd').hidden=FB.photos.length>=4; $('#fbSend').disabled=!FB.t;
}
async function shrinkPhoto(file){   // ~1600 px JPEG so a few photos fit in a text message
  try{ const bm=await createImageBitmap(file,{imageOrientation:'from-image'}); const s=Math.min(1,1600/Math.max(bm.width,bm.height));
    const c=document.createElement('canvas'); c.width=Math.round(bm.width*s); c.height=Math.round(bm.height*s); c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',0.8)); return new File([b],(file.name||'photo').replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}); }
  catch(e){ return file; }
}
$('#fbAdd').onclick=()=>$('#fbFile').click();
$('#fbFile').onchange=async e=>{ for(const f of [...e.target.files].slice(0,4-FB.photos.length)) FB.photos.push(await shrinkPhoto(f)); e.target.value=''; fbRender(); };
$('#fbX').onclick=()=>$('#fb').classList.add('hidden');
$('#fbMove').onclick=()=>{ $('#fb').classList.add('hidden'); document.body.classList.add('picking'); map.jumpTo({center:FB.ll}); };
$('#pickOk').onclick=()=>{ const c=map.getCenter(); FB.ll=[+c.lng.toFixed(5),+c.lat.toFixed(5)]; const r=roadAt(c,30); FB.road=r?shortName({n:r.n}):''; document.body.classList.remove('picking'); fbRender(); $('#fb').classList.remove('hidden'); };
$('#pickX').onclick=()=>{ document.body.classList.remove('picking'); $('#fb').classList.remove('hidden'); };
const b64u=s=>btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=s=>decodeURIComponent(escape(atob(s.replace(/-/g,'+').replace(/_/g,'/'))));
$('#fbSend').onclick=async()=>{
  const note=$('#fbNote').value.trim(), z=Math.max(14,Math.round(map.getZoom()));
  const sug={t:FB.t,ll:FB.ll,r:FB.road,n:note,at:new Date().toISOString(),p:FB.photos.length};
  const link=`${MAIN_URL}#sug=${b64u(JSON.stringify(sug))}`, view=`${MAIN_URL}#map=${z}/${FB.ll[1]}/${FB.ll[0]}`;
  const text=`SxS Routes – ${FBT[FB.t]}\n${FB.road?FB.road+'\n':''}${note?note+'\n':''}${FB.photos.length?FB.photos.length+' photo'+(FB.photos.length>1?'s':'')+' attached\n':''}\nOpen in the app: ${link}`;
  const data={title:'SxS Routes report',text}; if(FB.photos.length) data.files=FB.photos;
  try{
    if(navigator.share && (!data.files || (navigator.canShare && navigator.canShare(data)))){ await navigator.share(data); $('#fb').classList.add('hidden'); toast('Thanks!'); return; }
    if(navigator.share){ await navigator.share({title:data.title,text}); $('#fb').classList.add('hidden'); toast('Sent without photos – attach them to the message yourself',4000); return; }
  }catch(e){ if(e.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(text); toast('Report copied – paste it into a text or email'+(FB.photos.length?' and attach the photos':''),4000); }catch(e){ prompt('Copy this report:',text); }
  $('#fb').classList.add('hidden');
};
$('#repBtn').onclick=()=>{ $('#menu').classList.add('hidden'); fbOpen(null,''); };
$('#cRep').onclick=()=>fbOpen(CARDLL?{lng:CARDLL[0],lat:CARDLL[1]}:null, $('#cKind').textContent==='Map edit'?'':shortName({n:$('#cName').textContent}));

/* ---------- rider suggestions arriving at the editor's phone (#sug= links) ---------- */
let SUGS=store.get('sugs',[]);
const sugKey=s=>s.at+'|'+s.ll.join(',');
function sugDraw(){ const s=map.getSource('sugs'); if(s) s.setData({type:'FeatureCollection',features:SUGS.filter(x=>!x.done).map(x=>({type:'Feature',properties:{k:sugKey(x)},geometry:{type:'Point',coordinates:x.ll}}))}); const n=SUGS.filter(x=>!x.done).length; if($('#sgCount')) $('#sgCount').textContent=n?`${n} open`:'none open'; }
function sugDone(k){ const s=SUGS.find(x=>sugKey(x)===k); if(s){ s.done=1; store.set('sugs',SUGS); sugDraw(); } }
// a suggestion link opened somewhere that isn't the editor's app (on iPhone, links open in Safari, which
// doesn't share storage with the home-screen app): show it read-only and offer to copy it over
onReady(()=>{ if(DEV||!INSUG) return; setTimeout(()=>{ showSug(INSUG,true); },600); });
async function sugPaste(){
  let t=''; try{ t=await navigator.clipboard.readText(); }catch(e){ t=prompt('Paste the suggestion link:')||''; }
  const m=t.match(/#sug=([\w-]+)/); if(!m){ toast('No suggestion link on the clipboard – copy the link from the message first',3500); return; }
  let s; try{ s=JSON.parse(unb64u(m[1])); }catch(e){ toast('That link looks damaged'); return; }
  if(!SUGS.some(x=>sugKey(x)===sugKey(s))){ SUGS.push(s); store.set('sugs',SUGS); sugDraw(); }
  $('#menu').classList.add('hidden'); showSug(s);
}
onReady(()=>{ if(!DEV) return;
  map.addSource('sugs',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'sugs',type:'circle',source:'sugs',paint:{'circle-radius':9,'circle-color':'#7c3aed','circle-stroke-color':'#fff','circle-stroke-width':3}});
  sugDraw(); if(INSUG) setTimeout(()=>showSug(INSUG),600); });
function showSug(s,ro){
  closeCard(); map.jumpTo({center:s.ll,zoom:Math.max(map.getZoom(),14.5)});
  $('#cKind').textContent='Rider suggestion'; $('#cKind').style.setProperty('--k','#7c3aed');
  $('#cName').textContent=FBT[s.t]||'Suggestion';
  const t=$('#cToday'); t.className='today'; t.textContent=(s.r?s.r+' · ':'')+new Date(s.at).toLocaleDateString()+(s.p?` · ${s.p} photo${s.p>1?'s':''} in their message`:'');
  $('#cDesc').textContent=s.n?`“${s.n}”`:'No note.';
  const box=$('#cSheets'); box.innerHTML=''; const r=el('div','row'), k=sugKey(s);
  const cj=el('button','btn','Connect here'), cc=el('button','btn','Disconnect here'), dn=el('button','btn ghost',s.done?'Reopen':'Done');
  cj.onclick=()=>{ edStart('join'); const rr=roadAt({lng:s.ll[0],lat:s.ll[1]},40); ED.a={pt:rr?rr.pt:s.ll,n:rr?rr.n:''}; ED.sug=k; edMarkers(); edRender(); toast('Tap the road to connect it to',2500); };
  cc.onclick=()=>{ edStart('cut'); const rr=roadAt({lng:s.ll[0],lat:s.ll[1]},40); ED.pend={t:'cut',g:[rr?rr.pt:s.ll],n:rr?rr.n:'',why:'',note:'',sug:k,src:'rider'}; $('#edNote').value=s.n||''; edMarkers(); edRender(); };
  dn.onclick=()=>{ const x=SUGS.find(q=>sugKey(q)===k); if(x){ x.done=x.done?0:1; store.set('sugs',SUGS); sugDraw(); } closeCard(); };
  if(ro){ const cp=el('button','btn','Copy for my app'); cp.onclick=async()=>{ const link=MAIN_URL+'#sug='+b64u(JSON.stringify(s)); try{ await navigator.clipboard.writeText(link); toast('Copied – open SxS Routes from your home screen, then ☰ › Paste suggestion',5000); }catch(e){ prompt('Copy this link:',link); } }; r.append(cp); }
  else r.append(cj,cc,dn);
  box.appendChild(r);
  $('#cSrc').textContent='From the Report / suggest form';
  $('#card').classList.remove('hidden');
}
$('#sgPaste').onclick=sugPaste;
$('#sgOpen').onclick=()=>{ const open=SUGS.filter(x=>!x.done); if(!open.length){ toast('No open rider suggestions'); return; } $('#menu').classList.add('hidden'); showSug(open[open.length-1]); };

// editor shortcuts on road cards
let CARDLL=null;
const _showCard=showCard;
showCard=async function(f,ll){ CARDLL=ll?[ll.lng,ll.lat]:null; await _showCard(f,ll);
  if(!DEV||!ll||$('#card').classList.contains('hidden')) return;
  const r=el('div','row'), cj=el('button','btn ghost','Connect from here'), cc=el('button','btn ghost','Disconnect here');
  cj.onclick=()=>{ edStart('join'); const rr=roadAt(ll); ED.a={pt:rr?rr.pt:[ll.lng,ll.lat],n:rr?rr.n:''}; edMarkers(); edRender(); };
  cc.onclick=()=>{ edStart('cut'); const rr=roadAt(ll); if(rr){ ED.pend={t:'cut',g:[rr.pt],n:rr.n,why:'',note:''}; $('#edNote').value=''; edMarkers(); edRender(); } };
  r.append(cj,cc); $('#cSheets').appendChild(r); };

/* ---------- first-open disclaimer and problem reports ---------- */
function showAck(){ $('#ack').classList.remove('hidden'); }
$('#ackOk').onclick=()=>{ store.set('ack',1); $('#ack').classList.add('hidden'); };
if(!store.get('ack',0)) showAck();
$('#aboutBtn').onclick=()=>{ $('#menu').classList.add('hidden'); showAck(); };
async function report(what){
  const c=map.getCenter(), z=map.getZoom().toFixed(1), link=`${location.origin}${location.pathname}#map=${z}/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}`;
  const text=`SxS Routes problem${what?' – '+what:''}\nAt ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}\nWhat's wrong: \n\n${link}`;
  try{ if(navigator.share){ await navigator.share({title:'SxS Routes problem',text}); return; } }catch(e){ if(e.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(text); toast('Report copied – paste it into a text or email',3500); }catch(e){ prompt('Copy this report:',text); }
}
window.__plan=PLAN; window.__groute={graphFor,gsnap,groute};

}
