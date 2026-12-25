# Architecture

## Which tool does what

| Tool | Role |
|---|---|
| Python (GeoPandas, Shapely, Rasterio, Numba) | The pipeline: download, clip, check, analyse, export |
| QGIS | Checking by eye, beside the code. Open `data/processed/tiergarten.gpkg` |
| MapLibre GL JS | The flat map, the terrain and the camera. Free, and needs no account |
| Three.js, inside MapLibre | Buildings, trees, monuments, sun shadows and the walk. Loaded with the 3D view, which is the first one |
| React | Menu, panels and the state of the app |

**Why not CesiumJS?** The park is small and flat, so a globe gains little. MapLibre's style rules suit the design, and Three.js draws
20,000 trees by species, which 3D Tiles would not make simpler. Cesium becomes the better choice if the project loads building
models (BIM) or whole city districts. The pipeline does not depend on the viewer.

**Why no database?** The layers are small enough to load as files, and nothing is asked of a server. PostGIS and an API earn their
place when several people edit the data or questions go beyond the prepared layers.

## How data flows

```
Overture / Sentinel-2          Berlin WFS and Atom
          \                     /
           fetch   -> data/raw         untouched downloads
           process -> EPSG:25833       clip, split, measure in metres
           check   -> stop if broken   geometry, CRS, ids, area sums
           export  -> GeoPackage (QGIS) and GeoJSON (browser)
                                  |
                          web: React + MapLibre
```

## The web app

| Folder in `web/src` | Holds |
|---|---|
| `App.tsx` | The frame, the menu and what is open. A new tool is one entry in `MENU` and one panel |
| `data/` | Loading files once, their types, and the hook `useLoaded` |
| `map/` | The flat map: layers, colours, pins, camera |
| `scene/` | The 3D world: ground, trees, buildings, bridges, monuments, light, snow |
| `walk/` | Moving at eye level, obstacles, routes |
| `analysis/` | One panel and one set of layers per analysis. `topics.tsx` lists them |
| `sightings/`, `history/`, `live/`, `places/` | Wildlife, old maps and photos, weather and traffic, ponds and gardens |
| `i18n/` | English text stands in the code inside `t("...")`, its German in `german.ts`. A test fails when a text has no German |
| `ui/` | Shared panels, icons and styles |

## Hosting

The built map is plain files with relative paths, so it runs from any folder on any web host. GitHub Actions tests every change and
publishes `main` on GitHub Pages. The browser asks the live services itself, so there is no server and no key.

## Decisions worth understanding

- **The first view loads only what it shows.** The 3D scene and the flat map load side by side and share their files. Layers that
  are hidden at first are listed in `ON_DEMAND` in `web/src/map/layers.ts` and load when someone switches them on.
- **Two coordinate systems.** Measuring happens in EPSG:25833, where one unit is one
  metre. Only the exported web files use longitude and latitude.
- **Raw data is never edited.** Every result can be rebuilt with one command.
- **Checks stop the build.** A wrong layer should fail loudly, not appear on the map.
- **No square metre counts twice.** Mapped areas overlap, so land cover is assigned in the
  order water, woodland, shrubs, grass.
- **Missing stays missing.** The pipeline never fills in an attribute.
- **One layer list.** `web/src/map/layers.ts` drives the menu, the colours and the panel.
