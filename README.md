# Oregon SxS Routes (prototype)

Map of SxS-legal routes (USFS MVUM + BLM Oregon data, Region 1 / Central Oregon) with
tap-to-drill-down: route → color-coded MVUM sheet at that spot → unmodified official MVUM PDF.

- `pdf/` holds the official USDA Forest Service MVUM PDFs, unmodified (SHA-256 shown in the app).
- `sheets/` holds the color layer for each sheet, drawn on top of the official PDF in the app.
- Guide only: the printed MVUM, BLM orders, county rules and posted signs govern.

## BLM documents layer
Tap a BLM route (or, with “BLM areas” on, any spot) to see the BLM OHV designation there, the plan that set it, the field office's base plan, district alerts/closure orders and fire restrictions. Georeferenced official BLM area maps (Cline Buttes, Millican Valley, Christmas Valley Sand Dunes) open with the tapped spot pinned. Designation polygons: BLM Oregon OHV Designation Publication (statewide).

## Spot check, county roads, closures, fire, land ownership
- Tap anywhere for a spot check: ODFW travel management / winter range closures (with whether they're in effect today), land ownership, county road rules, and fire-restriction / closure-order links for the managing agencies.
- County roads open to ATVs by ordinance (Lake, Grant, Baker, Union) are drawn in teal. Sources: OPRD Oregon ATV Guide 2026–27, county codes/ordinances (see data/rules.json).
- Layers: BLM OHV areas, land ownership (ODF land management layer), ODFW TMAs.
- Extra georeferenced official maps: 13 ODFW TMA/winter-range maps, Tillamook State Forest OHV, Nicolai Mountain OHV.

## Landowner lookup
On any card, "Look up landowner" (needs internet) queries the county's published taxlot/owner records for the tapped spot:
owner name + mailing address from county services (Baker, Clatsop, Crook, Deschutes, Gilliam, Jackson, Lake, Lane, Malheur, Marion, Union, Wheeler);
mailing address + taxlot from OWRD's statewide taxlot service (Benton, Clackamas, Curry, Grant, Harney, Jefferson, Klamath, Lincoln, Tillamook);
every county links to its assessor (Oregon DOR list). Config: data/owners.json.
