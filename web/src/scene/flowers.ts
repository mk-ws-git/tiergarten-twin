/**
 * The planted beds: what stands where, and how it looks on a day of the year. pipeline/flowerbeds.yaml says which
 * plants are documented for a garden and which are illustrative. Flowering times are typical ones for the plant.
 * The exact spot of every single plant is illustrative.
 */
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type FlowerForm = "rose" | "iris" | "spike" | "daisy" | "umbel" | "grass" | "tulip" | "daffodil" | "low" | "mound"
  | "pelargonium" | "poppy" | "allium" | "candle" | "leafy" | "shrub";
export interface Plant {
  name: string;
  botanical: string;
  form: FlowerForm;
  height: number;
  leaf: string;
  flowers: string[];
  /** First and last day of the usual flowering time. */
  bloom: [number, number];
  habit: "perennial" | "grass" | "bulb" | "evergreen" | "rose" | "shrub" | "bedding";
  autumn?: string;
}
/** A plant in a bed. Without a source it is illustrative. `from` and `to` are the days it is planted and cleared. */
export interface Planting { plant: string; share: number; source?: string; at?: "edge" | "middle"; from?: number; to?: number }
export interface Garden { name: string; note: string; beds: Planting[][] }
export interface BedProperties { garden: string; bed: number; name: string; basis: string; reference: string; area_m2: number }
export interface FlowerFile extends FeatureCollection<Polygon | MultiPolygon, BedProperties> {
  plants: Record<string, Plant>;
  gardens: Record<string, Garden>;
  sources: Record<string, { name: string; url?: string }>;
  /** Lawns that no other layer paints. */
  lawns: [number, number][][][];
  yews: { width_m: number; height_m: number; places: [number, number][] };
}

type Spot = [number, number];
type Area = Spot[][];   // outline, then holes
/** A bed in metres from the scene's origin. */
export interface Bed { areas: Area[]; box: [number, number, number, number]; plantings: Planting[]; single: boolean }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export interface Look {
  /** Share of the full height, 0 when nothing is above the ground. */
  grown: number;
  /** Share of the plants in flower. */
  bloom: number;
  /** From green to straw or bare twigs. */
  dry: number;
}
const NOTHING: Look = { grown: 0, bloom: 0, dry: 0 };

/** Is it in the bed at all? Summer bedding is planted in May and cleared in autumn. */
export const planted = ({ from, to }: Planting, day: number): boolean => day >= (from ?? 0) && day < (to ?? 367);

/** How a plant looks on a day of the year. */
export function plantOn(plant: Plant, planting: Planting, day: number): Look {
  if (!planted(planting, day)) return NOTHING;
  const [first, last] = plant.bloom;
  // Flowers open over a week or so and fade the same way
  const bloom = Math.min(smooth((day - first + 5) / 12), smooth((last + 5 - day) / 12));
  switch (plant.habit) {
    case "evergreen": return { grown: 1, bloom, dry: 0 };
    case "bedding": return { grown: 0.65 + 0.35 * smooth((day - (planting.from ?? 0)) / 35), bloom, dry: 0 };
    case "bulb": {
      const up = Math.min(smooth((day - first + 32) / 30), smooth((last + 32 - day) / 24));
      return up < 0.05 ? NOTHING : { grown: up, bloom, dry: smooth((day - last - 6) / 20) };
    }
    case "rose": return { grown: 0.6 + 0.4 * smooth((day - 90) / 55), bloom, dry: 1 - Math.min(smooth((day - 85) / 35), smooth((345 - day) / 30)) };
    case "shrub": return { grown: 1, bloom, dry: 1 - Math.min(smooth((day - 108) / 25), smooth((318 - day) / 18)) };
  }
  // Old stems stand through the winter and are cut before the new growth
  const wilted = plant.habit === "grass" ? 290 : Math.max(292, last);
  const cut = 55;
  if (day < cut) return { grown: 0.6, bloom: 0, dry: 1 };
  if (day > wilted) return { grown: 1 - 0.4 * smooth((day - wilted) / 40), bloom, dry: smooth((day - wilted) / 28) };
  const start = Math.min(plant.habit === "grass" ? 88 : 76, first - 55);
  const grown = 0.06 + 0.94 * smooth((day - start) / Math.min(65, first - start));
  return { grown, bloom, dry: 0 };
}

