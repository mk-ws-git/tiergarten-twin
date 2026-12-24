/**
 * The live trains and buses in 3D. Shapes and colours follow the usual ones here: the S-Bahn's series 481, double-deck
 * regional trains, the ICE 4, and Berlin's yellow buses with one or two decks. Which vehicle really runs is not in the
 * data, so length and look are typical. Model space: x forwards, z up from the rail or road, metres.
 */
import * as THREE from "three";
import { type Bus, BUS_LENGTH } from "../live/buses.ts";
import type { Rail, Vehicle } from "../live/radar.ts";
import { CARS, type Train } from "../live/trains.ts";
import { type Paint, type Point, Sculptor } from "./sculpt.ts";

const DARK: Paint = { colour: "#2b2d30" };
const GREY: Paint = { colour: "#8d9093" };
const GLASS: Paint = { colour: "#ffffff" };

interface Livery {
  length: number; width: number;
  /** Heights: floor of the body, where the roof begins to bend, and its top. */
  floor: number; eaves: number; top: number;
  /** Bands of colour from the floor up: upper edge and paint. */
  bands: [number, Paint][];
  roof: Paint;
  /** Rows of windows: lower and upper edge, width of a pane and distance from one to the next. */
  windows: { from: number; to: number; pane: number; every: number }[];
  doors: { at: number[]; width: number; to: number; paint: Paint };
  /** How far the nose leans back, and what it is painted. */
  nose: number; front: Paint;
}

const OCHRE: Paint = { colour: "#cfa545" }, WINE: Paint = { colour: "#a3202b" }, RED: Paint = { colour: "#c3141e" };
const WHITE: Paint = { colour: "#eceeee" }, PALE: Paint = { colour: "#d5d8d6" };

const doubleDeck = (body: Paint, stripe: Paint): Livery => ({
  length: CARS.regional.length, width: 2.8, floor: 0.45, eaves: 3.7, top: 4.4,
  bands: [[2.2, body], [2.42, stripe], [3.7, body]], roof: GREY,
  windows: [{ from: 1.05, to: 1.9, pane: 1.5, every: 2 }, { from: 2.75, to: 3.5, pane: 1.5, every: 2 }],
  doors: { at: [-8.6, 8.6], width: 1.9, to: 2.45, paint: PALE }, nose: 1.6, front: body,
});

const LIVERIES = {
  suburban: {
    length: CARS.suburban.length, width: 3, floor: 0.75, eaves: 2.95, top: 3.58,
    bands: [[1.62, WINE], [2.95, OCHRE]], roof: GREY,
    windows: [{ from: 1.72, to: 2.65, pane: 1.7, every: 2.1 }],
    doors: { at: [-5.9, 0, 5.9], width: 1.3, to: 2.75, paint: { colour: "#7f1a24" } }, nose: 0.55, front: WINE,
  },
  regionalRed: doubleDeck(RED, WHITE),
  regionalPale: doubleDeck(PALE, GREY),
  express: {
    length: CARS.express.length, width: 2.85, floor: 0.5, eaves: 3.15, top: 3.9,
    bands: [[1.35, WHITE], [1.62, RED], [3.15, WHITE]], roof: WHITE,
    windows: [{ from: 1.95, to: 2.75, pane: 2, every: 2.25 }],
    doors: { at: [-12.4, 12.4], width: 1, to: 2.9, paint: PALE }, nose: 4.5, front: WHITE,
  },
} satisfies Record<string, Livery>;

const GAP = 0.35;   // half the space between two cars

