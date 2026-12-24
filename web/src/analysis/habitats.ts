/**
 * Which patches of the same habitat an animal could reach. The pipeline (habitats.py) prepares the
 * patches and the shortest lines between them; this file sorts the lines into links and gaps for the
 * chosen distance and draws the result. Nothing is downloaded until a habitat is chosen.
 */
import type { FeatureCollection, LineString, MultiPolygon, Polygon } from "geojson";
import type { GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { read } from "../data/data.ts";

export type HabitatId = "woodland" | "meadow" | "meadow_lawn" | "ponds";

export interface Patch {
  n: number;
  type: string;
  code: string;
  method: string;
  mapped_parts: number;
  area_m2?: number;   // missing where the map has only a line or a point
  in_park: boolean;
  in_park_m2: number;
}
export interface Line { a: number; b: number; metres: number; blocked: boolean }
export interface Network {
  patches: FeatureCollection<Polygon | MultiPolygon, Patch>;
  lines: FeatureCollection<LineString, Line>;
}

export const LONGEST = 300;
export const HABITATS: Record<HabitatId, { label: string; colour: string; reach: number; onFoot: boolean }> = {
  woodland: { label: "Woodland", colour: "#1f6b3d", reach: 46, onFoot: false },
  meadow: { label: "Meadow and tall herbs", colour: "#7a3f98", reach: 150, onFoot: false },
  meadow_lawn: { label: "The same, with species-rich lawns", colour: "#7a3f98", reach: 150, onFoot: false },
  ponds: { label: "Ponds and ditches", colour: "#1766b8", reach: 100, onFoot: true },
};
export const APART = "#e0a11b";
export const GAP = "#c4281a";
export const LINK = "#1e2620";

export interface Reached {
  /** For every patch the group it belongs to. 0 is the group with the most habitat inside the park. */
  group: number[];
  /** Square metres inside the park and number of patches, for every group that touches the park. */
  groups: { m2: number; patches: number }[];
  /** For every line: does it join its two patches at this distance? */
  link: boolean[];
}

/** Patches joined by lines of at most `reach` metres that cross no barrier. */
export function reachable({ patches, lines }: Network, reach: number): Reached {
  const parent = patches.features.map((_, i) => i);
  const leader = (n: number): number => (parent[n] === n ? n : (parent[n] = leader(parent[n])));
  const link = lines.features.map(({ properties: l }) => !l.blocked && l.metres <= reach);
  lines.features.forEach(({ properties: l }, i) => { if (link[i]) parent[leader(l.a)] = leader(l.b); });

  const found = new Map<number, { m2: number; patches: number; inPark: boolean }>();
  patches.features.forEach(({ properties: p }, i) => {
    const sum = found.get(leader(i)) ?? { m2: 0, patches: 0, inPark: false };
    found.set(leader(i), { m2: sum.m2 + p.in_park_m2, patches: sum.patches + 1, inPark: sum.inPark || p.in_park });
  });
  // Groups outside the park are only stepping stones, so they come last and are not counted
  const order = [...found].sort(([, x], [, y]) => Number(y.inPark) - Number(x.inPark) || y.m2 - x.m2);
  const rank = new Map(order.map(([key], i) => [key, i]));
  return {
    group: parent.map((_, i) => rank.get(leader(i))!),
    groups: order.filter(([, g]) => g.inPark).map(([, { m2, patches: count }]) => ({ m2, patches: count })),
    link,
  };
}

const PATCHES = "habitat_patches", LINES = "habitat_lines";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const width = (from: number, to: number) => ["interpolate", ["linear"], ["zoom"], 13, from, 18, to];
const isGap = ["!", ["get", "link"]];
const layers = [
  { id: PATCHES, type: "fill", source: PATCHES, paint: { "fill-color": ["get", "colour"], "fill-opacity": ["case", ["get", "in_park"], 0.85, 0.5] } },
  // Many ponds and meadows are only a few pixels wide on a phone. The outline keeps them visible
  { id: "habitat_outline", type: "line", source: PATCHES, paint: { "line-color": ["get", "colour"], "line-width": width(1.6, 1) } },
  { id: "habitat_chosen", type: "line", source: PATCHES, filter: ["get", "chosen"], paint: { "line-color": "#0b57d0", "line-width": 4 } },
  { id: "habitat_chosen_line", type: "line", source: LINES, filter: ["get", "chosen"], paint: { "line-color": "#0b57d0", "line-width": width(9, 14) } },
  { id: "habitat_case", type: "line", source: LINES, paint: { "line-color": "#ffffff", "line-width": width(4, 7) } },
  { id: "habitat_links", type: "line", source: LINES, filter: ["get", "link"], paint: { "line-color": LINK, "line-width": width(1.8, 3.5) } },
  { id: "habitat_gaps", type: "line", source: LINES, filter: isGap, paint: { "line-color": GAP, "line-width": width(2.4, 4.5), "line-dasharray": [2, 1.2] } },
] as unknown as LayerSpecification[];

export interface HabitatHit { kind: "patch" | "line"; index: number }
export interface HabitatView { id: HabitatId; network: Network; reached: Reached; hit: HabitatHit | null }

export function showHabitats(map: MapLibre, view: HabitatView | null) {
  if (!map.getSource(PATCHES)) {
    if (!view) return;
    for (const id of [PATCHES, LINES]) map.addSource(id, { type: "geojson", data: EMPTY });
    for (const layer of layers) map.addLayer(layer, "park-line");
  }
  for (const { id } of layers) map.setLayoutProperty(id, "visibility", view ? "visible" : "none");
  if (!view) return;
  const { network: { patches, lines }, reached, hit } = view;
  const chosen = (kind: HabitatHit["kind"], index: number) => hit?.kind === kind && hit.index === index;
  const { colour } = HABITATS[view.id];
  const add = (source: string, data: FeatureCollection, extra: (index: number) => object) =>
    map.getSource<GeoJSONSource>(source)!.setData({
      ...data, features: data.features.map((f, i) => ({ ...f, properties: { ...f.properties, index: i, ...extra(i) } })),
    });
  add(PATCHES, patches, (i) => ({ chosen: chosen("patch", i), colour: reached.group[i] === 0 ? colour : APART }));
  add(LINES, lines, (i) => ({ chosen: chosen("line", i), link: reached.link[i] }));
}

/** The line or patch under a tap. Lines are thin, so they win within a finger's width. */
export function habitatAt(map: MapLibre, { x, y }: { x: number; y: number }): HabitatHit | null {
  const near = (id: string, reach: number) =>
    map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: [id] })[0]?.properties.index as number | undefined;
  const line = near("habitat_case", 7);
  if (line !== undefined) return { kind: "line", index: line };
  const patch = near(PATCHES, 1) ?? near(PATCHES, 7);
  return patch === undefined ? null : { kind: "patch", index: patch };
}

const loaded = new Map<HabitatId, Promise<Network>>();

export function loadHabitat(id: HabitatId): Promise<Network> {
  let network = loaded.get(id);
  if (!network) {
    network = Promise.all([read<Network["patches"]>(`habitat_${id}.json`), read<Network["lines"]>(`habitat_${id}_lines.json`)])
      .then(([patches, lines]) => ({ patches, lines }));
    network.catch(() => loaded.delete(id));   // the next choice tries again
    loaded.set(id, network);
  }
  return network;
}
