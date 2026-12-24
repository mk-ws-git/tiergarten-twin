/**
 * Walking in the park: times, gentle and paved ways, benches in summer shade.
 * The pipeline (access.py) prepares the network of ways. The shortest walks are found here,
 * in the browser, because they depend on the start and the pace. Loaded only when asked for.
 */
import type { FeatureCollection } from "geojson";
import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { load } from "../data/data.ts";

export type AccessView = "off" | "times" | "ways" | "benches";
export type Pace = "usual" | "slow";
type At = [number, number];

/** Metres per minute. Slow is the average of people of 80 and older in a Swiss study, 0.94 m/s. */
export const PACES: Record<Pace, { label: string; speed: number }> = {
  usual: { label: "5 km/h", speed: 5000 / 60 },
  slow: { label: "3.4 km/h", speed: 0.94 * 60 },
};

/** start node, end node, metres, class, slope in percent (-1: not known), surface, steps, inside the park, lon and lat in turn, then what walks.ts adds */
export type Edge = [number, number, number, number, number, string, 0 | 1, 0 | 1, number[], ...number[]];

export interface Bench { at: At; edge: number; along: number; off: number; shaded: string; state: 0 | 1 | 2; osm_id: string; osm_updated?: string }

export interface AccessStats {
  ways_km: number;
  left_out_km: number;
  entrances: number;
  median_m: number;
  farthest_m: number;
  classes: { label: string; colour: string; km: number; percent: number }[];
  paved_linked_percent: number;
  same_class_percent: number;
  slope_limits: [number, number];
  slope_over_m: number;
  benches: [number, number, number];
  hot_hours: [number, number];
  from_hour: number;
  day: string;
}

export interface Network {
  nodes: number;
  edges: Edge[];
  doors: { at: At; nodes: number[] }[];
  benches: Bench[];
  stats: AccessStats;
}

/** What finding a walk needs. walks.ts brings a wider network of its own. */
export interface Ways<E extends Edge = Edge> { nodes: number; edges: E[] }

/** The classes that a wheelchair or pram can normally use. */
export const easy = (edge: Edge) => edge[3] <= 1;

/** A place on the network: `along` metres into an edge. */
export interface Stand { at: At; edge: number; along: number; off: number }

const METRES = 111320;   // per degree of latitude
const flat = ([lng, lat]: At): At => [lng * METRES * Math.cos((52.514 * Math.PI) / 180), lat * METRES];

/** The nearest point on any way, or null if none lies within `reach` metres. */
export function standAt(net: Network, at: At, reach = 60): Stand | null {
  const [x, y] = flat(at);
  let best: Stand | null = null;
  net.edges.forEach((edge, index) => {
    const line = edge[8];
    let walked = 0;
    for (let i = 2; i < line.length; i += 2) {
      const [ax, ay] = flat([line[i - 2], line[i - 1]]);
      const [bx, by] = flat([line[i], line[i + 1]]);
      const length = Math.hypot(bx - ax, by - ay);
      const t = length ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length ** 2)) : 0;
      const off = Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y);
      if (off <= reach && (!best || off < best.off)) {
        best = { edge: index, along: walked + t * length, off,
          at: [line[i - 2] + t * (line[i] - line[i - 2]), line[i - 1] + t * (line[i + 1] - line[i - 1])] };
      }
      walked += length;
    }
  });
  return best;
}

export interface Reach {
  /** Metres to every node, Infinity where no way leads. */
  metres: Float64Array;
  /** The edge by which each node was reached, or -1 at a start. */
  by: Int32Array;
}

const links = new WeakMap<Ways, number[][]>();
function linksOf(net: Ways): number[][] {
  let found = links.get(net);
  if (!found) {
    found = Array.from({ length: net.nodes }, () => []);
    net.edges.forEach(([a, b], i) => { found![a].push(i); if (b !== a) found![b].push(i); });
    links.set(net, found);
  }
  return found;
}

const metresOf = (edge: Edge) => edge[2];
/** For walks that use easy ways only. */
export const easyMetres = (edge: Edge) => (easy(edge) ? edge[2] : Infinity);

/** Dijkstra's method: always go on from the node that is nearest so far. `starts` are [node, metres already walked].
 *  `cost` can make a way count as longer than it is, or close it with Infinity. The result then counts the same way. */
