# Oregon SxS Routes (prototype)

Map of SxS-legal routes statewide (USFS MVUM + BLM Oregon data, all of Oregon) with
tap-to-drill-down: route → color-coded MVUM sheet at that spot → unmodified official MVUM PDF.

- `pdf/` holds the official USDA Forest Service MVUM PDFs, unmodified (SHA-256 shown in the app).
- `sheets/` holds the color layer for each sheet, drawn on top of the official PDF in the app.
- Guide only: the printed MVUM, BLM orders, county rules and posted signs govern.

## Statewide coverage
- Routes are split into 1-degree tiles (`data/routes/`, index in `data/routes_index.json`); the app loads only the tiles in view (zoom 7.5+).
- Georeferenced MVUM sheets: Deschutes, Ochoco, Fremont-Winema, Umatilla (Oregon sheets), Mt. Hood, Willamette, Siuslaw (3 map sheets), Umpqua, Rogue River-Siskiyou, Wallowa-Whitman HCNRA (official PDF only, no color layer).
- Malheur NF and Wallowa-Whitman NF (outside HCNRA) have no MVUM route data. Their open maintenance-level-2 roads (USFS EDW Road Basic) are drawn in light blue: open unless gated, signed or blocked; verify locally. Level 3+ gravel roads are marked "check".
- West of the Cascades, BLM roads often cross private timberland under right-of-way agreements without public access; cards say so.
- Not included: 50-inch-max trails, paved roads, Gifford Pinchot / Payette (out of state), Siuslaw MVUM booklets (linked only via the forest site).

## Checkerboard: private roads without public rights
- BLM GTRN roads on private land with `ACCESSRGHTS='ADMIN'` (BLM administrative right only, under reciprocal right-of-way agreements) are drawn thin brown: no public right to ride. Toggle in Layers. Built by cb/build_cb.py.
- BLM-owned roads whose `ACCESSRGHTSCONTINUITY` is ADMIN_CONT/NONE_CONT carry an access note: the legal way in crosses private roads without public rights.

## Spur filter
- Every line has `sp` = length (m) of the dead-end spur chain it belongs to (0 = connects at both ends), from the endpoint network across all route tiles and county roads (spur/spurs.py; lines are split wherever another road joins them partway along, so only the true dead-end stub counts as a spur).
- Layers → "Hide dead-end spurs shorter than" (Off, 0.1–2 mi; default 0.5) and "show every spur from zoom" (12–15; default 13). Full filter two zoom levels below that, fading out in between.

- Layers → "Show non-SxS roads from zoom" (Always, 10–14; default 12): red highway-legal-only roads and brown private roads are hidden below that zoom.

## Private roads (unposted) and personal marks
- Private admin-only roads draw light tan dashed and aren't hidden by the non-SxS zoom rule. Their card explains the legal position (no public right; unposted/ungated roads and ORS 164.205 "open to the public"; State v. Hinton; ORS 821.310 treble damages).
- "Mark as known open (my note)" saves a note for that road in IndexedDB (store `marks`) on this device only; marked roads draw purple dashed and show the note on their card.

## Wilderness
- `data/wilderness.geojson` (wild/build.py): Forest Service wilderness (EDW National Wilderness Areas) plus BLM wilderness and Wilderness Study Areas (BLM NLCS), clipped to Oregon. Solid dark red = wilderness, dashed orange = WSA. Spot-check card explains the rules. Layers toggle, on by default.
- Layers panel and menu now scroll to the bottom on phones (height limited to the visible screen).

## Zoom levels / route hierarchy
- spur/strokes.py chains line pieces into continuous "strokes" through junctions (same road number first, else straightest continuation under 50°). Stroke length sets `mj`: 2 = 25 km+, 1 = 8 km+ (or a 4-digit FR mainline 4 km+), 0 = other. Writes `mj` into the tiles and builds `data/overview.geojson` (mj≥1, simplified, ~3 MB / 0.8 MB gzipped).
- Normal detail: below zoom 6.5 only 25 km+ routes; to zoom 9 the statewide overview (8 km+); from 8.5 detailed tiles load; 9–10.5 only mj≥1 routes; 10.5–11.5 adds through roads; from 11.5 the spur setting governs. Layers → "Map detail as you zoom out" (Less/Normal/More) shifts these by one zoom level. Tapping the overview zooms in.
- Points of interest: staging dots hidden below zoom 8 (riding areas stay).