/** One car as painted body and as glass. With `cab`, its front end leans back and has a windscreen. */
export function carModel(look: Livery, cab: boolean): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const [body, glass] = [new Sculptor(), new Sculptor()];
  const { floor, eaves, top, nose } = look;
  const half = look.width / 2, back = -look.length / 2 + GAP, front = look.length / 2 - GAP;
  const lean = (z: number) => (cab ? front - nose * Math.max(0, (z - 1.6) / (top - 1.6)) ** 1.3 : front);
  const quad = (s: Sculptor, a: Point, b: Point, c: Point, d: Point, paint: Paint) => s.triangles([a, b, c, a, c, d], paint);

  // Half a cross-section from the floor to the ridge, painted band by band
  const outline: [y: number, z: number, paint: Paint][] = [
    ...look.bands.map(([z, paint]): [number, number, Paint] => [half, z, paint]),
    [half * 0.72, eaves + (top - eaves) * 0.75, look.roof], [0, top, look.roof]];
  for (const side of [1, -1]) {
    let [y, z] = [half, floor];
    for (const [y1, z1, paint] of outline) {
      const corners: Point[] = [[back, side * y, z], [lean(z), side * y, z], [lean(z1), side * y1, z1], [back, side * y1, z1]];
      if (side > 0) corners.reverse();
      quad(body, corners[0], corners[1], corners[2], corners[3], paint);
      // The two ends, closed towards the middle
      quad(body, [back, side * y, z], [back, 0, z], [back, 0, z1], [back, side * y1, z1], DARK);
      quad(body, [lean(z), side * y, z], [lean(z), 0, z], [lean(z1), 0, z1], [lean(z1), side * y1, z1], cab ? look.front : DARK);
      [y, z] = [y1, z1];
    }
    const flat = (s: Sculptor, x0: number, x1: number, z0: number, z1: number, out: number, paint: Paint) => {
      const y2 = side * (half + out);
      const corners: Point[] = [[x0, y2, z0], [x1, y2, z0], [x1, y2, z1], [x0, y2, z1]];
      if (side > 0) corners.reverse();
      quad(s, corners[0], corners[1], corners[2], corners[3], paint);
    };
    const { doors } = look;
    for (const x of doors.at) {
      flat(body, x - doors.width / 2, x + doors.width / 2, floor + 0.05, doors.to, 0.02, doors.paint);
      flat(glass, x - doors.width * 0.36, x + doors.width * 0.36, doors.to - 1.1, doors.to - 0.15, 0.035, GLASS);
    }
    for (const row of look.windows) {
      const count = Math.floor((front - back - 1.6 - (cab ? nose + 1 : 0)) / row.every);
      for (let i = 0; i < count; i++) {
        const x = back + 0.8 + (i + 0.5) * row.every;
        if (row.from < doors.to && doors.at.some((d) => Math.abs(d - x) < (doors.width + row.pane) / 2)) continue;
        flat(glass, x - row.pane / 2, x + row.pane / 2, row.from, row.to, 0.02, GLASS);
      }
    }
  }
  if (cab) {
    const [z0, z1, y] = [Math.max(1.75, eaves - 1.35), eaves + 0.1, half * 0.84];
    quad(glass, [lean(z0) + 0.04, -y, z0], [lean(z0) + 0.04, y, z0], [lean(z1) + 0.04, y * 0.9, z1], [lean(z1) + 0.04, -y * 0.9, z1], GLASS);
    for (const side of [1, -1]) body.block([front, side * half * 0.62 - 0.14, 1.05], [front + 0.06, side * half * 0.62 + 0.14, 1.25], { colour: "#fff6dc" });
  }
  body.block([back + 0.1, -half * 0.94, 0.35], [front - 0.1, half * 0.94, floor], DARK);
  body.block([-look.length / 2, -half * 0.7, floor + 0.1], [look.length / 2 - (cab ? GAP : 0), half * 0.7, eaves - 0.1], DARK);   // bellows
  for (const x of [-0.33, 0.33]) body.block([x * look.length - 1.5, -1.05, 0.05], [x * look.length + 1.5, 1.05, 0.5], DARK);   // bogies
  return { body: body.finishColoured(), glass: glass.finish() };
}

const YELLOW: Paint = { colour: "#efc50f" };
/** Lines that double-deck buses usually serve. */
const TWO_DECKS = new Set(["100", "M19", "M29", "M46", "M48", "M49", "M85", "X10", "X34"]);

