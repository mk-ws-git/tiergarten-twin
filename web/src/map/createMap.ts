/** Sources, limits and first view of the map. */
import { Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { type Meta, dataUrl } from "../data/data.ts";
import { PARK_BOUNDS } from "../places/places.ts";
import { MAP_LAYERS } from "./layers.ts";

setWorkerUrl(workerUrl);

const SOURCES = ["boundary", "vegetation", "water", "paths", "trees", "furniture", "lamps", "flower_beds", "bus_stops",
  "official_parcels", "register_gaps", "context_water", "context_green", "context_roads", "context_buildings"];

/** The flat map with all its layers. Throws where the browser has no WebGL. */
export function createMap(container: HTMLElement, meta: Meta): MapLibre {
  const [west, south, east, north] = meta.bbox;
  // MapLibre wants separate sources for shading and for the 3D surface
  const heights = {
    type: "raster-dem" as const, tiles: [`${dataUrl("terrain/")}{z}/{x}/{y}.png`], encoding: "terrarium" as const,
    tileSize: 512, minzoom: Math.min(...meta.rasters.zooms), maxzoom: Math.max(...meta.rasters.zooms), bounds: meta.bbox,
  };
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
        ...Object.fromEntries(SOURCES.map((id) => [id, { type: "geojson" as const, data: dataUrl(`${id}.json`), generateId: true }])),
        relief: heights,
        ground: heights,
        slope: { type: "image", url: dataUrl("slope.png"), coordinates: meta.rasters.slope_corners },
        vegetation_height: { type: "image", url: dataUrl("vegetation_height.png"), coordinates: meta.rasters.vegetation_height_corners },
        satellite: { type: "image", url: dataUrl("sentinel2.png"), coordinates: meta.satellite.corners },
      },
      layers: MAP_LAYERS,
    },
  });
}
