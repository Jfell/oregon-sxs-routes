"""Fetch road data that the app's build machine can't reach directly.
Runs in GitHub Actions; writes GeoJSON into data/build/."""
import json, os, sys, time, urllib.parse, urllib.request

OUT = 'data/build'
os.makedirs(OUT, exist_ok=True)
ODOT = 'https://gis.odot.state.or.us/arcgis1006/rest/services/transgis/catalog/MapServer/164/query'
TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer'
log = []

def req(url, data=None, tries=4):
    for i in range(tries):
        try:
            body = urllib.parse.urlencode(data).encode() if data else None
            r = urllib.request.Request(url, data=body, headers={'User-Agent': 'oregon-sxs-routes data build'})
            with urllib.request.urlopen(r, timeout=180) as f:
                return json.loads(f.read().decode())
        except Exception as e:
            log.append(f'retry {i} {url[:80]} {e}')
            time.sleep(5 * (i + 1))
    raise SystemExit(f'failed {url}')

def esri_poly(rings):
    return json.dumps({'rings': rings, 'spatialReference': {'wkid': 4326}}, separators=(',', ':'))

def odot(where, geom=None, fields='NAME,TYPE,ROADOWNER,HWYNUMB'):
    feats, off = [], 0
    while True:
        q = {'where': where, 'outFields': fields, 'returnGeometry': 'true', 'outSR': '4326',
             'returnZ': 'false', 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': 2000,
             'orderByFields': 'OBJECTID'}
        if geom:
            q.update({'geometry': geom, 'geometryType': 'esriGeometryPolygon', 'inSR': '4326',
                      'spatialRel': 'esriSpatialRelIntersects'})
        g = req(ODOT, q)
        fs = g.get('features', [])
        feats += fs
        log.append(f'odot {where[:40]} off={off} got={len(fs)}')
        if len(fs) < 2000:
            break
        off += 2000
    return feats

def tiger_layer(word):
    info = req(TIGER + '?f=json')
    for l in info['layers']:
        if word.lower() in l['name'].lower():
            return l['id'], l['name']
    raise SystemExit('no tiger layer ' + word)

def tiger(layer, where, fmt):
    return req(f'{TIGER}/{layer}/query', {'where': where, 'outFields': 'NAME,BASENAME', 'returnGeometry': 'true',
                                         'outSR': '4326', 'f': fmt})

def save(name, feats):
    json.dump({'type': 'FeatureCollection', 'features': feats}, open(f'{OUT}/{name}.geojson', 'w'), separators=(',', ':'))
    log.append(f'saved {name} {len(feats)}')

# Umatilla County roads in the ordinance zone
zone = json.load(open('tools/umatilla_zone.json'))
try:
    save('umatilla_county_roads', odot("ROADOWNER='Umatilla County'", esri_poly([zone[::-1]])))
except BaseException as e:
    log.append(f'umatilla failed {e}')

# Umatilla Reservation (roads there are excluded by the ordinance)
try:
    rid, rname = tiger_layer('American Indian Reservations')
    log.append(f'reservation layer {rid} {rname}')
    save('ctuir', tiger(rid, "NAME LIKE '%Umatilla%'", 'geojson').get('features', []))
except BaseException as e:
    log.append(f'reservation failed {e}')

# Towns whose ordinance opens city streets
try:
    pid, pname = tiger_layer('Incorporated Places')
    log.append(f'places layer {pid} {pname}')
except BaseException as e:
    pid = None
    log.append(f'places layer failed {e}')
for town in ([] if pid is None else ['John Day', 'Hines', 'Sweet Home', 'Prairie City', 'Burns', 'Union', 'Detroit', 'St. Helens']):
  try:
    where = f"BASENAME='{town}' AND STATE='41'"
    pj = tiger(pid, where, 'json')
    pg = tiger(pid, where, 'geojson')
    slug = town.lower().replace(' ', '_').replace('.', '')
    save(f'place_{slug}', pg.get('features', []))
    rings = [r for f in pj.get('features', []) for r in f['geometry'].get('rings', [])]
    if rings:
        save(f'streets_{slug}', odot('1=1', esri_poly(rings)))
  except BaseException as e:
    log.append(f'town {town} failed {e}')

open(f'{OUT}/log.txt', 'w').write('\n'.join(log))
print('\n'.join(log))
