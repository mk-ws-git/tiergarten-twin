/**
 * Shapes the Stadtbahn from measured lines: a brick viaduct with rooms in its arches, a deck with
 * tracks, girder bridges over streets and water, platforms, canopies and station halls.
 * Lines, heights, widths, openings and hall sizes come from public/data/railway.json, which the pipeline
 * measures. The width of single arches, what fills them, columns and colours are illustrations.
 * docs/railway.md says which is which. This file knows nothing about drawing.
 */
import * as THREE from "three";
import type { Area, Spot } from "../walk/walk.ts";

export type Point = [number, number, number];
interface Opening { from: number; to: number; over: "street" | "water"; name: string | null }
interface Hall { station: string; style: "timber" | "glass" | "gable" | "barrel"; eaves: number; ridge: number; edges: [place: number, low: number, high: number][] }
export interface RailwayFile {
  step_m: number;
  /** x, y, height of the rails, and the offsets of the southern and northern edge. */
  line: [number, number, number, number, number][];
  openings: Opening[];
  modern: [number, number];
  platforms: { name: string | null; ring: Spot[] }[];
  halls: Hall[];
  sidings: Spot[][];
  replaces: string[];
}
export interface TrackFile { tracks: { id: string; use: "sbahn" | "mainline"; line: [lon: number, lat: number, height: number][] }[] }

/** What a face is made of. The shader in railwayLook.ts draws each differently. */
export const STUFF = { plain: 0, brick: 1, ring: 2, room: 3, track: 4, railing: 5, below: 6, ballast: 7, platform: 8, windows: 9, steel: 10, glass: 11 } as const;
type Stuff = (typeof STUFF)[keyof typeof STUFF];
/** What fills an arch. */
export const ROOM = { shop: 0, gate: 1, wall: 2 } as const;

const BRICK = "#85604f", RING = "#6c4a3e", CONCRETE = "#aaa59a", PALE = "#c4c2ba", BALLAST = "#7d766c", STEEL = "#56605d", DARK = "#33383a",
  PAVING = "#a9a59c", CANOPY = "#c9c4b6", TIMBER = "#4a3a30", STONE = "#a19a8b";
const BAY = 10;         // metres from arch to arch, a usual width; the real ones run from 8 to 15 m
const PIER = 1.7;       // brickwork left between two arches
const DEEP = 0.9;       // how far the fronts of the rooms stand back
const SLAB = 0.35;      // how far the concrete deck stands out over the brickwork
const CLEAR = 4.6;    // height above the rails kept free for trains

export class Axis {
  private rows: RailwayFile["line"];
  private left: Spot[];
  private step: number;
  readonly length: number;

  constructor({ line, step_m }: RailwayFile) {
    this.rows = line;
    this.step = step_m;
    this.length = (line.length - 1) * step_m;
    this.left = line.map((_, i) => {
      const [a, b] = [line[Math.max(i - 1, 0)], line[Math.min(i + 1, line.length - 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(a[1] - b[1]) / long, (b[0] - a[0]) / long];
    });
  }

  private between(place: number, read: (i: number) => number): number {
    const t = Math.min(Math.max(place / this.step, 0), this.rows.length - 1);
    const i = Math.min(Math.floor(t), this.rows.length - 2);
    return read(i) + (t - i) * (read(i + 1) - read(i));
  }

  rail = (place: number) => this.between(place, (i) => this.rows[i][2]);
  low = (place: number) => this.between(place, (i) => this.rows[i][3]);
  high = (place: number) => this.between(place, (i) => this.rows[i][4]);

  at(place: number, offset: number, z: number): Point {
    return [this.between(place, (i) => this.rows[i][0] + offset * this.left[i][0]), this.between(place, (i) => this.rows[i][1] + offset * this.left[i][1]), z];
  }

  /** The place along the railway next to a spot, and how far north of the axis it lies. */
  find([x, y]: Spot): { place: number; offset: number } {
    let [best, away] = [0, Infinity];
    const look = (i: number) => {
      const d = (this.rows[i][0] - x) ** 2 + (this.rows[i][1] - y) ** 2;
      if (d < away) [best, away] = [i, d];
    };
    for (let i = 0; i < this.rows.length; i += 10) look(i);
    for (let i = Math.max(best - 10, 0), end = Math.min(best + 10, this.rows.length - 1); i <= end; i++) look(i);
    const [nx, ny] = this.left[best];
    const [dx, dy] = [x - this.rows[best][0], y - this.rows[best][1]];
    return { place: Math.min(Math.max(best * this.step + dx * ny - dy * nx, 0), this.length), offset: dx * nx + dy * ny };
  }

  /** Places from a to b, close enough together to follow the curves. */
  cuts(a: number, b: number, step = 5): number[] {
    const out = [a];
    for (let s = Math.floor(a / step + 1) * step; s < b - 0.05; s += step) if (s > a + 0.05) out.push(s);
    return [...out, b];
  }
}

/** Collects faces in the few small numbers that the graphics card needs for each corner. */
export class Faces {
  private corners: number[] = [];
  private normals: number[] = [];
  private looks: number[] = [];
  private spots: number[] = [];
  private cells: number[] = [];
  private places: number[] = [];
  private index: number[] = [];
  private inks = new Map<string, number[]>();
  /** The place along the railway that new faces belong to. */
  place = 0;

  get triangles(): number { return this.index.length / 3; }

  /** Four corners, anticlockwise from the side that is seen. `spots` are metres on the face, `cell` numbers for its pattern. */
  quad(points: [Point, Point, Point, Point], ink: string, stuff: Stuff = STUFF.plain, spots?: Spot[], cell: number[] = [0, 0, 0, 0]): void {
    const [a, b, c, d] = points;
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(...n) || 1;
    if (!this.inks.has(ink)) {
      const { r, g, b: blue } = new THREE.Color(ink).convertLinearToSRGB();
      this.inks.set(ink, [r, g, blue].map((k) => Math.round(k * 255)));
    }
    const first = this.corners.length / 3;
    points.forEach((p, i) => {
      this.corners.push(...p);
      this.normals.push(...n.map((k) => Math.round((127 * k) / long)), 0);
      this.looks.push(...this.inks.get(ink)!, stuff);
      const spot = spots?.[i] ?? [0, 0];
      this.spots.push(Math.round(spot[0] * 100), Math.round(spot[1] * 100));
      this.cells.push(...cell);
      this.places.push(Math.round(this.place * 10));
    });
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  finish(): THREE.BufferGeometry {
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.corners), 3));
    out.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.normals), 4, true));
    out.setAttribute("look", new THREE.BufferAttribute(new Uint8Array(this.looks), 4));
    out.setAttribute("spot", new THREE.BufferAttribute(new Int16Array(this.spots), 2));
    out.setAttribute("cell", new THREE.BufferAttribute(new Uint8Array(this.cells), 4));
    out.setAttribute("place", new THREE.BufferAttribute(new Uint16Array(this.places), 1));
    out.setIndex(new THREE.BufferAttribute(new Uint32Array(this.index), 1));
    return out;
  }
}