## Closed Forest Service roads
- fsc/build.py: USFS EDW RoadBasic layer 1 (NFS roads closed to motorized use, maintenance level 1), ~29,000 mi in Oregon, added to the tiles as class `fsclosed` (skipping ones that duplicate mapped routes). Faint white dotted line from zoom 11.5, Layers toggle, card explains 36 CFR 261.13. Excluded from spur/hierarchy calculations and labels.

## Imported tracks
- Menu → Imported tracks → Import file…: GPX (tracks, routes, waypoints), KML, KMZ (onX/Google Earth) and GeoJSON. Several files at once.
- Stored on the device in IndexedDB (works offline, survives app updates); each track can be zoomed to, hidden or deleted.

## Riding areas, staging and points of interest
- `data/poi.geojson` (built by poi/build_poi.py): 68 riding areas and 138 staging areas (OPRD rideATVoregon, USFS recreation sites, BLM recreation sites), 256 waterfalls, 114 natural features, 481 historic sites (ghost towns, NRHP rural sites, forts, archaeological sites), 98 fire lookouts, 245 viewpoints/interpretive sites, 744 campgrounds. Sources: OPRD, USFS EDW, BLM recreation services, Wikidata/Wikipedia, USGS GNIS, NPS National Register.
- Town ATV streets: Lakeview (Town Ord. 854, PDF in pdf/), Sumpter (city streets + Sumpter Hwy ATV Highway Access Route MP 0–1.18), Lakeside business route.

## BLM documents layer
Tap a BLM route (or, with “BLM areas” on, any spot) to see the BLM OHV designation there, the plan that set it, the field office's base plan, district alerts/closure orders and fire restrictions. Georeferenced official BLM area maps (Cline Buttes, Millican Valley, Christmas Valley Sand Dunes) open with the tapped spot pinned. Designation polygons: BLM Oregon OHV Designation Publication (statewide).