export function walkFrom<E extends Edge>(net: Ways<E>, starts: [number, number][], cost: (edge: E) => number = metresOf): Reach {
  const metres = new Float64Array(net.nodes).fill(Infinity);
  const by = new Int32Array(net.nodes).fill(-1);
  const near = linksOf(net);
  const heap: [number, number][] = [];   // [metres, node], smallest first
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    while (i && heap[(i - 1) >> 1][0] > item[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
      if (heap[child][0] >= last[0]) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
    return top;
  };
  for (const [node, m] of starts) if (m < metres[node]) { metres[node] = m; push([m, node]); }
  while (heap.length) {
    const [m, node] = pop();
    if (m > metres[node]) continue;
    for (const index of near[node]) {
      const edge = net.edges[index];
      const other = edge[0] === node ? edge[1] : edge[0];
      const there = m + cost(edge);
      if (there < metres[other]) {
        metres[other] = there;
        by[other] = index;
        push([metres[other], other]);
      }
    }
  }
  return { metres, by };
}

export const doorStarts = (net: Network): [number, number][] => net.doors.flatMap((d) => d.nodes.map((n): [number, number] => [n, 0]));

export function standStarts(net: Ways, stand: Stand): [number, number][] {
  const [a, b, length] = net.edges[stand.edge];
  const along = Math.min(stand.along, length);
  return [[a, along], [b, length - along]];
}

/** Metres to a place on the network. */
function metresTo(net: Network, reach: Reach, to: { edge: number; along: number }, from?: Stand): number {
  const [a, b, length] = net.edges[to.edge];
  const along = Math.min(to.along, length);
  const direct = from?.edge === to.edge ? Math.abs(Math.min(from.along, length) - along) : Infinity;
  return Math.min(direct, reach.metres[a] + along, reach.metres[b] + length - along);
}

/** The walk back from a node to the stand, as a line. */
export function routeTo(net: Ways, reach: Reach, node: number, stand: Stand): At[] {
  const line: At[] = [];
  const add = (points: number[], backwards: boolean) => {
    const pairs = Array.from({ length: points.length / 2 }, (_, i): At => [points[2 * i], points[2 * i + 1]]);
    line.push(...(backwards ? pairs.reverse() : pairs));
  };
  let at = node;
  while (reach.by[at] >= 0) {
    const edge = net.edges[reach.by[at]];
    add(edge[8], edge[1] === at);
    at = edge[1] === at ? edge[0] : edge[1];
  }
  // The last piece, from the end of the stand's own edge to the stand
  const own = net.edges[stand.edge];
  let walked = 0;
  const before = [own[8][0], own[8][1]], after: number[] = [];
  for (let i = 2; i < own[8].length; i += 2) {
    const [ax, ay] = flat([own[8][i - 2], own[8][i - 1]]), [bx, by] = flat([own[8][i], own[8][i + 1]]);
    walked += Math.hypot(bx - ax, by - ay);
    (walked < stand.along ? before : after).push(own[8][i], own[8][i + 1]);
  }
  if (own[0] === at) add(before, false);
  else add(after, true);
  line.push(stand.at);
  return line;
}

export interface Answer {
  stand: Stand;
  bench: Bench | null;   // set when the tap was on a bench
  surface: string; slope: number; steps: boolean;
  entrance: { metres: number; route: At[] } | null;
  easyEntrance: { metres: number } | null;
  shadedBench: { metres: number; at: At } | null;   // in shade at every hot hour
}

/** Everything the panel says about one place. */
export function ask(net: Network, stand: Stand, bench: Bench | null = null): Answer {
  const edge = net.edges[stand.edge];
  const all = walkFrom(net, standStarts(net, stand));
  const doors = net.doors.flatMap((d) => d.nodes);
  const nearest = (reach: Reach) => doors.reduce((best, n) => (reach.metres[n] < reach.metres[best] ? n : best), doors[0]);
  const door = nearest(all);
  const smooth = easy(edge) ? walkFrom(net, standStarts(net, stand), easyMetres) : null;
  const smoothMetres = smooth ? smooth.metres[nearest(smooth)] : Infinity;
  let shaded: Answer["shadedBench"] = null;
  for (const b of net.benches) {
    if (b.state !== 0 || b === bench) continue;
    const metres = metresTo(net, all, b, stand) + b.off;
    if (metres < (shaded?.metres ?? Infinity)) shaded = { metres, at: b.at };
  }
  return {
    stand, bench, surface: edge[5], slope: edge[4], steps: edge[6] === 1,
    entrance: Number.isFinite(all.metres[door]) ? { metres: all.metres[door], route: routeTo(net, all, door, stand) } : null,
    easyEntrance: Number.isFinite(smoothMetres) ? { metres: smoothMetres } : null,
    shadedBench: shaded,
  };
}

/** Upper limits in minutes. From one place the walks are longer than from the nearest entrance. */
export const bandsFor = (fromPlace: boolean) => (fromPlace ? [5, 10, 20, 30] : [2, 4, 6, 8]);
export const TIME_COLOURS = ["#f2b63c", "#e8813a", "#cf4a4f", "#94276b", "#45135c"];   // no blue, which is water
export const NO_WAY = "#b9b4a6";
export const BENCH = [
  { label: "In shade at every hour", colour: "#1d3d5c" },
  { label: "In shade at half of them or more", colour: "#5f93b5" },
  { label: "Mostly in the sun", colour: "#f0a01e" },
];

export interface Drawing { view: AccessView; net: Network; pace: Pace; easyOnly: boolean; start: Stand | null; answer: Answer | null }

/** Minutes to the middle of every edge. */
export function edgeMinutes({ net, pace, easyOnly, start }: Pick<Drawing, "net" | "pace" | "easyOnly" | "start">): number[] {
  // Whoever starts on gravel or steps cannot be on paved ways only
  const starts = !start ? doorStarts(net) : easyOnly && !easy(net.edges[start.edge]) ? [] : standStarts(net, start);
  const { metres } = walkFrom(net, starts, easyOnly ? easyMetres : undefined);
  return net.edges.map((edge) => (easyOnly && !easy(edge) ? Infinity : (Math.min(metres[edge[0]], metres[edge[1]]) + edge[2] / 2) / PACES[pace].speed));
}

function wayColours(drawing: Drawing): string[] {
  const { view, net, start } = drawing;
  if (view === "ways") return net.edges.map((edge) => net.stats.classes[edge[3]].colour);
  if (view === "benches") return net.edges.map(() => "#fffdf6");
  const limits = bandsFor(start !== null);
  return edgeMinutes(drawing).map((m) => {
    const band = limits.findIndex((limit) => m < limit);
    return Number.isFinite(m) ? TIME_COLOURS[band < 0 ? limits.length : band] : NO_WAY;
  });
}

const collection = (features: FeatureCollection["features"]): FeatureCollection => ({ type: "FeatureCollection", features });
const point = (at: At, properties = {}) => ({ type: "Feature" as const, properties, geometry: { type: "Point" as const, coordinates: at } });
/** Phones show the whole park at zoom 12.6, where full lines would run together. */
const width = (from: number, to: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 12.5, from / 2, 14, from, 18, to] as ExpressionSpecification;
const round = { "line-cap": "round", "line-join": "round" };
const faint = (inside: number) => ["case", ["get", "park"], inside, 0.4 * inside];

const LAYERS = [
  { id: "access-case", type: "line", source: "access-ways", layout: round, paint: { "line-color": "#ffffff", "line-opacity": faint(0.9), "line-width": width(3.4, 13) } },
  { id: "access-ways", type: "line", source: "access-ways", layout: round, paint: { "line-color": ["get", "colour"], "line-opacity": faint(1), "line-width": width(2, 9) } },
  { id: "access-route-case", type: "line", source: "access-route", layout: round, paint: { "line-color": "#ffffff", "line-width": width(7, 17) } },
  { id: "access-route", type: "line", source: "access-route", layout: round, paint: { "line-color": "#1e2620", "line-width": width(3.5, 9) } },
  { id: "access-doors", type: "circle", source: "access-doors", paint: { "circle-color": "#ffffff", "circle-radius": width(2.6, 8), "circle-stroke-color": "#1e2620", "circle-stroke-width": width(1.6, 2) } },
  { id: "access-benches", type: "circle", source: "access-benches", paint: { "circle-color": ["match", ["get", "state"], 0, BENCH[0].colour, 1, BENCH[1].colour, BENCH[2].colour],
    "circle-radius": width(3.4, 10), "circle-stroke-color": "#ffffff", "circle-stroke-width": width(1.2, 1.6) } },
] as unknown as LayerSpecification[];

/** Put the chosen view on the map, or take it off. */
export function drawAccess(map: MapLibre, drawing: Drawing | null) {
  if (!map.getSource("access-ways")) {
    if (!drawing) return;
    const { net } = drawing;
    map.addSource("access-ways", { type: "geojson", data: collection([]) });
    map.addSource("access-route", { type: "geojson", data: collection([]) });
    map.addSource("access-doors", { type: "geojson", data: collection(net.doors.map((d) => point(d.at))) });
    map.addSource("access-benches", { type: "geojson", data: collection(net.benches.map((b, index) => point(b.at, { state: b.state, index }))) });
    for (const layer of LAYERS) map.addLayer(layer, "dusk");
  }
  const on = {
    "access-doors": drawing?.view === "times" && !drawing.start,
    "access-benches": drawing?.view === "benches",
  } as Record<string, boolean>;
  for (const { id } of LAYERS) map.setLayoutProperty(id, "visibility", (on[id] ?? drawing !== null) ? "visible" : "none");
}

export function colourWays(map: MapLibre, drawing: Drawing) {
  const colours = wayColours(drawing);
  map.getSource<GeoJSONSource>("access-ways")!.setData(collection(drawing.net.edges.map((edge, i) => ({
    type: "Feature", properties: { colour: colours[i], park: edge[7] === 1 },
    geometry: { type: "LineString", coordinates: Array.from({ length: edge[8].length / 2 }, (_, k) => [edge[8][2 * k], edge[8][2 * k + 1]]) },
  }))));
}

export function drawRoute(map: MapLibre, answer: Answer | null) {
  map.getSource<GeoJSONSource>("access-route")!.setData(collection(answer?.entrance
    ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: answer.entrance.route } }] : []));
}

/** The bench under a finger, if benches are shown. */
export function benchUnder(map: MapLibre, net: Network, { x, y }: { x: number; y: number }): Bench | null {
  if (map.getLayoutProperty("access-benches", "visibility") === "none") return null;
  const hits = map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers: ["access-benches"] });
  const away = (index: number) => { const p = map.project(net.benches[index].at); return Math.hypot(p.x - x, p.y - y); };
  const index = hits.map((h) => h.properties.index as number).sort((a, b) => away(a) - away(b))[0];
  return index === undefined ? null : net.benches[index];
}

export const loadNetwork = () => load<Network>("access.json");
