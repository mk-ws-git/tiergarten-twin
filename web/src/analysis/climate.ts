/**
 * Shade and summer heat on the map. All pictures and figures were calculated beforehand by the
 * pipeline (pipeline/tiergarten/shade.py and heat.py), so this needs no server.
 */
import type { ImageSource, Map as MapLibre } from "maplibre-gl";
import { type Corners, type Meta, dataUrl, load } from "../data/data.ts";
import { fixed } from "../i18n/language.ts";

export type ClimateView = "off" | "shade" | "sun" | "model" | "measured";

export interface ShadeHour {
  hour: number;
  sun_elevation: number;
  land_percent: number;
  path_percent: number;
  bench_percent: number;
}

/** What the pipeline writes to meta.json under stats.climate */
export interface ClimateStats {
  shade: {
    day: string;
    from_hour: number;
    to_hour: number;
    crown_from: number;
    hours: ShadeHour[];
    sun_classes: { label: string; colour: string; percent: number }[];
    benches: number;
  };
  heat: {
    model: { classes: { label: string; colour: string; percent: number }[]; shady_c: number; sunny_c: number; park_c: number; around_c: number };
    measured: {
      classes: { label: string; colour: string; percent: number }[];
      days: string[]; cell_m: number; cells_compared: number; sun_link_r: number; sunny_minus_shady_c: number; around_c: number;
    };
  };
}

export const SHADE_COLOURS = { tree: "#1d3d5c", building: "#6a3d78" };   // the same as in pipeline/config.yaml
const LAYER = "climate";
const shadeFile = (hour: number) => dataUrl(`shade/${String(hour).padStart(2, "0")}.png`);

function picture(meta: Meta, view: ClimateView, hour: number): { url: string; coordinates: Corners } {
  const { rasters } = meta;
  switch (view) {
    case "sun": return { url: dataUrl("sun_hours.png"), coordinates: rasters.sun_hours_corners };
    case "model": return { url: dataUrl("heat_model.png"), coordinates: rasters.heat_model_corners };
    case "measured": return { url: dataUrl("heat_measured.png"), coordinates: rasters.heat_measured_corners };
    default: return { url: shadeFile(hour), coordinates: rasters.shade_corners };
  }
}

/** One picture at a time is on the map, and it is only downloaded when someone asks for it. */
export function showClimate(map: MapLibre, meta: Meta, view: ClimateView, hour: number) {
  if (view === "off") {
    if (map.getLayer(LAYER)) map.setLayoutProperty(LAYER, "visibility", "none");
    return;
  }
  const next = picture(meta, view, hour);
  const source = map.getSource<ImageSource>(LAYER);
  if (source) source.updateImage(next);
  else {
    map.addSource(LAYER, { type: "image", ...next });
    map.addLayer({ id: LAYER, type: "raster", source: LAYER, paint: { "raster-fade-duration": 0, "raster-resampling": "nearest" } }, "official_parcels");
  }
  map.setPaintProperty(LAYER, "raster-opacity", view === "shade" ? 0.78 : 0.9);
  map.setLayoutProperty(LAYER, "visibility", "visible");
}

export interface Spot { at: [number, number]; sunHours: number | null; modelled: number | null; measured: number | null }

interface Grid { low: number; step: number; values: string }
export interface SpotFile {
  bounds: [number, number, number, number];   // west, south, east, north in web map metres
  columns: number;
  rows: number;
  nothing: number;
  layers: Record<"sun_hours" | "model" | "measured", Grid>;
}

const RADIUS = 6378137;

/** The values stored for one place, or null where nothing is known (outside the area, on water or on a roof). */
export function readSpot(file: SpotFile, [lng, lat]: [number, number]): Spot {
  const [west, south, east, north] = file.bounds;
  const x = RADIUS * lng * Math.PI / 180;
  const y = RADIUS * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const column = Math.floor((x - west) / (east - west) * file.columns);
  const row = Math.floor((north - y) / (north - south) * file.rows);
  const inside = column >= 0 && column < file.columns && row >= 0 && row < file.rows;
  const value = ({ low, step, values }: Grid) => {
    if (!inside) return null;
    // Base64 keeps 3 bytes in 4 letters, so one value can be read without unpacking the whole grid
    const place = row * file.columns + column;
    const code = atob(values.slice(Math.floor(place / 3) * 4, Math.floor(place / 3) * 4 + 4)).charCodeAt(place % 3);
    return code === file.nothing ? null : low + code * step;
  };
  return { at: [lng, lat], sunHours: value(file.layers.sun_hours), modelled: value(file.layers.model), measured: value(file.layers.measured) };
}

export async function spotAt(at: [number, number]): Promise<Spot> {
  return readSpot(await load<SpotFile>("climate_spots.json"), at);
}

/** A difference in degrees, with its sign. */
export const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${fixed(Math.abs(value), 1)}`;
