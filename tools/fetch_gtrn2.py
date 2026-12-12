"""Pass 5: BLM-numbered roads with public access rights that cross non-BLM land (state forest, private, other), statewide."""
import json, os, time, urllib.parse, urllib.request
OUT='data/build/gtrn2'; os.makedirs(OUT, exist_ok=True)
S='https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/BLM_OR_Ground_Transportation_GTRN_Roads_Line_Hub/FeatureServer/1/query'
log=[]
def req(data):
    for i in range(5):
        try:
            r=urllib.request.Request(S,data=urllib.parse.urlencode(data).encode(),headers={'User-Agent':'oregon-sxs-routes data build'})
            with urllib.request.urlopen(r,timeout=240) as f: return json.loads(f.read().decode())
        except Exception as e: log.append(f'retry {i} {e}'); time.sleep(5*(i+1))
    raise RuntimeError('failed')
where="BLMRDNUM IS NOT NULL AND OWNERDESG <> 'BLM' AND ACCESSRGHTS = 'PUBLIC' AND CLOSURESTAT = 'OP'"
c=req({'where':where,'returnCountOnly':'true','f':'json'}); log.append(f'count {c}')
feats=[];off=0;part=0
while True:
    g=req({'where':where,'outFields':'BLMRDNUM,ROADNAME,OWNERDESG,CONTROL,SURFACE,OHVLMTVEHICLE,BLMORGCODE','returnGeometry':'true','outSR':'4326',
           'geometryPrecision':'5','f':'geojson','resultOffset':off,'resultRecordCount':2000,'orderByFields':'OBJECTID'})
    if 'error' in g: log.append(str(g['error'])[:300]); break
    fs=g.get('features',[]); feats+=fs; log.append(f'off={off} got={len(fs)}')
    if len(fs)<2000: break
    off+=2000
json.dump({'type':'FeatureCollection','features':feats},open(f'{OUT}/blm_public_crossings.geojson','w'),separators=(',',':'))
open(f'{OUT}/log.txt','w').write('\n'.join(log)); print('\n'.join(log))
