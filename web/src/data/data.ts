import type { ClimateStats } from "../analysis/climate.ts";
import type { LayerId } from "../map/layers.ts";

export type Corners = [[number, number], [number, number], [number, number], [number, number]];

export interface ShareClass { label: string; colour: string; percent: number }

export interface Meta {
  built: string;
  bbox: [number, number, number, number];
  stats: {
    park_area_ha: number;
    cover_ha: Record<string, number>;
    cover_percent: Record<string, number>;
    path_km: number;
    path_km_by_surface: Record<string, number>;
    trees_mapped: number;
    trees_by_genus: Record<string, number>;
    trees_with: Record<string, number>;
    official_parcels_ha: number;
    woodland_without_register_ha: number;
    terrain: {
      height_p5_m: number;
      height_p95_m: number;
      slope_classes: ShareClass[];
    };
    canopy: {
      canopy_from_m: number;
      canopy_percent: number;
      compare_from_m: number;
      compare_percent: number;
      gap_canopy_percent: number;
      height_classes: ShareClass[];
      flown: string;
    };
    scene: { estimated_trees: number; crown_per_height: number; crown_ratio_from_trees: number };
    buildings: { count: number; treetop_roofs: number };
    furniture: Record<string, number>;
    climate: ClimateStats;
  };
  trees_revised: string;
  rasters: { zooms: number[]; slope_corners: Corners; vegetation_height_corners: Corners; shade_corners: Corners; sun_hours_corners: Corners; heat_model_corners: Corners; heat_measured_corners: Corners; aerial: { file: string; corners: Corners }[] };
  satellite: { id: string; date: string; corners: Corners };
  sources: { name: string; release: string; licence: string; attribution: string }[];
}

export interface Selection {
  layer: LayerId | "buildings_3d" | "monuments" | "railway" | "runoff_hollows" | "resilience_areas" | "tree_kind_areas" | "risk_areas" | "risk_paths" | "risk_benches";
  featureId: number;
  properties: Record<string, string | number>;
}

export const dataUrl = (file: string) => new URL(`data/${file}`, document.baseURI).href;

/** Reads a data file of the map. */
export async function read<T>(file: string): Promise<T> {
  const response = await fetch(dataUrl(file));
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.json();
}

/** Does something slow once and keeps the answer. After a failure the next call tries again. */
export function once<T>(work: () => Promise<T>): () => Promise<T> {
  let answer: Promise<T> | null = null;
  return () => {
    answer ??= work();
    answer.catch(() => { answer = null; });
    return answer;
  };
}

const files = new Map<string, () => Promise<unknown>>();
/** Reads each file once. */
export function load<T>(file: string): Promise<T> {
  if (!files.has(file)) files.set(file, once(() => read(file)));
  return files.get(file)!() as Promise<T>;
}

export const loadMeta = () => read<Meta>("meta.json");

/** "w123" -> the public OpenStreetMap page of that object */
export function osmLink(id: string): string {
  const kind = { n: "node", w: "way", r: "relation" }[id[0]] ?? "node";
  return `https://www.openstreetmap.org/${kind}/${id.slice(1)}`;
}
