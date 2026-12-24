/**
 * How the registered trees are likely to cope with drought, judged by their species.
 * The pipeline (resilience.py) matches the species to published scores; this file only draws the result.
 * Nothing is downloaded until the layer is switched on.
 */
import type { ExpressionSpecification, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { type Selection, dataUrl, load } from "../data/data.ts";

export type Tolerance = "low" | "medium" | "high" | "none";
export type ResilienceView = "off" | "trees" | "areas";

/** What is known about one name in the tree register. Empty if the species has no score. */
export interface Rating { class?: Tolerance; score?: number; parents?: string }
interface Largest { name: string; percent: number }
export type Decade = { from: number } & Record<Tolerance, number>;

export interface ResilienceStats {
  trees: number;
  classes: Record<Tolerance, number>;
  limits: [number, number];
  low_if_limit: { limit: number; percent: number }[];
  kinds: ({ species: string; trees: number; percent: number } & Rating)[];
  low_kinds: { species: string; percent: number }[];
  largest: { species: Largest; genus: Largest; family: Largest };
  decades: Decade[];
  postwar: { from: number; to: number; percent: number; low_percent: number };
  before_1945: number;
  cell_m2: number;
  least_trees: number;
  cells: { count: number; half_low: number };
  ratings: Record<string, Rating>;
}

export const TOLERANCE: Record<Tolerance, { label: string; colour: string }> = {
  low: { label: "Low", colour: "#c2410c" },
  medium: { label: "Medium", colour: "#c9a63c" },
  high: { label: "High", colour: "#1f6fb2" },
  none: { label: "No score", colour: "#8d9289" },
};

/** Share of low-tolerance trees per hectare: first percent of each class and its colour. */
export const SHARES = [
  { from: 0, label: "Under 10%", colour: "#dfa35c" },
  { from: 10, label: "10 to 24%", colour: "#cc7431" },
  { from: 25, label: "25 to 49%", colour: "#a34a18" },
  { from: 50, label: "50% or more", colour: "#6b230a" },
];

export const AREAS = "resilience_areas";
const selected = ["boolean", ["feature-state", "selected"], false];
const LAYERS = [
  { id: AREAS, type: "fill", source: AREAS, paint: {
    "fill-color": ["step", ["get", "low_percent"], SHARES[0].colour, ...SHARES.slice(1).flatMap((s) => [s.from, s.colour])], "fill-opacity": 0.85 } },
  { id: "resilience_areas_line", type: "line", source: AREAS, paint: {
    "line-color": ["case", selected, "#0b57d0", "#f7f4ec"], "line-width": ["case", selected, 4, 1.2] } },
] as unknown as LayerSpecification[];

export const toleranceOf = (stats: ResilienceStats, species: string | number): Tolerance => stats.ratings[species]?.class ?? "none";

/** The colour of each tree dot on the flat map. */
export function dotColours(stats: ResilienceStats): ExpressionSpecification {
  const names = (tolerance: Tolerance) => Object.keys(stats.ratings).filter((name) => stats.ratings[name].class === tolerance);
  return ["match", ["get", "species"],
    ...(["low", "medium", "high"] as const).flatMap((t) => [names(t), TOLERANCE[t].colour]),
    TOLERANCE.none.colour] as unknown as ExpressionSpecification;
}

export function showAreas(map: MapLibre, on: boolean) {
  if (!map.getSource(AREAS)) {
    if (!on) return;
    map.addSource(AREAS, { type: "geojson", data: dataUrl(`${AREAS}.json`), generateId: true });
    for (const layer of LAYERS) map.addLayer(layer, "park-line");
  }
  for (const { id } of LAYERS) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

/** The hectare under a click, if the layer is on. */
export function areaAt(map: MapLibre, point: { x: number; y: number }): Selection | null {
  if (!map.getLayer(AREAS) || map.getLayoutProperty(AREAS, "visibility") === "none") return null;
  const hit = map.queryRenderedFeatures([point.x, point.y], { layers: [AREAS] })[0];
  return hit ? { layer: AREAS, featureId: hit.id as number, properties: hit.properties } : null;
}

export const loadResilience = () => load<ResilienceStats>("resilience.json");
