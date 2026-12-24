/**
 * Walks from the stations and bus stops to a place in the park. The pipeline (walks.py) prepares the ways.
 * Three walks for each: the shortest, a gentle one and a shaded one. The last two may be longer.
 */
import type { GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { type Edge, type Reach, type Stand, type Ways, easy, routeTo, standStarts, walkFrom } from "../analysis/access.ts";
import { load } from "../data/data.ts";
import { type PlaceFacts, within } from "../places/placeFacts.ts";

type At = [number, number];
/** As in access.ts, and at the end the percent of it in shade over the hot hours. -1 outside the park, where nobody modelled it. */
export type WalkEdge = [a: number, b: number, metres: number, kind: number, slope: number, surface: string, steps: 0 | 1, park: 0 | 1, line: number[], shade: number];
export type StopKind = "train" | "subway" | "bus";
export interface Stop {
  name: string;
  kinds: StopKind[];
  at: At;
  /** Where its platforms meet the ways, each `off` metres from the mapped position. */
  starts: { edge: number; along: number; off: number }[];
}
export interface WalkNet extends Ways<WalkEdge> { stops: Stop[]; hot_hours: [number, number]; slope_limits: [number, number] }
/** A station and its bus stop can share a name. */
export const stopId = ({ name, kinds }: Pick<Stop, "name" | "kinds">) => (kinds[0] === "bus" ? `bus ${name}` : name);
/** The id of a bus stop by its name on the map, which walks.py shortens the same way. Null where people can only get off. */
export const busStopId = (name: string): string | null => (name === "Hier Nur Ausstieg" ? null
  : stopId({ name: name.replace(/^Berlin /, "").replace(/^(S\+U|U|S) /, "").replace("/ ", "/"), kinds: ["bus"] }));
export const loadWalks = () => load<WalkNet>("walks.json");

export type Wish = "short" | "gentle" | "shaded";
export const WISHES: Record<Wish, string> = { short: "Shortest", gentle: "Gentle", shaded: "Shaded" };

/** How many metres someone would rather walk than one metre of each class: easy, middle, loose, hard, not known. A choice of ours. */
const EFFORT = [1, 1.2, 1.6, 5, 1.3];
const STEPS = 20;
/** One metre in the sun counts as three in the shade. Also ours. Where shade is not known, a metre counts as half in the sun. */
const SUN = 2;
const COSTS: Record<Wish, (edge: WalkEdge) => number> = {
  short: (edge) => edge[2],
  gentle: (edge) => edge[2] * (edge[6] ? STEPS : EFFORT[edge[3]]),
  shaded: (edge) => edge[2] * (1 + SUN * (edge[9] < 0 ? 0.5 : 1 - edge[9] / 100)),
};

const nodePlaces = new WeakMap<WalkNet, At[]>();
function placesOf(net: WalkNet): At[] {
  let found = nodePlaces.get(net);
  if (!found) {
    found = Array.from({ length: net.nodes }, (): At => [0, 0]);
    for (const [a, b, , , , , , , line] of net.edges) {
      found[a] = [line[0], line[1]];
      found[b] = [line.at(-2)!, line.at(-1)!];
    }
    nodePlaces.set(net, found);
  }
  return found;
}

/** Where a walk may end: anywhere at the edge of a pond, garden or drawn area, but at the middle of a spot. */
export function endsOf(net: WalkNet, place: PlaceFacts): number[] {
  const places = placesOf(net);
  const inside = place.kind === "spot" ? [] : places.flatMap((at, node) => (within(at, place.zone) ? [node] : []));
  if (inside.length) return inside;
  const shrink = Math.cos((place.centre[1] * Math.PI) / 180);
  const away = ([lon, lat]: At) => Math.hypot((lon - place.centre[0]) * shrink, lat - place.centre[1]);
  return [places.reduce((best, at, node) => (away(at) < away(places[best]) ? node : best), 0)];
}

/** Metres from a place to every stop, by the shortest walk. Nearest first. */
export function stopsBy(net: WalkNet, ends: number[]): { stop: Stop; metres: number }[] {
  const { metres } = walkFrom(net, ends.map((node): [number, number] => [node, 0]));
  return net.stops.map((stop) => ({ stop, metres: Math.min(...stop.starts.map(({ edge, along, off }) => {
    const [a, b, length] = net.edges[edge];
    return off + Math.min(metres[a] + along, metres[b] + length - along);
  })) })).filter((found) => Number.isFinite(found.metres)).sort((a, b) => a.metres - b.metres);
}

export interface Walk {
  metres: number;
  /** Percent of the walk that is paved and gentle, and percent where surface or slope is not known. */
  easy: number;
  unclear: number;
  steps: number;
  /** Percent of the metres in the park that lie in shade, and those metres. */
  shaded: number | null;
  park_m: number;
  /** From the stop to the place. */
  route: At[];
}

/** The point `along` metres into a way. */
function pointOn(edge: Edge, along: number): At {
  const line = edge[8];
  const shrink = Math.cos((line[1] * Math.PI) / 180);
  const pieces = Array.from({ length: line.length / 2 - 1 }, (_, i) => Math.hypot((line[2 * i + 2] - line[2 * i]) * shrink, line[2 * i + 3] - line[2 * i + 1]));
  let left = (Math.min(1, along / edge[2]) || 0) * pieces.reduce((sum, piece) => sum + piece, 0);
  let i = 0;
  while (i < pieces.length - 1 && left > pieces[i]) left -= pieces[i++];
  const t = pieces[i] ? left / pieces[i] : 0;
  return [line[2 * i] + t * (line[2 * i + 2] - line[2 * i]), line[2 * i + 1] + t * (line[2 * i + 3] - line[2 * i + 1])];
}

/** The ways used to reach a node, and the node where they began. */
function traceBack(net: WalkNet, reach: Reach, end: number): { edges: WalkEdge[]; first: number } {
  const edges: WalkEdge[] = [];
  let at = end;
  while (reach.by[at] >= 0) {
    const edge = net.edges[reach.by[at]];
    edges.push(edge);
    at = edge[1] === at ? edge[0] : edge[1];
  }
  return { edges, first: at };
}

/** The best walk of one kind from a stop to any of the ends, or null if no way leads there. */
export function walkTo(net: WalkNet, stop: Stop, ends: number[], wish: Wish): Walk | null {
  const cost = COSTS[wish];
  // Each platform with its way to both ends of the piece it lies on
  const starts = stop.starts.flatMap(({ edge, along, off }) => {
    const way = net.edges[edge], stand: Stand = { edge, along, off, at: pointOn(way, along) };
    return standStarts(net, stand).map(([node, metres]) => ({ node, metres, stand, cost: off + (way[2] ? (metres / way[2]) * cost(way) : 0) }));
  });
  const reach = walkFrom(net, starts.map((start): [number, number] => [start.node, start.cost]), cost);
  const end = ends.reduce((best, node) => (reach.metres[node] < reach.metres[best] ? node : best), ends[0]);
  if (!Number.isFinite(reach.metres[end])) return null;
  const { edges, first } = traceBack(net, reach, end);
  const start = starts.filter(({ node }) => node === first).reduce((best, one) => (one.cost < best.cost ? one : best));
  const pieces: [edge: WalkEdge, metres: number][] = [...edges.map((edge): [WalkEdge, number] => [edge, edge[2]]), [net.edges[start.stand.edge], start.metres]];
  const sum = (of: (edge: WalkEdge) => number) => pieces.reduce((all, [edge, metres]) => all + of(edge) * metres, 0);
  const ways = sum(() => 1), park_m = sum((edge) => (edge[9] >= 0 ? 1 : 0));
  return {
    metres: ways + start.stand.off, park_m,
    easy: ways ? (100 * sum((edge) => (easy(edge) ? 1 : 0))) / ways : 0,
    unclear: ways ? (100 * sum((edge) => (edge[3] === 4 ? 1 : 0))) / ways : 0,
    steps: pieces.filter(([edge, metres]) => edge[6] && metres).length,
    shaded: park_m ? sum((edge) => Math.max(0, edge[9])) / park_m : null,
    route: routeTo(net, reach, end, start.stand).reverse(),
  };
}

const SOURCE = "stop-walk";
const wide = (from: number, to: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 12.5, from / 2, 14, from, 18, to];
const layout = { "line-cap": "round", "line-join": "round" };
const layers = [
  { id: "stop-walk-case", type: "line", source: SOURCE, layout, paint: { "line-color": "#ffffff", "line-width": wide(8, 19) } },
  { id: "stop-walk", type: "line", source: SOURCE, layout, paint: { "line-color": "#0b57d0", "line-width": wide(4.5, 11) } },
  { id: "stop-walk-start", type: "circle", source: SOURCE, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": "#ffffff", "circle-radius": 6, "circle-stroke-color": "#0b57d0", "circle-stroke-width": 3 } },
] as unknown as LayerSpecification[];

/** Draws a walk with a ring at the stop, or takes it away. */
export function showWalk(map: MapLibre, route: At[] | null) {
  if (!route && !map.getSource(SOURCE)) return;
  if (!map.getSource(SOURCE)) {
    map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    for (const layer of layers) map.addLayer(layer);
  }
  for (const { id } of layers) map.moveLayer(id);   // above what was added since, such as the ground of the 3D view
  map.getSource<GeoJSONSource>(SOURCE)!.setData({ type: "FeatureCollection", features: route ? [
    { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route } },
    { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: route[0] } },
  ] : [] });
}
