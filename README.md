# Tiergarten Twin

An interactive 3D map of the Großer Tiergarten, Berlin's central park, built from open geodata.
It is the prototype of a digital landscape twin: official records, live conditions and analyses of the park in one place.

**[Open the map](https://mk-ws-git.github.io/tiergarten-twin/)**, in English or German, on a computer or a phone.

![The park in 3D, seen towards the Siegessäule](docs/images/park-3d.jpg)

## What it does

- **Map, 3D and Walk.** 13,689 registered trees drawn by species and size, detailed landmarks and bridges, and a walk at eye level.
- **Live conditions.** Sun position, weather, lying snow, trains and buses. Leaves follow the season.
- **Analyses.** Shade and summer heat, rainwater, drought, trees at risk, habitat connections, carbon and cooling, and gentle or shaded walks.
- **History.** Plans and aerial photos since 1765, and old photographs laid over the same view today.
- **Wildlife.** Plants and animals reported on iNaturalist, by place, year and season.

| On foot at Schloss Bellevue | Hours of direct sun in June |
|---|---|
| ![Walking view of Schloss Bellevue](docs/images/walk.jpg) | ![Map of the hours of direct sun](docs/images/sun-hours.jpg) |

## What it does not do

It is a prototype, not a real-time copy of the park. Each panel says whether a value was measured, estimated or modelled,
and the pages in [`docs/`](docs/) give method and limits. Crown shapes, flowers, street furniture and facades are illustrations.
Train and bus positions are estimated from timetables and delays. The tree register has gaps, so tree counts are not totals
for the whole park. The German texts have not been checked by a second reader.

## Run it

The processed data is in the repository, so the map needs only Node.js 22.12 or newer:

```bash
cd web
npm install
npm run dev        # open the address it prints
npm test
```

To rebuild the data, you need Python 3.11 or newer and about 1.2 GB of downloads:

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -e "pipeline[dev]"
tiergarten all                                        # download, process, check, export
tiergarten --help                                     # every step can also run alone
cd pipeline && pytest && ruff check . && ruff format --check .
```

## How it is built

```
pipeline/         Python: download, clip, check, analyse, export      GeoPandas, Rasterio, Shapely, Numba
data/processed/   the layers in EPSG:25833, ready for QGIS
web/              the map, plain files without a server               React, TypeScript, MapLibre GL, Three.js
docs/             data sources, architecture, one page per topic
```

In `web/src`, `map/` holds the flat map, `scene/` the 3D models, `walk/` the walk, and `analysis/`, `history/`, `live/`,
`sightings/` and `places/` one subject each. Start with [the architecture](docs/architecture.md) and
[the data inventory](docs/data-inventory.md).

## Licence and credits

The code is under the [MIT licence](LICENSE). **The data and photos are not.** They keep their own licences, listed in
[DATA_LICENSES.md](DATA_LICENSES.md). More than half of the wildlife records allow non-commercial use only.

Data: Geoportal Berlin, © OpenStreetMap contributors, Overture Maps Foundation, Deutscher Wetterdienst, Copernicus Sentinel,
U.S. Geological Survey, iNaturalist and Pl@ntNet through GBIF, VBB.
