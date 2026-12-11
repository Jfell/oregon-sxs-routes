"""Pass 3: every ODOT public-road segment owned by BLM or ODF, statewide. Writes data/build/owned/."""
import json, os, time, urllib.parse, urllib.request
OUT='data/build/owned'; os.makedirs(OUT, exist_ok=True)
ODOT='https://gis.odot.state.or.us/arcgis1006/rest/services/transgis/catalog/MapServer/164/query'
log=[]
def req(data, tries=5):
    for i in range(tries):
        try:
            r=urllib.request.Request(ODOT, data=urllib.parse.urlencode(data).encode(), headers={'User-Agent':'oregon-sxs-routes data build'})
            with urllib.request.urlopen(r, timeout=240) as f: return json.loads(f.read().decode())
        except Exception as e:
            log.append(f'retry {i} {e}'); time.sleep(5*(i+1))
    raise RuntimeError('failed')
for owner,slug in (('Bureau of Land Management','blm'),('Oregon Department of Forestry','odf')):
    off=0; part=0; buf=[]
    while True:
        g=req({'where':f"ROADOWNER='{owner}'",'outFields':'NAME,TYPE,OBJECTID','returnGeometry':'true','outSR':'4326','geometryPrecision':'5',
               'f':'geojson','resultOffset':off,'resultRecordCount':5000,'orderByFields':'OBJECTID'})
        fs=g.get('features',[]); buf+=fs; log.append(f'{slug} off={off} got={len(fs)}')
        if len(buf)>=40000 or len(fs)<5000:
            json.dump({'type':'FeatureCollection','features':buf},open(f'{OUT}/{slug}_{part}.geojson','w'),separators=(',',':')); log.append(f'saved {slug}_{part} {len(buf)}'); buf=[]; part+=1
        if len(fs)<5000: break
        off+=5000
open(f'{OUT}/log.txt','w').write('\n'.join(log)); print('\n'.join(log))
