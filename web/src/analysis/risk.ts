/**
 * Where the loss of trees would matter most: signs per hectare, and the paths and benches that would lose their shade.
 * The pipeline (risk.py) works it out; this file only draws the result. Nothing loads until it is opened.
 */
import type { LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { type Selection, dataUrl, load } from "../data/data.ts";

export type RiskMode = "off" | "areas" | "shade";
export type RiskLayer = "risk_areas" | "risk_paths" | "risk_benches";
export type Sign = "low" | "age" | "dry";
interface Shade { path_percent: number; benches: number }

export interface RiskStats {
  day: string;
  hours: [number, number];
  from_percent: Record<Sign, number>;
  age_span: number;
  path_from_percent: number;
  bench_from_hours: number;
  hectare_path_m: number;
  all_benches: number;
  low_trees: number;
  canopy_low_percent: number;
  canopy_unknown_percent: number;
  before: Shade;
  after: Shade;
  compare_reach: (Shade & { reach: number })[];
  path_km: number;
  path_half_km: number;
  benches: number;
  hectares: number;
  with: Record<Sign, number>;
  by_signs: number[];
  with_shade: number;
  both: number;
  most: number;
  compare_most: number[];
}
export interface RiskView { stats: RiskStats; mode: "areas" | "shade" }

/** Signs per hectare: first number of each class and its colour. */
export const SIGNS = [
  { from: 0, label: "No sign", colour: "#ddd5bd" },
  { from: 1, label: "1 sign", colour: "#dc9f4f" },
  { from: 2, label: "2 or more", colour: "#a3401a" },
];
export const LOSES_SHADE = "#1d3d5c";
/** Shade that a piece of path would lose, in percent of its area and of the hot hours. */
export const LOST = [
  { from: 10, label: "10 to 24%", colour: "#e3a93c" },
  { from: 25, label: "25 to 49%", colour: "#d4622a" },
  { from: 50, label: "50% or more", colour: "#8a1c14" },
];
export const BENCH = "#1d3d5c";

const selected = ["boolean", ["feature-state", "selected"], false];
const steps = (value: string, classes: { from: number; colour: string }[]) =>
  ["step", ["get", value], classes[0].colour, ...classes.slice(1).flatMap((c) => [c.from, c.colour])];
const widths = (far: number, near: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 13, far, 18, near];

/** Which map layers belong to which view, from the bottom up. */
const LAYERS: Record<"areas" | "shade", LayerSpecification[]> = {
  areas: [
    { id: "risk_areas", type: "fill", source: "risk_areas", paint: { "fill-color": steps("signs", SIGNS), "fill-opacity": 0.85 } },
    { id: "risk_areas_line", type: "line", source: "risk_areas", paint: { "line-color": "#f7f4ec", "line-width": 1.2 } },
    { id: "risk_areas_shade", type: "line", source: "risk_areas", filter: ["==", ["get", "shade"], 1],
      paint: { "line-color": LOSES_SHADE, "line-width": widths(1.6, 4), "line-offset": widths(1.6, 4) } },
    { id: "risk_areas_selected", type: "line", source: "risk_areas",
      paint: { "line-color": "#0b57d0", "line-width": 4, "line-opacity": ["case", selected, 1, 0] } },
  ],
  shade: [
    { id: "risk_paths_selected", type: "line", source: "risk_paths",
      paint: { "line-color": "#0b57d0", "line-width": widths(7, 20), "line-opacity": ["case", selected, 1, 0] } },
    { id: "risk_paths", type: "line", source: "risk_paths", layout: { "line-cap": "round" },
      paint: { "line-color": steps("lost", LOST), "line-width": widths(2.6, 11) } },
    { id: "risk_benches", type: "circle", source: "risk_benches", paint: {
      "circle-color": BENCH, "circle-radius": widths(3.4, 9),
      "circle-stroke-color": ["case", selected, "#0b57d0", "#ffffff"], "circle-stroke-width": ["case", selected, 4, 1.4] } },
  ],
} as unknown as Record<"areas" | "shade", LayerSpecification[]>;

export function showRisk(map: MapLibre, mode: RiskMode) {
  for (const [view, layers] of Object.entries(LAYERS)) {
    for (const layer of layers) {
      const source = "source" in layer ? String(layer.source) : "";
      if (!map.getLayer(layer.id)) {
        if (view !== mode) continue;
        if (!map.getSource(source)) map.addSource(source, { type: "geojson", data: dataUrl(`${source}.json`), generateId: true });
        map.addLayer(layer, "park-line");
      }
      map.setLayoutProperty(layer.id, "visibility", view === mode ? "visible" : "none");
    }
  }
}

/** The bench, piece of path or hectare under a tap. A finger needs some room around the thin ones. */
export function riskAt(map: MapLibre, { x, y }: { x: number; y: number }): Selection | null {
  for (const [id, room] of [["risk_benches", 7], ["risk_paths", 7], ["risk_areas", 0]] as [RiskLayer, number][]) {
    if (!map.getLayer(id) || map.getLayoutProperty(id, "visibility") === "none") continue;
    const hit = map.queryRenderedFeatures([[x - room, y - room], [x + room, y + room]], { layers: [id] })[0];
    if (hit) return { layer: id, featureId: hit.id as number, properties: hit.properties };
  }
  return null;
}

export const loadRisk = () => load<RiskStats>("risk.json");
