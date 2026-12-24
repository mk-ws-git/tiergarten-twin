/**
 * Which kinds of trees grow in the park. The pipeline (kinds.py) counts the register's genera and species;
 * this file finds and colours them on the map. Nothing is downloaded until the analysis is switched on.
 */
import type { ExpressionSpecification, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { type Selection, dataUrl, load } from "../data/data.ts";
import { GENUS } from "../map/layers.ts";

export type KindsMode = "off" | "trees" | "areas";

/** Heights and years are the middle value, near_water and in_woodland are percent of the trees. */
export interface Facts { trees: number; percent: number; height_m?: number; planted?: number; near_water: number; in_woodland: number }
export interface Species extends Facts { species: string; de?: string }
export interface Genus extends Facts { genus: string; unnamed: number; species: Species[] }

export interface KindStats {
  trees: number;
  species: number;
  unnamed: number;
  most: { percent: number; species: number };
  up_to: { trees: number; species: number };
  all: Facts;
  water_m: number;
  recent: { from: number; trees: number; genera: { genus: string; percent: number }[] };
  genera: Genus[];
  names: Record<string, string>;
  cells: { count: number; leading: Record<string, number>; middle_species: number };
  least_trees: number;
}

/** A genus ("Quercus") or a species ("Quercus robur") that stands out while the other trees step back. */
export type Pick = string | null;
export interface KindsView { stats: KindStats; mode: "trees" | "areas"; pick: Pick }

const FADED = "#c6c9bb";
const PICKED = "#14532d";
const isSpecies = (pick: string) => pick.includes(" ");
const genusOf = (stats: KindStats, pick: string) =>
  stats.genera.find((g) => g.genus === pick || g.species.some((s) => s.species === pick));

export const genusColour = (genus: string) => (GENUS[genus] ?? GENUS.none).colour;
/** The colour of a genus on the legend. A rarer one has none of its own, so it gets a strong green while it stands alone. */
export function pickColour(stats: KindStats, pick: string): string {
  return GENUS[genusOf(stats, pick)?.genus ?? ""]?.colour ?? PICKED;
}

export function factsOf(stats: KindStats, pick: string): Facts | undefined {
  const genus = genusOf(stats, pick);
  return isSpecies(pick) ? genus?.species.find((s) => s.species === pick) : genus;
}

type Tree = Record<string, string | number>;
export const belongs = (stats: KindStats, pick: string, tree: Tree) =>
  isSpecies(pick) ? stats.names[tree.species] === pick : tree.genus === pick;

/** The same test for the dots of the flat map. */
function isPicked(stats: KindStats, pick: string): ExpressionSpecification {
  return (isSpecies(pick)
    ? ["in", ["get", "species"], ["literal", Object.keys(stats.names).filter((name) => stats.names[name] === pick)]]
    : ["==", ["get", "genus"], pick]) as ExpressionSpecification;
}

export function kindColours({ stats, pick }: KindsView): ExpressionSpecification {
  return (pick ? ["case", isPicked(stats, pick), pickColour(stats, pick), FADED]
    : ["match", ["get", "genus"], ...Object.entries(GENUS).filter(([key]) => key !== "none").flatMap(([key, g]) => [key, g.colour]),
      GENUS.none.colour]) as unknown as ExpressionSpecification;
}

/** Picked trees are larger, so that a single one can be found with the whole park in view. */
export function kindRadius({ stats, pick }: KindsView): ExpressionSpecification {
  const few = pick && (factsOf(stats, pick)?.trees ?? 0) <= 100;
  const near = pick ? ["case", isPicked(stats, pick), few ? 4.5 : 2.4, 1] : 1.6;
  const close = pick ? ["case", isPicked(stats, pick), 9, 6] : 8;
  return ["interpolate", ["exponential", 1.6], ["zoom"], 13, near, 18, close] as unknown as ExpressionSpecification;
}

/** Without outlines, thousands of small dots in the background stay pale. */
export function kindOutline(view: KindsView | null): ExpressionSpecification {
  const usual = view?.pick ? ["case", isPicked(view.stats, view.pick), 0.5, 0] : 0.25;
  return ["case", ["boolean", ["feature-state", "selected"], false], 3, usual] as unknown as ExpressionSpecification;
}

/** Picked trees lie on top. */
export const kindOrder = ({ stats, pick }: KindsView) =>
  pick ? ["case", isPicked(stats, pick), 1, 0] as unknown as ExpressionSpecification : undefined;

/** The colour of one tree in 3D and on foot. */
export function treeKindColour({ stats, pick }: KindsView, tree: Tree): string {
  if (!pick) return genusColour(String(tree.genus));
  return belongs(stats, pick, tree) ? pickColour(stats, pick) : FADED;
}

export const KIND_AREAS = "tree_kind_areas";
const selected = ["boolean", ["feature-state", "selected"], false];
const LAYERS = [
  { id: KIND_AREAS, type: "fill", source: KIND_AREAS, paint: {
    "fill-color": ["match", ["get", "genus_1"], ...Object.entries(GENUS).filter(([key]) => key !== "none").flatMap(([key, g]) => [key, g.colour]), GENUS.none.colour],
    "fill-opacity": 0.85 } },
  { id: `${KIND_AREAS}_line`, type: "line", source: KIND_AREAS, paint: {
    "line-color": ["case", selected, "#0b57d0", "#f7f4ec"], "line-width": ["case", selected, 4, 1.2] } },
] as unknown as LayerSpecification[];

export function showKindAreas(map: MapLibre, on: boolean) {
  if (!map.getSource(KIND_AREAS)) {
    if (!on) return;
    map.addSource(KIND_AREAS, { type: "geojson", data: dataUrl(`${KIND_AREAS}.json`), generateId: true });
    for (const layer of LAYERS) map.addLayer(layer, "park-line");
  }
  for (const { id } of LAYERS) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

/** The hectare under a click, if they are on the map. */
export function kindAreaAt(map: MapLibre, point: { x: number; y: number }): Selection | null {
  if (!map.getLayer(KIND_AREAS) || map.getLayoutProperty(KIND_AREAS, "visibility") === "none") return null;
  const hit = map.queryRenderedFeatures([point.x, point.y], { layers: [KIND_AREAS] })[0];
  return hit ? { layer: KIND_AREAS, featureId: hit.id as number, properties: hit.properties } : null;
}

export const loadKinds = () => load<KindStats>("tree_kinds.json");