## Spot check, county roads, closures, fire, land ownership
- Tap anywhere for a spot check: ODFW travel management / winter range closures (with whether they're in effect today), land ownership, county road rules, and fire-restriction / closure-order links for the managing agencies.
- County roads open to ATVs by ordinance (Lake, Grant, Baker, Union) are drawn in teal. Sources: OPRD Oregon ATV Guide 2026–27, county codes/ordinances (see data/rules.json).
- Every county with an ATV ordinance per the OPRD ATV Guide 2026–27 (Grant, Lake, Baker, Union, Umatilla, Klamath, Douglas) plus Crook's ban is in `data/rules.json`; all other counties get the state rule. Umatilla Ord. 2025-08 is described by area and road type (not drawn).
- Town ATV street rules (`cityRules` in data/rules.json) show on the county card: Lakeview, Sumpter, Lakeside (drawn), John Day, Prairie City, Detroit, Burns, Hines, Union, Sweet Home, St. Helens (text and ordinance links only).
- Layers: BLM OHV areas, land ownership (ODF land management layer), ODFW TMAs.
- Extra georeferenced official maps: 13 ODFW TMA/winter-range maps, Tillamook State Forest OHV, Nicolai Mountain OHV.

## Landowner lookup
On any card, "Look up landowner" (needs internet) queries the county's published taxlot/owner records for the tapped spot:
owner name + mailing address from county services (Baker, Clatsop, Crook, Deschutes, Gilliam, Jackson, Lake, Lane, Malheur, Marion, Union, Wheeler);
mailing address + taxlot from OWRD's statewide taxlot service (Benton, Clackamas, Curry, Grant, Harney, Jefferson, Klamath, Lincoln, Tillamook);
every county links to its assessor (Oregon DOR list). Config: data/owners.json.

## Search
Magnifier button in the header. Searches the offline index `data/search.json` (towns, POIs, campgrounds, staging, riding areas, wilderness/WSA, peaks, lakes, passes and named routes). It also accepts coordinates in decimal, deg-min or DMS form, with N/S/E/W letters or without a minus sign on longitude. When online and local matches are thin, it falls back to the Esri geocoder for addresses. Built by `/home/claude/search/build.py`, which runs last in gen_routes.

## BLM edge / private-crossing roads (edge.py)
- Restores BLM-owned open roads (GTRN) that got clipped at the edges of OHV designation polygons.
- Adds BLM-owned roads that cross private parcels when they connect to the mapped network. The connection is checked iteratively, so chains of segments are accepted.
- These roads are flagged `eg:1`.
- Roads inside Closed polygons are excluded.
- Runs before spurs.py.

## Riding networks (zones/)
- `zones2.py` groups legal SxS routes into connected networks, using topology only:
  - Legal routes connect where they touch, within 25 m (the source data's digitizing precision). This was raised from 15 m after the first reviews: all 12 reviewed gaps of 15–23 m were real junctions.
  - Two legal routes also connect where they meet the same non-SxS road at the same spot (contact points within 30 m along it). That's crossing at an intersection, ORS 821.200.
  - No distance snapping.
- Rules learned from reviews, applied in `zones2.py`:
  - BLM roads through private land join networks (25/25 reviewed jogs approved).
  - Malheur/Wallowa-Whitman gravel CHECK roads join networks (7/7 approved).
  - The crossing tolerance on state highways is 45 m (offsets up to 40 m approved, 95 m and up rejected).
- Near-misses are recorded as links rather than joined. Each link is either a jog along one non-SxS road (highway-legal-only, state highway, paved Malheur/W-W mainline, closed, private, BLM-on-private) or a gap in the mapped roads under 150 m.
- `build.py` names and summarizes the networks.
- `tag.py` writes:
  - `nw` on every legal route;
  - `data/networks.json`;
  - `data/network_links.geojson` (links where both networks are 5+ mi and one is 25+).
- `areas.py` writes `data/network_areas.geojson` (shaded footprints of the 50+ mi networks).
- App behavior:
  - Route cards show the route's network.
  - Focus mode loads and draws only that network, plus its links.
  - The Riding networks layer shows the shaded areas and the links.
  - Tapping a link opens a card with its distance, the road and its status.
- Near-miss review (☰ › Near-miss review) steps through the links from shortest to longest:
  - Each link is marked ✓ connects or ✗ doesn't, with an optional reason and note.
  - Decisions are stored on the phone (localStorage `linkrev`), keyed by link id (`kind@lon,lat`).
  - Approved links merge networks locally: focus covers the merged group.
  - "Send my reviews" shares or copies a JSON file. Committed as `data/link_reviews.json` (`{id:{d,r,note,g,...}}`), it feeds the rebuild: `zones2.py` joins approved links, and `tag.py` marks reviewed links (`rv`).

## Imagery pre-check of near-misses (imgchk/)
- `/home/claude/imgchk/render.py` draws each no-mapped-road gap over Esri World Imagery at z17, with the two networks drawn on top, for visual checking.
- Claude's calls are stored in `data/link_suggest.json` as `{id:{s,t,m}}`. `s` is one of:
  - `y`: road visible;
  - `c`: straight road crossing;
  - `n`: nothing visible, a river, or a creek;
  - `l`: joined only by a road outside the legal network;
  - `u`: can't tell (canopy or shadow).
- Review mode shows the call. For y/c/n it offers a one-tap Agree that records the user's decision. Calls are only suggestions; nothing joins until the user agrees.
- "Claude's picks first" ordering is the default.

## Base maps
- The Imagery/Topo chip opens a picker with five maps: USGS imagery (z16), Esri World Imagery (z19), Esri Clarity (z19), USGS Topo (z16) and Esri World Topo (z19).
- The choice is saved (`localStorage base`).
- Offline save uses the current base map.

## Memory
- Route tiles are kept in memory only near the view, plus the focused network's tiles.
- When more than 6 tiles are loaded, the least recently seen are dropped (`evictTiles`). This stops iOS from killing the app on long trips around the map, e.g. near-miss review.

## Startup speed
- The service worker serves app files and data from its cache immediately and refreshes them in the background (stale-while-revalidate). Opening never waits on the network, and updates show on the next open. Before, every file was network-first with a 5 s timeout. In a test on a weak connection (600 ms latency, about 150 KB/s) right after an update, routes appeared after 24.5 s with the old approach and 1.2 s with the new one.
- County ATV roads are tiled into `data/croads/` by `zones/pack_county.py` and listed in `routes_index.json`, so the app loads only the tiles in view. They used to load as one 3.3 MB file at every start.
- Route tiles in the actual view load first, and each tile is drawn as soon as it arrives.
- Two tile levels, built by `zones/split_tiles.py` (last pipeline step):
  - `data/rq/`: quarter-degree tiles with every road, including county roads; at most about 1 MB each, 104 MB total. Loaded at zoom >= mjOnly.
  - `data/rm/`: one-degree tiles with only the longer roads (mj >= 1), simplified; 7.5 MB total. Loaded below that zoom.
  - The index lists them as `routes_index.json` `q`/`m`, and networks list their quarter tiles in `q`.
- Memory is held to a budget of about 70k features near the view. Before, a busy view pulled 3–8 MB of route JSON (17–38k features); now it's 0.3–0.5 MB.
- Focus loads a whole network only when it spans 16 or fewer quarter tiles; bigger networks load what's in view.
- ☰ shows "Last open: routes on screen after N s (map ready M s)", measured on the phone.
- The app starts on MapLibre's `style.load`, through `onReady()`, instead of `load`. `load` waits for the first base-map tiles, so a slow USGS or Esri tile server held the routes back. With base-map tiles delayed 20 s, routes now show in 0.5 s instead of 21 s.

## Service worker caches
- `shell-vN` holds the app and data, served stale-while-revalidate and keyed by origin+path.
- `map-tiles` holds tiles the user saved for offline.
- `tiles-recent` holds tiles seen while browsing, capped at 4,000 (trimmed to 3,000).
- `mvum-pdfs` holds official maps and saved data.
- Every lookup opens one named cache and matches the exact URL. The old code used global `caches.match(..., {ignoreSearch:true})`, which scans every entry in every cache. In WebKit that made each request crawl once tens of thousands of tiles had been cached: a 10 s black screen plus 20 s white screen before the app's own code even ran. With 30,000 cached tiles in Chrome, open time went from 1.8–2.6 s to 0.6–0.9 s.
- pdf.js loads only when an official map is first opened.
- ☰ › Offline storage shows the cache counts and can clear the map tiles.

## Route planner
Pink route button (bottom right). **Auto** points are reached along legal routes; **Manual** points are joined
with straight lines (purple dashes). Mix them freely; drag points to adjust, tap one to remove it.
Red dashes = no legal connection (the points are in different riding networks). Routing stays inside one
network and uses the same joins as the network map: BLM-on-private / CHECK roads (cost ×1.6, listed as
"verify"), highway crossings, and links approved in review (×1.3). With "Open today" on, seasonal roads
closed today are avoided when there's another way. Save adds the route to Imported tracks; GPX shares a
file (imports into onX). Data: `data/graph/g/<network>.json` (networks ≥ 3 mi; smaller ones share
`s<rank/1000>.json`), built by `zones/graph.py` from `zones2.py`'s `feats.pkl`, `comps.json` and `conn.pkl`.
Saving a network or a view offline also saves its graph.

## Map edits (editor only)
☰ › Edit roads. **Connect** = tap two roads, a hand-drawn connection (green dashes). **Disconnect** = tap a road:
*Blocked here* (gate, washout – the road is split there) or *Roads don't meet here* (nearby roads not joined at
that spot). Edits show on the editor's phone immediately; **Send edits** → upload to Claude →
`python3 zones/ingest_edits.py <file>` merges into `data/map_edits.json`, then the normal rebuild applies them
(zones2.py: cut/sep/join; graph.py honours them). Everyone sees published edits as map markers with notes.
## Reports and rider suggestions
Everyone: ☰ › Report / suggest a change, or the link at the bottom of any card. Pick a type, set the spot, add a
note and up to 4 photos (shrunk to ~1600 px); it opens the share sheet. The message carries a `#sug=` link; on
the editor's phone it becomes a Rider suggestion (purple dot) with Connect here / Disconnect here / Done.