/** Height of an arch above its springing, `u` metres from its middle. Part of a circle. */
export function archAt(u: number, half: number, rise: number): number {
  const radius = (half * half + rise * rise) / (2 * rise);
  return Math.sqrt(Math.max(radius * radius - u * u, 0)) - radius + rise;
}

/** The same chance for the same number, so that the viaduct looks alike on every visit. */
const chance = (i: number) => Math.abs((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1);

export interface Part { name: string; kind: "viaduct" | "bridge" | "station"; from: number; to: number; height: number }
export interface Sign { at: Point; heading: Spot; text: string }

export class Railway {
  readonly axis: Axis;
  readonly solid = new Faces();
  readonly glass = new Faces();
  readonly parts: Part[] = [];
  readonly signs: Sign[] = [];
  readonly wires: Point[] = [];
  /** What stops a walker. */
  readonly walls: Area[] = [];
  readonly posts: { x: number; y: number; radius: number }[] = [];
  private file: RailwayFile;
  private openings: Opening[];

  constructor(file: RailwayFile, tracks: { use: "sbahn" | "mainline"; line: Spot[] }[]) {
    this.file = file;
    this.axis = new Axis(file);
    const [from, to] = file.modern;
    this.openings = file.openings.filter((o) => (o.from + o.to) / 2 < from || (o.from + o.to) / 2 > to);
    this.stretches();
    this.top();
    for (const { line } of tracks) this.track(line);
    for (const line of file.sidings) this.track(line);
    this.overhead(tracks.filter((t) => t.use === "mainline").map((t) => t.line));
    file.platforms.forEach((p) => this.platform(p));
    file.halls.forEach((h) => this.hall(h));
    this.stations();
  }

  /** Is this spot on the railway's ground, up to `margin` metres beside it? */
  covers(spot: Spot, margin = 0): boolean {
    const { place, offset } = this.axis.find(spot);
    const [x, y] = this.axis.at(place, offset, 0);
    return Math.hypot(x - spot[0], y - spot[1]) < 3 && offset > this.axis.low(place) - margin && offset < this.axis.high(place) + margin;
  }

  /** The part of the railway at a place; what stands above the deck belongs to the station. */
  partAt(place: number, z: number): number {
    const raised = z > this.axis.rail(place) + 0.2;
    const station = this.parts.findIndex((p) => p.kind === "station" && place >= p.from && place <= p.to);
    if (raised && station >= 0) return station;
    return this.parts.findIndex((p) => p.kind !== "station" && place >= p.from && place <= p.to);
  }

  /** A face that stands along the railway and looks outwards: side 1 is north, -1 south. */
  private wall(side: number, a: Point, b: Point, c: Point, d: Point, ink: string, stuff: Stuff, spots?: [Spot, Spot, Spot, Spot], cell?: number[]): void {
    if (side < 0) this.solid.quad([a, b, c, d], ink, stuff, spots, cell);
    else this.solid.quad([b, a, d, c], ink, stuff, spots && [spots[1], spots[0], spots[3], spots[2]], cell);
  }

  /** A band along the railway at a steady offset from an edge, between two heights above the rail. */
  private band(side: number, from: number, to: number, offset: (s: number) => number, bottom: number, top: number, ink: string, stuff: Stuff = STUFF.plain): void {
    const { axis } = this;
    const cuts = axis.cuts(from, to);
    for (let i = 1; i < cuts.length; i++) {
      const [s, t] = [cuts[i - 1], cuts[i]];
      this.solid.place = s;
      const high = top - bottom;
      this.wall(side, axis.at(s, offset(s), axis.rail(s) + bottom), axis.at(t, offset(t), axis.rail(t) + bottom), axis.at(t, offset(t), axis.rail(t) + top), axis.at(s, offset(s), axis.rail(s) + top),
        ink, stuff, [[s % 100, 0], [(s % 100) + t - s, 0], [(s % 100) + t - s, high], [s % 100, high]]);
    }
  }

  /** A level strip between two offsets, seen from above or from below. */
  private strip(from: number, to: number, low: (s: number) => number, high: (s: number) => number, z: number, ink: string, stuff: Stuff, up = true, target = this.solid): void {
    const { axis } = this;
    const cuts = axis.cuts(from, to);
    for (let i = 1; i < cuts.length; i++) {
      const [s, t] = [cuts[i - 1], cuts[i]];
      target.place = s;
      const [a, b, c, d] = [axis.at(s, low(s), axis.rail(s) + z), axis.at(t, low(t), axis.rail(t) + z), axis.at(t, high(t), axis.rail(t) + z), axis.at(s, high(s), axis.rail(s) + z)];
      const spots: Spot[] = [[s % 100, low(s)], [(s % 100) + t - s, low(t)], [(s % 100) + t - s, high(t)], [s % 100, high(s)]];
      if (up) target.quad([a, b, c, d], ink, stuff, spots);
      else target.quad([d, c, b, a], ink, stuff, spots.reverse());
    }
  }

  private column(place: number, offset: number, bottom: number, top: number, radius: number, ink: string, sides = 6): void {
    const [x, y] = this.axis.at(place, offset, 0);
    this.solid.place = place;
    const at = (k: number, z: number): Point => [x + radius * Math.cos((2 * Math.PI * k) / sides), y + radius * Math.sin((2 * Math.PI * k) / sides), z];
    for (let k = 0; k < sides; k++) this.solid.quad([at(k, bottom), at(k + 1, bottom), at(k + 1, top), at(k, top)], ink);
    if (bottom === 0) this.posts.push({ x, y, radius });
  }

  /** A box across the railway. */
  private block(from: number, to: number, low: number, high: number, bottom: number, top: number, ink: string, stuff: Stuff = STUFF.plain): void {
    const { axis } = this;
    this.solid.place = from;
    const p = (s: number, o: number, z: number) => axis.at(s, o, z);
    const [wide, long, tall] = [high - low, to - from, top - bottom];
    this.wall(-1, p(from, low, bottom), p(to, low, bottom), p(to, low, top), p(from, low, top), ink, stuff, [[0, 0], [long, 0], [long, tall], [0, tall]]);
    this.wall(1, p(from, high, bottom), p(to, high, bottom), p(to, high, top), p(from, high, top), ink, stuff, [[0, 0], [long, 0], [long, tall], [0, tall]]);
    this.solid.quad([p(to, low, bottom), p(to, high, bottom), p(to, high, top), p(to, low, top)], ink, stuff, [[0, 0], [wide, 0], [wide, tall], [0, tall]]);
    this.solid.quad([p(from, high, bottom), p(from, low, bottom), p(from, low, top), p(from, high, top)], ink, stuff, [[0, 0], [wide, 0], [wide, tall], [0, tall]]);
    this.solid.quad([p(from, low, top), p(to, low, top), p(to, high, top), p(from, high, top)], ink);
    if (bottom > 0) this.solid.quad([p(from, high, bottom), p(to, high, bottom), p(to, low, bottom), p(from, low, bottom)], ink);
  }

  /** The ground plan between two places, `inset` metres inside the edges. */
  private outline(from: number, to: number, inset: number): Area {
    const { axis } = this;
    const cuts = axis.cuts(from, to, 15);
    const edge = (read: (s: number) => number, by: number) => cuts.map((s): Spot => { const [x, y] = axis.at(s, read(s) + by, 0); return [x, y]; });
    return [[...edge(axis.low, inset), ...edge(axis.high, -inset).reverse()]];
  }

  private stretches(): void {
    const [from, to] = this.file.modern;
    const breaks = [...this.openings.map((o) => ({ ...o, modern: false })), { from, to, over: "street" as const, name: null, modern: true }].sort((a, b) => a.from - b.from);
    let here = 0;
    for (const gap of breaks) {
      if (gap.from > here) this.brickwork(here, gap.from);
      if (gap.modern) this.concrete(gap.from, gap.to);
      else this.bridge(gap);
      here = Math.max(here, gap.to);
    }
    if (here < this.axis.length) this.brickwork(here, this.axis.length);
  }

  /** Brick arches with rooms behind their fronts. */
  private brickwork(from: number, to: number): void {
    const { axis } = this;
    this.parts.push({ name: "Stadtbahn viaduct", kind: "viaduct", from, to, height: axis.rail((from + to) / 2) });
    this.walls.push(this.outline(from, to, SLAB));
    const count = Math.max(1, Math.round((to - from - PIER) / BAY));
    const bay = (to - from - PIER) / count;
    for (const side of [-1, 1]) {
      const face = (s: number) => (side < 0 ? axis.low(s) + SLAB : axis.high(s) - SLAB);
      const back = (s: number) => face(s) - side * DEEP;
      const at = (s: number, z: number, read = face) => axis.at(s, read(s), z);
      const pillar = (a: number, b: number, z: number) => this.wall(side, at(a, 0), at(b, 0), at(b, z), at(a, z), BRICK, STUFF.brick, [[a % 100, 0], [a % 100 + b - a, 0], [a % 100 + b - a, z], [a % 100, z]]);
      if (bay < 5) { pillar(from, to, axis.rail(from) - 0.75); continue; }
      for (let k = 0; k <= count; k++) {
        const start = from + k * bay;
        this.solid.place = start;
        pillar(start, start + PIER, axis.rail(start) - 0.75);
        if (k === count) break;
        const middle = start + (bay + PIER) / 2;
        const top = axis.rail(middle) - 0.75;
        const crown = top - 0.75;
        const half = Math.min((bay - PIER) / 2, 6);
        const rise = Math.min(half * 0.62, crown - 1.4);
        const spring = crown - rise;
        // Shops keep to streets and stations, stores and workshops stand between them
        const lively = Math.min(middle - from, to - middle) < 45 || this.file.halls.some((h) => middle > h.edges[0][0] - 60 && middle < h.edges.at(-1)![0] + 60);
        const dice = chance(middle);
        const corner = lively && (k === 0 || k === count - 1);
        const room = corner || dice < (lively ? 0.7 : 0.3) ? ROOM.shop : dice < 0.86 ? ROOM.gate : ROOM.wall;
        const cell = [Math.round(half * 20), Math.round(spring * 20), Math.round(crown * 20), room * 64 + Math.floor(chance(middle + 7) * 64)];
        const steps = 10;
        for (let i = 0; i < steps; i++) {
          // Even steps along the curve, not along the ground
          const [u, v] = [i, i + 1].map((j) => -half * Math.cos((Math.PI * j) / steps));
          const [y, z] = [u, v].map((w) => spring + archAt(w, half, rise));
          const [s, t] = [middle + u, middle + v];
          this.solid.place = s;
          this.wall(side, at(s, y), at(t, z), at(t, top), at(s, top), BRICK, STUFF.brick, [[u, y], [v, z], [v, top], [u, top]]);
          // The ring of wedge-shaped bricks stands a little proud of the wall
          const out = (w: number, h: number): Spot => { const long = Math.hypot(w, h - spring + half) || 1; return [w + (0.5 * w) / long, h + (0.5 * (h - spring + half)) / long]; };
          const [[u2, y2], [v2, z2]] = [out(u, y), out(v, z)];
          const proud = (w: number) => face(w) + side * 0.05;
          this.wall(side, at(s, y, proud), at(t, z, proud), at(middle + v2, z2, proud), at(middle + u2, y2, proud), RING, STUFF.ring, [[i * 0.9, 0], [i * 0.9 + 0.9, 0], [i * 0.9 + 0.9, 0.5], [i * 0.9, 0.5]]);
          // Underside of the arch, seen from below
          this.wall(-side, at(s, y), at(t, z), at(t, z, back), at(s, y, back), RING, STUFF.brick, [[u, 0], [v, 0], [v, DEEP], [u, DEEP]]);
          this.wall(side, at(s, 0, back), at(t, 0, back), at(t, z, back), at(s, y, back), BRICK, STUFF.room, [[u, 0], [v, 0], [v, z], [u, y]], cell);
        }
        for (const [s, turn] of [[middle - half, 1], [middle + half, -1]]) {
          const [a, b, c, d] = [at(s, 0), at(s, 0, back), at(s, spring, back), at(s, spring)];
          if (turn * side < 0) this.solid.quad([a, b, c, d], RING, STUFF.brick, [[0, 0], [DEEP, 0], [DEEP, spring], [0, spring]]);
          else this.solid.quad([b, a, d, c], RING, STUFF.brick, [[DEEP, 0], [0, 0], [0, spring], [DEEP, spring]]);
        }
      }
      // Concrete deck standing out over the brickwork
      const edge = (s: number) => (side < 0 ? axis.low(s) : axis.high(s));
      this.band(side, from, to, edge, -0.75, -0.1, CONCRETE);
      this.strip(from, to, side < 0 ? edge : face, side < 0 ? face : edge, -0.75, CONCRETE, STUFF.plain, false);
      this.band(side, from, to, (s) => edge(s) - side * 0.12, -0.1, 1, DARK, STUFF.railing);
    }
    for (const [s, turn] of [[from, -1], [to, 1]]) {   // end walls towards the bridges
      const [low, high, z] = [axis.low(s) + SLAB, axis.high(s) - SLAB, axis.rail(s) - 0.4];
      const wide = high - low;
      this.solid.place = s;
      const [a, b, c, d] = [axis.at(s, low, 0), axis.at(s, high, 0), axis.at(s, high, z), axis.at(s, low, z)];
      const spots: Spot[] = [[0, 0], [wide, 0], [wide, z], [0, z]];
      if (turn > 0) this.solid.quad([a, b, c, d], BRICK, STUFF.brick, spots);
      else this.solid.quad([b, a, d, c], BRICK, STUFF.brick, [spots[1], spots[0], spots[3], spots[2]]);
    }
  }

  /** Plate girders on slender columns over streets, on stone piers over water. */
  private bridge({ from, to, over, name }: Opening): void {
    const { axis } = this;
    const middle = (from + to) / 2;
    this.parts.push({ name: name?.includes("brücke") ? name : name ? `Railway bridge, ${name}` : "Railway bridge", kind: "bridge", from, to, height: axis.rail(middle) });
    const long = to - from;
    const spans = Math.max(1, Math.round(long / (over === "water" ? 36 : 17)));
    const raised = long / spans > 22 ? 1.5 : 0.35;   // longer girders are deeper
    for (const side of [-1, 1]) {
      const edge = (s: number) => (side < 0 ? axis.low(s) : axis.high(s));
      const inner = (s: number) => edge(s) - side * 0.4;
      this.band(side, from, to, edge, -1.25, raised, STEEL, STUFF.steel);
      this.band(-side, from, to, inner, -0.45, raised, STEEL, STUFF.steel);
      this.strip(from, to, side < 0 ? edge : inner, side < 0 ? inner : edge, raised, STEEL, STUFF.plain);
      this.strip(from, to, side < 0 ? edge : inner, side < 0 ? inner : edge, -1.25, STEEL, STUFF.plain, false);
      if (raised < 1) this.band(side, from, to, (s) => edge(s) - side * 0.2, raised, raised + 0.8, DARK, STUFF.railing);
    }
    this.strip(from, to, axis.low, axis.high, -0.95, STEEL, STUFF.below, false);
    for (let i = 1; i < spans; i++) {
      const s = from + (long * i) / spans;
      const [low, high, z] = [axis.low(s), axis.high(s), axis.rail(s) - 1.25];
      if (over === "water") {
        this.block(s - 1.1, s + 1.1, low - 0.6, high + 0.6, 0, z, STONE, STUFF.brick);
        this.walls.push([[[-1.1, low - 0.6], [1.1, low - 0.6], [1.1, high + 0.6], [-1.1, high + 0.6]].map(([d, o]): Spot => { const [x, y] = axis.at(s + d, o, 0); return [x, y]; })]);
      } else {
        this.block(s - 0.25, s + 0.25, low + 0.2, high - 0.2, z - 0.45, z, STEEL);
        const count = Math.max(2, Math.round((high - low) / 4.2));
        for (let k = 0; k <= count; k++) {
          const offset = low + 0.6 + ((high - low - 1.2) * k) / count;
          this.column(s, offset, 0, z - 0.45, 0.17, STEEL, 8);
          this.block(s - 0.32, s + 0.32, offset - 0.32, offset + 0.32, z - 0.75, z - 0.45, STEEL);
        }
      }
    }
  }

  /** The stretch around Hauptbahnhof, a concrete deck on round columns. */
  private concrete(from: number, to: number): void {
    const { axis } = this;
    this.parts.push({ name: "Stadtbahn bridges at Hauptbahnhof", kind: "bridge", from, to, height: axis.rail((from + to) / 2) });
    for (const side of [-1, 1]) {
      const edge = (s: number) => (side < 0 ? axis.low(s) : axis.high(s));
      const inner = (s: number) => edge(s) - side * 2.2;
      this.band(side, from, to, edge, -0.8, 0.1, PALE);
      const cuts = axis.cuts(from, to);
      for (let i = 1; i < cuts.length; i++) {   // the underside slopes up towards the edge
        const [s, t] = [cuts[i - 1], cuts[i]];
        this.solid.place = s;
        this.wall(side, axis.at(s, inner(s), axis.rail(s) - 1.9), axis.at(t, inner(t), axis.rail(t) - 1.9), axis.at(t, edge(t), axis.rail(t) - 0.8), axis.at(s, edge(s), axis.rail(s) - 0.8), PALE, STUFF.plain);
      }
      this.band(side, from, to, (s) => edge(s) - side * 0.15, 0.1, 1.2, DARK, STUFF.railing);
    }
    this.strip(from, to, (s) => axis.low(s) + 2.2, (s) => axis.high(s) - 2.2, -1.9, PALE, STUFF.plain, false);
    for (let s = from + 12; s < to; s += 24) {
      const [low, high] = [axis.low(s) + 3.4, axis.high(s) - 3.4];
      const count = Math.max(1, Math.round((high - low) / 11));
      for (let k = 0; k <= count; k++) this.column(s, low + ((high - low) * k) / count, 0, axis.rail(s) - 1.9, 0.6, PALE, 10);
    }
  }

  /** Ballast from edge to edge. */
  private top(): void {
    this.strip(0, this.axis.length, this.axis.low, this.axis.high, -0.45, BALLAST, STUFF.ballast);
  }

  /** Points every few metres on a line, each with its place and rail height. */
  private along(line: Spot[]): { x: number; y: number; z: number; place: number }[] {
    const out: { x: number; y: number; z: number; place: number }[] = [];
    line.forEach(([x, y], i) => {
      if (i > 0) {
        const [a, b] = line[i - 1];
        const pieces = Math.ceil(Math.hypot(x - a, y - b) / 6);
        for (let k = 1; k < pieces; k++) out.push(this.standing([a + ((x - a) * k) / pieces, b + ((y - b) * k) / pieces]));
      }
      out.push(this.standing([x, y]));
    });
    return out;
  }

  private standing([x, y]: Spot) {
    const { place } = this.axis.find([x, y]);
    return { x, y, z: this.axis.rail(place), place };
  }

  private track(line: Spot[]): void {
    const points = this.along(line);
    let run = 0;
    const across = points.map((_, i) => {
      const [a, b] = [points[Math.max(i - 1, 0)], points[Math.min(i + 1, points.length - 1)]];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return [(a.y - b.y) / long, (b.x - a.x) / long];
    });
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      const start = run % 60;   // sleepers repeat every 60 cm
      run += long;
      this.solid.place = p.place;
      const at = (k: number, u: number, z: number): Point => { const o = k ? q : p; const [nx, ny] = across[i - 1 + k]; return [o.x + u * nx, o.y + u * ny, o.z + z]; };
      const strip = (u: number, v: number, z: number, w: number, stuff: Stuff) => this.solid.quad([at(0, u, z), at(1, u, z), at(1, v, w), at(0, v, w)], BALLAST, stuff,
        [[start, u], [start + long, u], [start + long, v], [start, v]]);
      strip(-1.35, 1.35, -0.01, -0.01, STUFF.track);
      strip(-1.8, -1.35, -0.45, -0.01, STUFF.ballast);
      strip(1.35, 1.8, -0.01, -0.45, STUFF.ballast);
    }
  }

  private inHall(place: number, offset: number): boolean {
    return this.file.halls.some(({ edges }) => {
      if (place < edges[0][0] - 2 || place > edges.at(-1)![0] + 2) return false;
      const [, low, high] = edges.reduce((best, e) => (Math.abs(e[0] - place) < Math.abs(best[0] - place) ? e : best));
      return offset > low - 1 && offset < high + 1;
    });
  }

  /** Masts and wires over the mainline. The S-Bahn takes its power from a rail at the side of the track. */
  private overhead(lines: Spot[][]): void {
    const { axis } = this;
    const tracks = lines.map((line) => this.along(line));
    for (const line of tracks) {
      for (let i = 1; i < line.length; i++) for (const z of [5.5, 6.7]) this.wires.push([line[i - 1].x, line[i - 1].y, line[i - 1].z + z], [line[i].x, line[i].y, line[i].z + z]);
    }
    for (let s = 30; s < axis.length; s += 55) {
      if (this.inHall(s, 0)) continue;
      const offsets = lines.map((line) => {
        const near = line.reduce((best, p) => { const f = axis.find(p); return Math.abs(f.place - s) < Math.abs(best.place - s) ? f : best; }, { place: Infinity, offset: 0 });
        return near.offset;
      });
      const [low, high] = [Math.min(...offsets) - 2.5, Math.max(...offsets) + 2.2];
      const z = axis.rail(s);
      if (low < axis.low(s)) continue;
      for (const o of [low, high]) this.column(s, o, z - 0.45, z + 7.6, 0.11, STEEL, 4);
      this.block(s - 0.1, s + 0.1, low, high, z + 7.1, z + 7.35, STEEL);
    }
  }

  private platform({ name, ring }: RailwayFile["platforms"][number]): void {
    const { axis, solid } = this;
    const corners = ring.map((p) => ({ p, ...axis.find(p) }));
    const [from, to] = [Math.min(...corners.map((c) => c.place)), Math.max(...corners.map((c) => c.place))];
    const width = (s: number): [number, number] | null => {   // the platform's edges at a place
      const hits: number[] = [];
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length];
        if (a.place > s !== b.place > s) hits.push(a.offset + ((s - a.place) / (b.place - a.place)) * (b.offset - a.offset));
      });
      return hits.length > 1 ? [Math.min(...hits), Math.max(...hits)] : null;
    };
    const HIGH = 0.96;
    const rows = axis.cuts(from + 0.2, to - 0.2).map((s) => ({ s, edges: width(s) })).filter((r) => r.edges) as { s: number; edges: [number, number] }[];
    for (let i = 1; i < rows.length; i++) {
      const [{ s, edges: [a, b] }, { s: t, edges: [c, d] }] = [rows[i - 1], rows[i]];
      const [y, z] = [axis.rail(s) + HIGH, axis.rail(t) + HIGH];
      solid.place = s;
      solid.quad([axis.at(s, a, y), axis.at(t, c, z), axis.at(t, d, z), axis.at(s, b, y)], PAVING, STUFF.platform,
        [[s % 100, 0], [s % 100 + t - s, 0], [s % 100 + t - s, d - c], [s % 100, b - a]], [Math.min(255, Math.round((b - a) * 10)), 0, 0, 0]);
      this.wall(-1, axis.at(s, a, y - 1.4), axis.at(t, c, z - 1.4), axis.at(t, c, z), axis.at(s, a, y), CONCRETE, STUFF.plain);
      this.wall(1, axis.at(s, b, y - 1.4), axis.at(t, d, z - 1.4), axis.at(t, d, z), axis.at(s, b, y), CONCRETE, STUFF.plain);
      // A flat roof on a row of columns wherever no hall covers the platform. The ends stay open to the sky
      const middle = (a + b) / 2;
      if (this.inHall(s, middle) || this.inHall(t, middle) || s < from + 12 || t > to - 12) continue;
      const [low, high] = [y + 3.3, z + 3.3];
      for (const [side, e, f] of [[-1, a, c], [1, b, d]]) {   // the two halves lean towards the middle, where the rain runs off
        const [m, n] = [(a + b) / 2, (c + d) / 2];
        const [inner, outer] = [[axis.at(s, m, low), axis.at(t, n, high)], [axis.at(s, e, low + 0.35), axis.at(t, f, high + 0.35)]];
        const lift = ([x, h, k]: Point): Point => [x, h, k + 0.22];
        const face: [Point, Point, Point, Point] = side < 0 ? [outer[0], outer[1], inner[1], inner[0]] : [inner[0], inner[1], outer[1], outer[0]];
        solid.quad(face.map(lift) as [Point, Point, Point, Point], CANOPY);
        solid.quad([face[3], face[2], face[1], face[0]], CANOPY);
        this.wall(side, outer[0], outer[1], lift(outer[1]), lift(outer[0]), DARK, STUFF.plain);
      }
      if (Math.round(s) % 10 === 0) this.column(s, middle, y, low, 0.13, STEEL);
    }
    if (name && !this.parts.some((p) => p.kind === "station" && p.name === stationName(name))) {
      this.parts.push({ name: stationName(name), kind: "station", from, to, height: axis.rail((from + to) / 2) + HIGH + 3.9 });
    }
  }

  /** A roof from side to side over trains and platforms, open at both ends up to the height trains need. */
  private hall({ style, eaves, ridge, edges, station }: Hall): void {
    const { axis } = this;
    const part = this.parts.find((p) => p.kind === "station" && p.name === stationName(station));
    const [from, to] = [edges[0][0], edges.at(-1)![0]];
    if (part) Object.assign(part, { from: Math.min(part.from, from), to: Math.max(part.to, to), height: Math.max(part.height, axis.rail((from + to) / 2) + ridge) });
    const steps = style === "gable" ? 2 : style === "glass" ? 4 : 12;
    const profile = Array.from({ length: steps + 1 }, (_, k): Spot => {
      const t = style === "timber" || style === "barrel" ? (1 - Math.cos((Math.PI * k) / steps)) / 2 : k / steps;
      const up = style === "gable" ? 1 - Math.abs(2 * t - 1) : style === "glass" ? Math.min(1, 3 * Math.min(t, 1 - t)) : Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      return [t, eaves + (ridge - eaves) * up];
    });
    const lantern = style === "timber" ? [5, 6, 7] : [];
    const at = ([s, low, high]: Hall["edges"][number], [t, z]: Spot): Point => axis.at(s, low + t * (high - low), axis.rail(s) + z);
    const wide = edges[0][2] - edges[0][1];
    for (let i = 1; i < edges.length; i++) {
      const [e, f] = [edges[i - 1], edges[i]];
      const long = f[0] - e[0];
      this.solid.place = this.glass.place = e[0];
      for (let k = 1; k <= steps; k++) {
        const [p, q] = [profile[k - 1], profile[k]];
        const [u, v] = [p[0] * wide, q[0] * wide];
        const corners: [Point, Point, Point, Point] = [at(e, p), at(f, p), at(f, q), at(e, q)];
        const spots: Spot[] = [[e[0] % 100, u], [e[0] % 100 + long, u], [e[0] % 100 + long, v], [e[0] % 100, v]];
        const clear = style !== "timber" || lantern.includes(k);
        (clear ? this.glass : this.solid).quad(corners, clear ? DARK : TIMBER, clear ? STUFF.glass : STUFF.plain, spots, [clear && style !== "timber" ? 1 : 0, 0, 0, 0]);
      }
      // Side walls: brick with rows of arched windows at Bellevue, glass elsewhere
      for (const [side, t] of [[-1, 0], [1, 1]]) {
        const [a, b, c, d] = [at(e, [t, -0.45]), at(f, [t, -0.45]), at(f, [t, eaves]), at(e, [t, eaves])];
        const spots: [Spot, Spot, Spot, Spot] = [[e[0] % 100, 0], [e[0] % 100 + long, 0], [e[0] % 100 + long, eaves + 0.45], [e[0] % 100, eaves + 0.45]];
        if (style === "timber") this.wall(side, a, b, c, d, BRICK, STUFF.windows, spots);
        else if (side < 0) this.glass.quad([a, b, c, d], DARK, STUFF.glass, spots);
        else this.glass.quad([b, a, d, c], DARK, STUFF.glass, [spots[1], spots[0], spots[3], spots[2]]);
      }
      // Ribs carry the roof
      if (i % (style === "timber" ? 1 : 2) === 0 || i === 1) this.rib(e, profile, at, style === "timber" ? 0.12 : 0.18);
    }
    this.rib(edges.at(-1)!, profile, at, 0.2);
    // Glass closes both ends above the trains
    for (const [e, turn] of [[edges[0], -1], [edges.at(-1)!, 1]] as const) {
      this.glass.place = e[0];
      for (let k = 1; k <= steps; k++) {
        const [p, q] = [profile[k - 1], profile[k]];
        const foot = CLEAR + 0.9;
        if (Math.max(p[1], q[1]) <= foot) continue;
        const quad: [Point, Point, Point, Point] = [at(e, [p[0], foot]), at(e, [q[0], foot]), at(e, [q[0], Math.max(q[1], foot)]), at(e, [p[0], Math.max(p[1], foot)])];
        const spots: Spot[] = [[p[0] * wide, foot], [q[0] * wide, foot], [q[0] * wide, Math.max(q[1], foot)], [p[0] * wide, Math.max(p[1], foot)]];
        if (turn < 0) this.glass.quad([quad[1], quad[0], quad[3], quad[2]], DARK, STUFF.glass, [spots[1], spots[0], spots[3], spots[2]]);
        else this.glass.quad(quad, DARK, STUFF.glass, spots);
      }
    }
  }

  private rib(edge: Hall["edges"][number], profile: Spot[], at: (e: Hall["edges"][number], p: Spot) => Point, thick: number): void {
    const [s, low, high] = edge;
    this.solid.place = s;
    const line: Spot[] = [[0, -0.45], ...profile, [1, -0.45]];
    for (let k = 1; k < line.length; k++) {
      const [p, q] = [line[k - 1], line[k]];
      const deep = (spot: Spot, side: number): Point => {   // a flat bar just inside the skin
        const t = Math.min(Math.max(spot[0] + (0.5 - spot[0]) * side * 0.02, 0.002), 0.998);
        return at([s, low, high], [t, spot[1] - (side ? 0.45 : 0.06) * (spot[1] > 0 ? 1 : 0)]);
      };
      const [a, b, c, d] = [deep(p, 0), deep(q, 0), deep(q, 1), deep(p, 1)];
      const [dx, dy] = (() => { const [x, y] = this.axis.at(s + thick, 0, 0), [x0, y0] = this.axis.at(s, 0, 0); return [x - x0, y - y0]; })();
      const on = ([x, y, z]: Point): Point => [x + dx, y + dy, z];
      this.solid.quad([a, b, c, d], DARK);
      this.solid.quad([on(d), on(c), on(b), on(a)], DARK);
      this.solid.quad([d, c, on(c), on(d)], DARK);
    }
  }

  /** The name of each station on both sides of the viaduct, beside the nearest street. */
  private stations(): void {
    const { axis } = this;
    for (const part of this.parts.filter((p) => p.kind === "station")) {
      const middle = (part.from + part.to) / 2;
      const streets = this.openings.filter((o) => o.over === "street" && o.to > part.from - 40 && o.from < part.to + 40);
      const street = streets.sort((a, b) => Math.abs(a.from + a.to - 2 * middle) - Math.abs(b.from + b.to - 2 * middle))[0];
      const place = street ? ((street.from + street.to) / 2 < middle ? street.to + 8 : street.from - 8) : middle;
      for (const side of [-1, 1]) {
        const offset = side < 0 ? axis.low(place) - 0.14 : axis.high(place) + 0.14;
        const [[x, y], [x2, y2]] = [axis.at(place, 0, 0), axis.at(place + 1, 0, 0)];
        this.signs.push({ at: axis.at(place, offset, axis.rail(place) - 0.35), heading: side < 0 ? [x2 - x, y2 - y] : [x - x2, y - y2], text: part.name.replace(" station", "") });
      }
    }
  }
}

const stationName = (name: string) => `${name.replace(/^Berlin /, "")} station`;

/** What the panel tells about a part. */
export function describe(part: Part, axis: Axis): Record<string, string | number> {
  const middle = (part.from + part.to) / 2;
  const measured = "Line and platforms are from OpenStreetMap, the height is measured from the city's surface model of 2025";
  return {
    name: part.name, height_m: Math.round(part.height * 10) / 10,
    length_m: Math.round(part.to - part.from), width_m: Math.round(axis.high(middle) - axis.low(middle)),
    basis: part.kind === "station" ? `${measured}. Canopies, columns and windows are a usual form`
      : part.kind === "viaduct" ? `${measured}. The width of single arches and what stands in them are not recorded here`
        : `${measured}. Girders and columns are a usual form, not this bridge's own`,
    source: part.kind === "station" ? "https://www.openstreetmap.org" : "https://de.wikipedia.org/wiki/Berliner_Stadtbahn",
  };
}
