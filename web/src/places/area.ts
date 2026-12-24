/**
 * What the twin knows about any spot or drawn area. The ponds and gardens get their figures from the pipeline
 * (places.py); here the browser works them out the same way, because nobody knows beforehand where someone will tap.
 */
import type { FeatureCollection, MultiPolygon, Point, Polygon } from "geojson";
import type { SpotFile } from "../analysis/climate.ts";
import { loadKinds } from "../analysis/kinds.ts";
import { load } from "../data/data.ts";
import { type PlaceFacts, within } from "./placeFacts.ts";

type At = [number, number];
type Shape = Polygon | MultiPolygon;
type Shapes<P = unknown> = FeatureCollection<Shape, P>;

const METRES = 111195;   // per degree of latitude
const shrink = (lat: number) => Math.cos((lat * Math.PI) / 180);

export const RADII = [25, 50, 100] as const;
export type Radius = (typeof RADII)[number];

export function circle([lon, lat]: At, radius: number): Polygon {
  const ring = Array.from({ length: 49 }, (_, i): At => {
    const turn = (2 * Math.PI * (i % 48)) / 48;
    return [lon + (radius * Math.cos(turn)) / (METRES * shrink(lat)), lat + (radius * Math.sin(turn)) / METRES];
  });
  return { type: "Polygon", coordinates: [ring] };
}

export function areaOf({ coordinates: [ring] }: Polygon): number {
  const k = METRES * METRES * shrink(ring[0][1]);
  return Math.abs(ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    return sum + (x - ring[0][0]) * (ny - ring[0][1]) - (nx - ring[0][0]) * (y - ring[0][1]);
  }, 0)) * k / 2;
}

/** Whether two sides of a drawn area cross, which would leave it without a clear inside. */
export function crosses(corners: At[]): boolean {
  const side = (a: At, b: At, c: At) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const n = corners.length;
  const sides = corners.map((corner, i) => [corner, corners[(i + 1) % n]]);
  return sides.some(([a, b], i) => sides.some(([c, d], j) => j > i + 1 && !(i === 0 && j === n - 1)
    && side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)));
}

const rings = (shape: Shape) => (shape.type === "Polygon" ? shape.coordinates : shape.coordinates.flat()) as At[][];
export function boundsOf(shape: Shape): [west: number, south: number, east: number, north: number] {
  const points = rings(shape).flat();
  const [lon, lat] = [0, 1].map((axis) => points.map((p) => p[axis]));
  return [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)];
}

/** Evenly spread points inside a shape, at most `apart` metres from each other. Shares of area are counted with them. */
export function spread(shape: Shape, apart = 3): At[] {
  const [west, south, east, north] = boundsOf(shape);
  const [wide, high] = [(east - west) * shrink(south) * METRES, (north - south) * METRES];
  const step = Math.min(apart, Math.sqrt((wide * high) / 4000));
  const [columns, rows] = [Math.max(1, Math.ceil(wide / step)), Math.max(1, Math.ceil(high / step))];
  const points: At[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const at: At = [west + ((c + 0.5) / columns) * (east - west), south + ((r + 0.5) / rows) * (north - south)];
    if (within(at, shape)) points.push(at);
  }
  return points;
}

/** Only the shapes whose box touches the points, so that the rest need no closer look. */
function touching<P>(shapes: Shapes<P>, points: At[]) {
  if (!points.length) return [];
  const [west, south, east, north] = boundsOf({ type: "Polygon", coordinates: [points] });
  return shapes.features.filter(({ geometry }) => {
    const [w, s, e, n] = boundsOf(geometry);
    return w <= east && e >= west && s <= north && n >= south;
  });
}

export interface Rain {
  /** Percent of the ground that lies in a hollow. */
  percent: number;
  /** The deepest hollow that reaches into the area. */
  deepest: { depth_cm: number; area_m2: number; fill_mm: number; agree_percent: number } | null;
}
export function rainIn(hollows: Shapes<NonNullable<Rain["deepest"]>>, points: At[]): Rain {
  const near = touching(hollows, points);
  const hit = new Set<(typeof near)[number]>();
  const low = points.filter((at) => near.filter(({ geometry }) => within(at, geometry)).map((hollow) => hit.add(hollow)).length > 0);
  const deepest = [...hit].sort((a, b) => b.properties.depth_cm - a.properties.depth_cm)[0];
  return { percent: points.length ? (100 * low.length) / points.length : 0, deepest: deepest?.properties ?? null };
}

export function shareIn(shapes: Shapes, points: At[]): number {
  const near = touching(shapes, points);
  return points.length ? points.filter((at) => near.some(({ geometry }) => within(at, geometry))).length / points.length : 0;
}

export type Tree = { species?: string; planted?: number; height_m?: number };
const middle = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b), half = sorted.length >> 1;
  return Math.trunc(sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2);
};
/** The same figures as places.py writes. `names` leads from a garden form to its species. */
export function treesIn(trees: FeatureCollection<Point, Tree>, names: Record<string, string>, shape: Shape, gap: number, top = 5): PlaceFacts["trees"] {
  const [west, south, east, north] = boundsOf(shape);
  const near = trees.features.filter(({ geometry: { coordinates: [lon, lat] } }) => lon >= west && lon <= east && lat >= south && lat <= north && within([lon, lat], shape));
  const kinds = new Map<string, number>();
  for (const { properties: { species } } of near) {
    const kind = species && names[species];
    if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
  }
  const planted = near.flatMap(({ properties: { planted } }) => planted ?? []), heights = near.flatMap(({ properties: { height_m } }) => height_m ?? []);
  return {
    count: near.length, species: kinds.size, gap_percent: Math.round(100 * gap),
    top: [...kinds].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).slice(0, top),
    ...(planted.length && { planted_median: middle(planted), planted_known: planted.length }),
    ...(heights.length && { tallest_m: Math.trunc(Math.max(...heights)) }),
  };
}

