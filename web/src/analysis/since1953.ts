/**
 * Which of today's trees stand on ground that was open in the aerial photo of June 1953.
 * The pipeline (since1953.py) compares them; this file colours the tree dots and lays the photo under them.
 */
import type { ExpressionSpecification, Map as MapLibre } from "maplibre-gl";
import { type Corners, dataUrl, load } from "../data/data.ts";

export type SinceMode = "off" | "photo" | "map";
export type Ground = "o" | "u" | "w";

export interface SinceStats {
  trees: number;
  counts: Record<Ground, number>;
  open_percent: number;
  compare: { dark_from: number; open_percent: number }[];
  clear_m: number;
  early: { before: number; trees: number; open: number; open_percent: number };
  later: { from: number; open_percent: number };
  corners: Corners;
  /** One letter per tree, in the order of trees.json. */
  found: string;
}
export interface SinceView { stats: SinceStats; mode: "photo" | "map" }

export const GROUND: Record<Ground, { label: string; long: string; colour: string }> = {
  o: { label: "Open ground in 1953", long: "Open ground", colour: "#ffb01f" },
  u: { label: "Can't tell", long: "Can't tell, dark places nearby", colour: "#7d93a6" },
  w: { label: "By water, not judged", long: "By water, not judged", colour: "#2f7fd6" },
};

const painted = new WeakSet<MapLibre>();
/** Hands every tree its letter once. */
export function tellSince(map: MapLibre, { found }: SinceStats) {
  if (painted.has(map)) return;
  painted.add(map);
  [...found].forEach((ground, id) => map.setFeatureState({ source: "trees", id }, { ground }));
}

export const sinceColours = ["match", ["coalesce", ["feature-state", "ground"], "u"],
  "o", GROUND.o.colour, "w", GROUND.w.colour, GROUND.u.colour] as unknown as ExpressionSpecification;

const PHOTO = "photo_1953";
/** Above the drawn paths and areas, below the trees. */
export function showPhoto(map: MapLibre, view: SinceView | null) {
  const on = view?.mode === "photo";
  if (!map.getLayer(PHOTO)) {
    if (!on) return;
    map.addSource(PHOTO, { type: "image", url: dataUrl("history/y1953.jpg"), coordinates: view.stats.corners });
    map.addLayer({ id: PHOTO, type: "raster", source: PHOTO, paint: { "raster-fade-duration": 0 } }, "park-line");
  }
  map.setLayoutProperty(PHOTO, "visibility", on ? "visible" : "none");
}

export const loadSince = () => load<SinceStats>("since_1953.json");