/** A bus with doors on its right, which is -y. */
export function busModel(decks: 1 | 2): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const [body, glass] = [new Sculptor(), new Sculptor()];
  const [front, half, top] = [BUS_LENGTH / 2, 1.27, decks === 2 ? 4.05 : 3.1];
  body.block([-front, -half, 0.32], [front, half, top - 0.1], YELLOW);
  body.block([-front + 0.15, -half + 0.15, top - 0.1], [front - 0.15, half - 0.15, top], { colour: "#d9d6c6" });
  if (decks === 1) body.block([-2.5, -0.9, top], [2.5, 0.9, top + 0.22], PALE);
  body.block([-front + 0.05, -half - 0.01, 0.28], [front - 0.05, half + 0.01, 0.42], DARK);
  const pane = (x0: number, x1: number, z0: number, z1: number, sides = [-half, half]) => {
    for (const y of sides) glass.block([x0, y - 0.015, z0], [x1, y + 0.015, z1], GLASS);
  };
  const doors = [front - 1.15, 0.2];
  for (let x = -front + 0.5; x < front - 1.4; x += 1.5) {
    pane(x, x + 1.4, 1.35, 2.45, [half]);
    if (!doors.some((door) => Math.abs(door - x - 0.7) < 1.35)) pane(x, x + 1.4, 1.35, 2.45, [-half]);
    if (decks === 2) pane(x, x + 1.4, 2.85, 3.65);
  }
  pane(front - 1.3, front - 0.15, 1.1, 2.45, [half]);
  for (const x of doors) for (const side of [-1, 1]) pane(x + side * 0.32 - 0.29, x + side * 0.32 + 0.29, 0.42, 2.45, [-half]);
  const across = (x: number, wide: number, z0: number, z1: number) => glass.block([x - 0.015, -wide, z0], [x + 0.015, wide, z1], GLASS);
  across(front, 1.15, 1, 2.4);
  across(-front, 1, 1.5, 2.3);
  if (decks === 2) for (const x of [front, -front]) across(x, 1.12, 2.8, 3.7);
  body.block([front, -0.95, 2.45], [front + 0.03, 0.95, 2.72], { colour: "#1b1b1c" });   // where the line is shown
  for (const y of [-0.95, 0.95]) body.block([front, y - 0.17, 0.62], [front + 0.03, y + 0.17, 0.78], { colour: "#fff6dc" });
  for (const y of [-1.1, 1.1]) body.block([-front - 0.03, y - 0.09, 0.8], [-front, y + 0.09, 1.2], WINE);
  for (const x of [front - 2.7, -front + 3.3]) for (const side of [-1, 1]) {
    const wheel = (radius: number, out: number, paint: Paint) => body.add(new THREE.CylinderGeometry(radius, radius, 0.3, 16).translate(x, side * (half - 0.15 + out), 0.48), paint);
    wheel(0.48, 0.02, DARK);
    wheel(0.26, 0.03, GREY);
  }
  return { body: body.finishColoured(), glass: glass.finish() };
}

const MODELS = {
  ...Object.fromEntries(Object.entries(LIVERIES).flatMap(([name, look]) => [[name, () => carModel(look, false)], [`${name}Cab`, () => carModel(look, true)]])) as
    Record<keyof typeof LIVERIES | `${keyof typeof LIVERIES}Cab`, () => ReturnType<typeof carModel>>,
  bus: () => busModel(1),
  busTwoDecks: () => busModel(2),
};
type ModelId = keyof typeof MODELS;

const liveryOf = ({ product, operator }: Vehicle): keyof typeof LIVERIES =>
  product === "regional" ? (/^DB /.test(operator ?? "DB ") ? "regionalRed" : "regionalPale") : product as Exclude<Rail, "regional">;

const MOST = 64;   // cars or buses of one shape at the same time

interface Batch { body: THREE.InstancedMesh; glass: THREE.InstancedMesh; ids: string[] }

export class VehicleModels {
  readonly group = new THREE.Group();
  private paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private glass = new THREE.MeshLambertMaterial({ color: 0x252b31, side: THREE.DoubleSide });
  private batches = new Map<ModelId, Batch>();
  private last = "";

