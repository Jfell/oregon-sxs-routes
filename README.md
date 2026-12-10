# Oregon SxS Routes (prototype)

Map of SxS-legal routes (USFS MVUM + BLM Oregon data, Region 1 / Central Oregon) with
tap-to-drill-down: route → color-coded MVUM sheet at that spot → unmodified official MVUM PDF.

- `pdf/` holds the official USDA Forest Service MVUM PDFs, unmodified (SHA-256 shown in the app).
- `sheets/` holds the color layer for each sheet, drawn on top of the official PDF in the app.
- Guide only: the printed MVUM, BLM orders, county rules and posted signs govern.

## BLM documents layer
Tap a BLM route (or, with “BLM areas” on, any spot) to see the BLM OHV designation there, the plan that set it, the field office's base plan, district alerts/closure orders and fire restrictions. Georeferenced official BLM area maps (Cline Buttes, Millican Valley, Christmas Valley Sand Dunes) open with the tapped spot pinned. Designation polygons: BLM Oregon OHV Designation Publication (statewide).
