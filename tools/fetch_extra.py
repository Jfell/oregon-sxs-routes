"""Second pass: public roads along the rider's tracks and ODF state forest roads. Writes data/build/extra/."""
import json, os, time, urllib.parse, urllib.request
OUT='data/build/extra'; os.makedirs(OUT, exist_ok=True)
ODOT='https://gis.odot.state.or.us/arcgis1006/rest/services/transgis/catalog/MapServer/164/query'
ODF='https://gis.odf.oregon.gov/odfags/rest/services/Transportation/Transportation_Statewide_Road/FeatureServer/0'
log=[]
def req(url, data=None, tries=4):
    for i in range(tries):
        try:
            body=urllib.parse.urlencode(data).encode() if data else None
            r=urllib.request.Request(url, data=body, headers={'User-Agent':'oregon-sxs-routes data build'})
            with urllib.request.urlopen(r, timeout=180) as f: return json.loads(f.read().decode())
        except Exception as e:
            log.append(f'retry {i} {url[:70]} {e}'); time.sleep(5*(i+1))
    raise RuntimeError('failed '+url)
def page(url, where, b, fields, fmt, size):
    feats, off = [], 0
    while True:
        q={'where':where,'outFields':fields,'returnGeometry':'true','outSR':'4326','f':fmt,'resultOffset':off,
           'resultRecordCount':size,'geometry':','.join(map(str,b)),'geometryType':'esriGeometryEnvelope','inSR':'4326',
           'spatialRel':'esriSpatialRelIntersects','orderByFields':'OBJECTID'}
        g=req(url+'/query' if not url.endswith('query') else url, q)
        if 'error' in g: raise RuntimeError(str(g['error'])[:300])
        fs=g.get('features',[]); feats+=fs
        log.append(f'{url[-30:]} off={off} got={len(fs)}')
        if len(fs)<size: break
        off+=size
    return feats
def to_geojson(fs):
    out=[]
    for f in fs:
        g=f.get('geometry') or {}
        if 'paths' in g: out.append({'type':'Feature','properties':f.get('attributes',{}),'geometry':{'type':'MultiLineString','coordinates':g['paths']}})
        elif 'type' in g: out.append(f)
    return out
cfg=json.load(open('tools/extra.json'))
try:
    info=req(ODF+'?f=json'); json.dump({'fields':info.get('fields'),'name':info.get('name')},open(f'{OUT}/odf_fields.json','w'),indent=1)
except Exception as e: log.append(f'odf info failed {e}')
for t in cfg['track_boxes']:
    slug=''.join(c if c.isalnum() else '_' for c in t['name'].lower())
    try:
        fs=page(ODOT,'1=1',t['b'],'NAME,TYPE,ROADOWNER,HWYNUMB','geojson',2000)
        json.dump({'type':'FeatureCollection','features':fs},open(f'{OUT}/odot_{slug}.geojson','w'),separators=(',',':')); log.append(f'saved odot_{slug} {len(fs)}')
    except Exception as e: log.append(f'odot {slug} failed {e}')
for t in cfg['odf_boxes']:
    try:
        fs=to_geojson(page(ODF,'1=1',t['b'],'*','json',2000))
        json.dump({'type':'FeatureCollection','features':fs},open(f'{OUT}/odf_{t["name"]}.geojson','w'),separators=(',',':')); log.append(f'saved odf_{t["name"]} {len(fs)}')
    except Exception as e: log.append(f'odf {t["name"]} failed {e}')
open(f'{OUT}/log.txt','w').write('\n'.join(log)); print('\n'.join(log))