const inRing = ([x, y]: Spot, ring: Spot[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
};

export const bedHolds = ({ areas, box }: Bed, at: Spot): boolean =>
  at[0] >= box[0] && at[1] >= box[1] && at[0] <= box[2] && at[1] <= box[3]
  && areas.some(([outline, ...holes]) => inRing(at, outline) && !holes.some((hole) => inRing(at, hole)));

/** Metres from a spot to the nearest edge of the bed. */
function toEdge({ areas }: Bed, [x, y]: Spot): number {
  let least = Infinity;
  for (const ring of areas.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const [[a, b], [c, d]] = [ring[i - 1], ring[i]];
      const [w, h] = [c - a, d - b];
      const t = Math.min(1, Math.max(0, ((x - a) * w + (y - b) * h) / (w * w + h * h || 1)));
      least = Math.min(least, Math.hypot(x - a - t * w, y - b - t * h));
    }
  }
  return least;
}

/** `local` turns longitude and latitude into metres. */
export function readBeds(file: FlowerFile, local: (lonLat: number[]) => { x: number; y: number }): Bed[] {
  return file.features.map(({ geometry, properties }) => {
    const areas = (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates)
      .map((area) => area.map((ring) => ring.map((p): Spot => { const { x, y } = local(p); return [x, y]; })));
    const [xs, ys] = [0, 1].map((k) => areas.flatMap((area) => area[0].map((p) => p[k])));
    return { areas, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      plantings: file.gardens[properties.garden].beds[properties.bed], single: properties.basis === "Places of sightings" };
  });
}

const dice = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
/** Smooth noise, so that plants of one kind stand together in drifts. */
function drift(x: number, y: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - i), smooth(y - j)];
  const at = (a: number, b: number) => dice(i + a + seed * 17, j + b - seed * 31);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

export interface Place { x: number; y: number; bed: number; planting: Planting; plant: Plant; flower: string; chance: number }

const GAP = 0.4;   // metres between plants

/** Sets the plants of a bed. Bulbs and each season's bedding share the ground, so every group fills the bed by itself. */
export function setPlants(bed: Bed, number: number, plants: Record<string, Plant>): Place[] {
  const [west, south, east, north] = bed.box;
  const found: Place[] = [];
  const add = (x: number, y: number, planting: Planting, chance: number) => {
    const plant = plants[planting.plant];
    const shade = Math.floor(plant.flowers.length * Math.min(0.999, Math.max(0, 0.5 + 1.5 * (drift(x / 1.8, y / 1.8, 5) - 0.5) + 0.5 * (dice(y, x) - 0.5))));
    found.push({ x, y, bed: number, planting, plant, flower: plant.flowers[shade], chance });
  };
  if (bed.single) {   // one bush, made of a few overlapping parts
    for (let i = 0; i < 5; i++) add((west + east) / 2 + 0.6 * Math.cos(i * 2.4) * (i > 0 ? 1 : 0), (south + north) / 2 + 0.6 * Math.sin(i * 2.4) * (i > 0 ? 1 : 0), bed.plantings[0], dice(west + i, south));
    return found;
  }
  const groups = new Map<string, Planting[]>();
  for (const planting of bed.plantings) {
    const key = plants[planting.plant].habit === "bulb" && planting.from === undefined ? "bulbs" : `${planting.from}-${planting.to}`;
    groups.set(key, [...(groups.get(key) ?? []), planting]);
  }
  let layer = 0;
  for (const [key, group] of groups) {
    layer += 40;
    const zoned = group.some((p) => p.at);
    const depth = zoned && group.some((p) => p.at === "middle") ? Math.min(east - west, north - south) * 0.3 : Infinity;
    for (let i = Math.floor(west / GAP); i * GAP < east; i++) {
      for (let j = Math.floor(south / GAP); j * GAP < north; j++) {
        const [x, y] = [(i + dice(i + layer, j)) * GAP, (j + dice(j, i + 5 + layer)) * GAP];
        const chance = dice(i + 9 + layer, j + 3);
        if ((key === "bulbs" && chance > 0.6) || !bedHolds(bed, [x, y])) continue;
        const edge = zoned ? toEdge(bed, [x, y]) : 1;
        const zone = edge < 0.45 ? "edge" : edge > depth ? "middle" : undefined;
        const own = group.filter((p) => p.at === zone);
        const choice = own.length ? own : group.filter((p) => !p.at);
        let best = { score: -1, planting: choice[0] };
        choice.forEach((planting, k) => {
          const score = Math.pow(0.7 * drift(x / 1.6, y / 1.6, k + layer) + 0.3 * dice(i + k * 7, j + layer), 1 / planting.share);
          if (score > best.score) best = { score, planting };
        });
        if (best.planting) add(x, y, best.planting, chance);
      }
    }
  }
  return found;
}

/** The plants of a garden in flower on a day, most frequent first. */
export function inFlower(file: FlowerFile, garden: string, bed: number, day: number): Planting[] {
  return file.gardens[garden].beds[bed].filter((p) => plantOn(file.plants[p.plant], p, day).bloom > 0.3)
    .sort((a, b) => b.share - a.share);
}
