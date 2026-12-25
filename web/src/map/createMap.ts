/** Sources, limits and first view of the map. */
import { type GeoJSONSource, ImageSource, Map as MapLibre, addProtocol, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { type Meta, dataUrl, load } from "../data/data.ts";
import { PARK_BOUNDS } from "../places/places.ts";
import { MAP_LAYERS, ON_DEMAND } from "./layers.ts";

setWorkerUrl(workerUrl);

/** The 3D scene needs these too. The map takes them from there, because two requests at once would download them twice. */
const SHARED = ["boundary", "vegetation", "water", "trees", "furniture", "lamps", "flower_beds", "bus_stops", "context_water"];
addProtocol("shared", async ({ url }) => ({ data: await load<object>(url.slice("shared://".length)) }));
const OWN = ["paths", "context_green", "context_roads", "context_buildings"];
const NOTHING = { type: "FeatureCollection" as const, features: [] };
const CLEAR = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";   // one transparent pixel

/** The flat map with all its layers. Throws where the browser has no WebGL. */
export function createMap(container: HTMLElement, meta: Meta): MapLibre {
  const [west, south, east, north] = meta.bbox;
  // MapLibre wants separate sources for shading and for the 3D surface
  const heights = {
    type: "raster-dem" as const, tiles: [`${dataUrl("terrain/")}{z}/{x}/{y}.webp`], encoding: "terrarium" as const,
    tileSize: 512, minzoom: Math.min(...meta.rasters.zooms), maxzoom: Math.max(...meta.rasters.zooms), bounds: meta.bbox,
  };
  const corners = { slope: meta.rasters.slope_corners, vegetation_height: meta.rasters.vegetation_height_corners, satellite: meta.satellite.corners };
  return new MapLibre({
    container,
    // Shadows and smooth edges need this from the start
    canvasContextAttributes: { antialias: true },
    bounds: PARK_BOUNDS,
    // Phones have up to 3 pixels per point. Leaves and ripples need the time more than the third one
    pixelRatio: Math.min(window.devicePixelRatio, 2),
    maxBounds: [[west - 0.04, south - 0.04], [east + 0.04, north + 0.04]],
    minZoom: 12,
    maxPitch: 82,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        ...Object.fromEntries([...SHARED, ...OWN].map((id) => [id, { type: "geojson" as const, data: SHARED.includes(id) ? `shared://${id}.json` : dataUrl(`${id}.json`), generateId: true }])),
        // Hidden at first, so they stay empty until `fill` loads them
        ...Object.fromEntries(Object.keys(ON_DEMAND).map((id) => [id, id in corners
          ? { type: "image" as const, url: CLEAR, coordinates: corners[id as keyof typeof corners] } : { type: "geojson" as const, data: NOTHING, generateId: true }])),
        relief: heights,
        ground: heights,
      },
      layers: MAP_LAYERS,
    },
  });
}

const filled = new WeakMap<MapLibre, Set<string>>();
/** Loads a layer that is hidden at first, the first time it is shown. */
export function fill(map: MapLibre, id: keyof typeof ON_DEMAND): void {
  if (!filled.has(map)) filled.set(map, new Set());
  const done = filled.get(map)!;
  if (done.has(id)) return;
  done.add(id);
  const source = map.getSource(id);
  const url = dataUrl(ON_DEMAND[id]);
  if (source instanceof ImageSource) source.updateImage({ url });
  else (source as GeoJSONSource).setData(url);
}
