/**
 * Where rain would run and gather. The pipeline (runoff.py) works it out from the terrain;
 * this file only draws the result. Nothing is downloaded until the layer is switched on.
 */
import type { LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { type Selection, dataUrl, load } from "../data/data.ts";

export interface RainStats {
  hollows: number;
  hollows_sure: number;
  hollow_percent: number;
  ends_percent: { hollow: number; water: number; beyond: number };
  spill_from_100_mm: number;
  path_km: number;
  path_agree_percent: number;
  official: { from_cm: number; hollows_percent: number; park_percent: number };
  ground: { soaks_mm_h: [number, number]; sealed_percent: number };
  model: { runs: number; sure_percent: number; path_from_m2: number; height_error_cm: number };
  terrain_revised: string;
}

export const HOLLOWS = "runoff_hollows";
export const RAIN = {
  steady: { label: "Hollow, steady result", colour: "#00c2e8" },
  unsure: { label: "Hollow, less certain", colour: "#b5ecf5" },
  path: { label: "Possible flow path", colour: "#0a2c8a" },
} as const;

const selected = ["boolean", ["feature-state", "selected"], false];
const width = (from: number, to: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 13, from, 18, to];

const layers = (surePercent: number) => [
  { id: HOLLOWS, type: "fill", source: HOLLOWS, paint: {
    "fill-color": ["case", [">=", ["get", "agree_percent"], surePercent], RAIN.steady.colour, RAIN.unsure.colour], "fill-opacity": 0.85 } },
  { id: "runoff_hollows_line", type: "line", source: HOLLOWS, paint: {
    "line-color": ["case", selected, "#0b57d0", "#075e73"], "line-width": ["case", selected, 3.5, 0.8] } },
  { id: "runoff_paths_case", type: "line", source: "runoff_paths", layout: { "line-cap": "round", "line-join": "round" }, paint: {
    "line-color": "#ffffff", "line-opacity": 0.85, "line-width": width(2.6, 8) } },
  { id: "runoff_paths", type: "line", source: "runoff_paths", layout: { "line-cap": "round", "line-join": "round" }, paint: {
    "line-color": RAIN.path.colour, "line-width": width(1.2, 4) } },
  { id: "runoff_arrows", type: "symbol", source: "runoff_paths", minzoom: 14.5, layout: {
    "symbol-placement": "line", "symbol-spacing": 70, "icon-image": "runoff-arrow", "icon-size": 0.36, "icon-allow-overlap": true, "icon-rotation-alignment": "map" } },
] as unknown as LayerSpecification[];

/** A small arrow head that points along the line. */
function arrow(): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const pen = canvas.getContext("2d")!;
  pen.beginPath();
  pen.moveTo(5, 4); pen.lineTo(29, 16); pen.lineTo(5, 28); pen.closePath();
  pen.fillStyle = RAIN.path.colour;
  pen.strokeStyle = "#ffffff";
  pen.lineWidth = 4;
  pen.lineJoin = "round";
  pen.stroke();
  pen.fill();
  return pen.getImageData(0, 0, 32, 32);
}

export function showRain(map: MapLibre, stats: RainStats | null, on: boolean) {
  if (!map.getSource(HOLLOWS)) {
    if (!on || !stats) return;
    for (const id of [HOLLOWS, "runoff_paths"]) map.addSource(id, { type: "geojson", data: dataUrl(`${id}.json`), generateId: true });
    map.addImage("runoff-arrow", arrow());
    for (const layer of layers(stats.model.sure_percent)) map.addLayer(layer, "park-line");
  }
  for (const { id } of layers(0)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

/** The hollow under a click, if the layer is on. */
export function hollowAt(map: MapLibre, point: { x: number; y: number }): Selection | null {
  if (!map.getLayer(HOLLOWS) || map.getLayoutProperty(HOLLOWS, "visibility") === "none") return null;
  const hit = map.queryRenderedFeatures([point.x, point.y], { layers: [HOLLOWS] })[0];
  return hit ? { layer: HOLLOWS, featureId: hit.id as number, properties: hit.properties } : null;
}

export const loadRain = () => load<RainStats>("runoff_stats.json");