const RADIUS = 6378137;
/** Mean of the climate grid over a shape. Every cell counts that the shape reaches, found with the spread points. */
export function meanIn(file: SpotFile, layer: keyof SpotFile["layers"], points: At[]): number | null {
  const [west, south, east, north] = file.bounds;
  const { low, step, values } = file.layers[layer];
  const cells = new Set<number>();
  for (const [lon, lat] of points) {
    const x = (RADIUS * lon * Math.PI) / 180, y = RADIUS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    const [column, row] = [Math.floor(((x - west) / (east - west)) * file.columns), Math.floor(((north - y) / (north - south)) * file.rows)];
    if (column >= 0 && column < file.columns && row >= 0 && row < file.rows) cells.add(row * file.columns + column);
  }
  const codes = atob(values);
  const known = [...cells].map((cell) => codes.charCodeAt(cell)).filter((code) => code !== file.nothing);
  return known.length ? Math.round(10 * (low + (step * known.reduce((sum, code) => sum + code, 0)) / known.length)) / 10 : null;
}

type Corners = [At, At, At, At];
/** Metres from the north-west corner of the old pictures, whose corners run clockwise from there. The frame is nearly a parallelogram. */
export function toPicture([lon, lat]: At, [nw, ne, , sw]: Corners, [width, height]: At): At {
  const [ax, ay] = [ne[0] - nw[0], ne[1] - nw[1]], [bx, by] = [sw[0] - nw[0], sw[1] - nw[1]];
  const [x, y] = [lon - nw[0], lat - nw[1]], whole = ax * by - ay * bx;
  return [((x * by - y * bx) / whole) * width, ((ax * y - ay * x) / whole) * height];
}

export interface Ask { ground?: string; shape: Polygon; centre: At; /** Metres, for a spot. Null for a drawn area. */ radius: Radius | null }
export const askSpot = (centre: At, radius: Radius, ground?: string): Ask => ({ ground, centre, radius, shape: circle(centre, radius) });
export function askArea(corners: At[]): Ask {
  const shape: Polygon = { type: "Polygon", coordinates: [[...corners, corners[0]]] };
  const [west, south, east, north] = boundsOf(shape);
  return { shape, radius: null, centre: [(west + east) / 2, (south + north) / 2] };
}

export const loadHollows = () => load<Shapes<NonNullable<Rain["deepest"]>>>("runoff_hollows.json");

/** Below this share of the area inside the park, the panel says that the rest is not counted. */
const NEARLY_ALL = 0.97;

/** The park without its holes: lawns can be holes in the mapped outline, so only its outer edge counts. */
async function parkOutline(): Promise<Shapes> {
  const park = await load<Shapes>("boundary.json");
  return { ...park, features: park.features.map((feature) => {
    const parts = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    return { ...feature, geometry: { type: "MultiPolygon", coordinates: parts.map(([ring]) => [ring]) } };
  }) };
}
export const inPark = async (at: At): Promise<boolean> => shareIn(await parkOutline(), [at]) > 0;

/** Everything about a spot or area, in the form of a pond or garden. Null if none of it lies in the park. */
export async function factsFor({ shape, centre, radius, ground }: Ask): Promise<PlaceFacts | null> {
  const [park, trees, kinds, gaps, climate, frame] = await Promise.all([
    parkOutline(), load<FeatureCollection<Point, Tree>>("trees.json"), loadKinds(), load<Shapes>("register_gaps.json"),
    load<SpotFile>("climate_spots.json"), load<{ size_m: At; corners: Corners }>("history/history.json"),
  ]);
  const points = spread(shape);
  const share = shareIn(park, points);
  if (!share) return null;
  const [west, south, east, north] = boundsOf(shape);
  const [x, y] = toPicture([(west + east) / 2, (south + north) / 2], frame.corners, frame.size_m);
  const [wide, high] = [(east - west) * METRES * shrink(south), (north - south) * METRES];
  const name = radius ? "This spot" : "Your area";
  return {
    id: radius ? "spot" : "area", name, name_de: name, named: true, kind: radius ? "spot" : "area", centre, area_m2: Math.round(areaOf(shape)),
    trees: treesIn(trees, kinds.names, shape, shareIn(gaps, points)),
    heat: { measured: meanIn(climate, "measured", points), model: meanIn(climate, "model", points), sun_hours: meanIn(climate, "sun_hours", points) },
    history: { fact: null, seen: [], look: [Math.round(x), Math.round(y), Math.round(Math.max(wide + 50, (high + 50) * (4 / 3), 160))] },
    outline: shape, zone: shape, ground, radius, beyond_park: share < NEARLY_ALL,
  };
}

/** Whether a cut from an old plan holds nothing but its empty paper. `pixels` are red, green, blue and alpha in turn. */
export function blank(pixels: ArrayLike<number>): boolean {
  const paper = [239, 233, 219];
  let empty = 0;
  for (let i = 0; i < pixels.length; i += 4) if (paper.every((value, n) => Math.abs(pixels[i + n] - value) < 10)) empty++;
  return empty > 0.97 * (pixels.length / 4);
}