  private batch(id: ModelId): Batch {
    const old = this.batches.get(id);
    if (old) return old;
    const model = MODELS[id]();
    const [body, glass] = [new THREE.InstancedMesh(model.body, this.paint, MOST), new THREE.InstancedMesh(model.glass, this.glass, MOST)];
    for (const mesh of [body, glass]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    body.receiveShadow = true;
    const batch = { body, glass, ids: [] };
    this.batches.set(id, batch);
    return batch;
  }

  setNight(night: number): void {
    this.glass.emissive.set("#ffe2a8").multiplyScalar(0.85 * night);
  }

  /** Puts one car or bus between two points, the second in front. */
  private put(model: ModelId, id: string, chosen: boolean, back: THREE.Vector3, front: THREE.Vector3): void {
    const batch = this.batch(model), n = batch.ids.length;
    if (n >= MOST) return;
    const forwards = front.clone().sub(back).normalize();
    const left = new THREE.Vector3(-forwards.y, forwards.x, 0).normalize();
    const turn = new THREE.Matrix4().makeBasis(forwards, left, forwards.clone().cross(left));
    const middle = back.clone().add(front).multiplyScalar(0.5);
    const matrix = new THREE.Matrix4().makeTranslation(middle).multiply(turn);
    batch.ids.push(id);
    batch.body.setMatrixAt(n, matrix);
    batch.glass.setMatrixAt(n, matrix);
    batch.body.setColorAt(n, chosen ? new THREE.Color(0.35, 0.8, 2.6) : new THREE.Color(1, 1, 1));
  }

  /**
   * Moves everything. Returns the middles of all trains and buses if anything changed, otherwise null.
   * `road` gives the height of the road at a place, which is more than 0 on a bridge.
   */
  place({ trains, buses }: { trains: Train[]; buses: Bus[] }, chosen: string | null, local: (lonLat: number[]) => THREE.Vector3, road: (spot: THREE.Vector3) => number): THREE.Vector3[] | null {
    const now = [chosen, ...trains.map(({ vehicle, s }) => vehicle.id + s.toFixed(1)), ...buses.map(({ vehicle, middle }) => vehicle.id + middle.map((v) => v.toFixed(6)))].join("|");
    if (now === this.last) return null;
    this.last = now;
    for (const batch of this.batches.values()) batch.ids = [];
    const middles: THREE.Vector3[] = [];
    for (const { track, s, way, vehicle } of trains) {
      const { cars, length } = CARS[vehicle.product as Rail];
      const spot = (x: number) => { const p = track.at(x); return local(p).setZ(p[2]); };
      middles.push(spot(s));
      for (let i = 0; i < cars; i++) {
        const middle = s + (i - (cars - 1) / 2) * length * way;   // the last one leads
        if (middle - length / 2 < track.from || middle + length / 2 > track.to) continue;   // the drawn line ends here
        const facing = i === 0 ? -way : way;   // the last car is a leading one turned round
        const livery = liveryOf(vehicle);
        this.put(i === 0 || i === cars - 1 ? `${livery}Cab` : livery, vehicle.id, vehicle.id === chosen, spot(middle - (facing * length) / 2), spot(middle + (facing * length) / 2));
      }
    }
    for (const { vehicle, ends } of buses) {
      if (!ends) continue;
      const [back, front] = [ends.back, ends.front].map((end) => { const spot = local(end); return spot.setZ(road(spot)); });
      middles.push(back);
      this.put(TWO_DECKS.has(vehicle.line) ? "busTwoDecks" : "bus", vehicle.id, vehicle.id === chosen, back, front);
    }
    for (const { body, glass, ids } of this.batches.values()) {
      for (const mesh of [body, glass]) {
        mesh.count = ids.length;
        mesh.visible = ids.length > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;   // so that a tap measures it again
      }
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
    }
    return middles;
  }

  /** The train or bus on a line of sight, and how far away it is. */
  hit(ray: THREE.Ray): { id: string; distance: number } | null {
    let best: { id: string; distance: number } | null = null;
    for (const { body, ids } of this.batches.values()) {
      if (!ids.length) continue;
      const found = new THREE.Raycaster(ray.origin, ray.direction).intersectObject(body, false)[0];
      if (found && (!best || found.distance < best.distance)) best = { id: ids[found.instanceId!], distance: found.distance };
    }
    return best;
  }
}
