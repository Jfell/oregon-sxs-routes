"""Pass 4: BLM GTRN road records (all fields) around Monument Peak and Molalla, to see why some BLM roads are missing."""
import json, os, time, urllib.parse, urllib.request
OUT='data/build/gtrn'; os.makedirs(OUT, exist_ok=True)
S='https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/BLM_OR_Ground_Transportation_GTRN_Roads_Line_Hub/FeatureServer/1'
log=[]
def req(url,data):
    for i in range(5):
        try:
            r=urllib.request.Request(url,data=urllib.parse.urlencode(data).encode(),headers={'User-Agent':'oregon-sxs-routes data build'})
            with urllib.request.urlopen(r,timeout=240) as f: return json.loads(f.read().decode())
        except Exception as e: log.append(f'retry {i} {e}'); time.sleep(5*(i+1))
    raise RuntimeError('failed')
info=req(S,{'f':'json'}); json.dump(info,open(f'{OUT}/layer.json','w'),indent=1)
for name,b in (('monument',[-122.44,44.67,-122.32,44.75]),('molalla',[-122.52,44.86,-122.36,44.98])):
    feats=[];off=0
    while True:
        g=req(S+'/query',{'where':'1=1','outFields':'*','returnGeometry':'true','outSR':'4326','geometryPrecision':'5','f':'geojson',
            'geometry':','.join(map(str,b)),'geometryType':'esriGeometryEnvelope','inSR':'4326','spatialRel':'esriSpatialRelIntersects',
            'resultOffset':off,'resultRecordCount':2000})
        if 'error' in g: log.append(str(g['error'])[:300]); break
        fs=g.get('features',[]); feats+=fs; log.append(f'{name} off={off} got={len(fs)}')
        if len(fs)<2000: break
        off+=2000
    json.dump({'type':'FeatureCollection','features':feats},open(f'{OUT}/{name}.geojson','w'),separators=(',',':'))
open(f'{OUT}/log.txt','w').write('\n'.join(log)); print('\n'.join(log))
