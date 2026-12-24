/** The shape of each monument, drawn from photographs around published main sizes. */
import * as THREE from "three";
import type { Spot } from "../walk/walk.ts";
import { eagle, horse, person, seated, wing } from "./figures.ts";
import type { Obstacle } from "./monuments.ts";
import { type Paint, type Point, Sculptor } from "./sculpt.ts";

const SANDSTONE: Paint = { colour: "#cdb48a" };
const SANDSTONE_DARK: Paint = { colour: "#b39a72" };
const PLASTER: Paint = { colour: "#e0d2b0" };
const GRANITE: Paint = { colour: "#8f8a82" };
const RED_GRANITE: Paint = { colour: "#8c675b", shine: 0.15 };
const COPPER: Paint = { colour: "#8fc0ab" };
const PATINA: Paint = { colour: "#639885", shine: 0.25 };
const BRONZE: Paint = { colour: "#55665d", shine: 0.3 };
const DARK_BRONZE: Paint = { colour: "#3b443c", shine: 0.3 };
const GOLD: Paint = { colour: "#e9ab2c", shine: 1 };
const GREY_STONE: Paint = { colour: "#a39a88" };
const LIMESTONE: Paint = { colour: "#d3cdbf" };
const MARBLE: Paint = { colour: "#e4e0d6", shine: 0.08 };
const IRON: Paint = { colour: "#23282a", shine: 0.2 };
const STEEL: Paint = { colour: "#8d9496", shine: 0.3 };
const ARMY_GREEN: Paint = { colour: "#56603c", shine: 0.1 };

/* ---------- Brandenburg Gate ---------- */

/** Middles of the six piers. The passages between them are 3.80, 3.80, 5.65, 3.80 and 3.80 m wide. */
const PIERS = [-15.25, -9.52, -3.79, 3.79, 9.52, 15.25];
const HALL_COLUMNS: Spot[] = [];
for (const x of [17.4, 20.1, 22.8, 25.5, 28.2, 31]) HALL_COLUMNS.push([x, 4.3]);
for (const x of [17.4, 31]) HALL_COLUMNS.push([x, -4.2]);
for (const y of [1.45, -1.4]) HALL_COLUMNS.push([31, y]);
for (const y of [-6.9, -9.5, -12.1, -14.7, -17.3, -19.9, -22.2]) HALL_COLUMNS.push([21, y]);
for (const x of [24, 27, 30]) HALL_COLUMNS.push([x, -22.2]);

export function gate(s: Sculptor): void {
  for (const x of PIERS) {
    for (const y of [-4.55, 4.55]) s.doric([x, y], 0, 13.5, 0.865, SANDSTONE, GRANITE, 24);
    s.slab(0.72, 3.75, 0, 0.5, GRANITE, [x, 0]);
    s.slab(0.62, 3.7, 0.5, 12.9, PLASTER, [x, 0]);
    s.slab(0.78, 3.75, 12.9, 13.5, SANDSTONE, [x, 0]);
  }
  // Beam in two steps, then the frieze with its grooved blocks
  s.slab(16.05, 5.42, 13.5, 14.1, SANDSTONE);
  s.slab(16.12, 5.49, 14.1, 14.75, SANDSTONE);
  s.slab(16.25, 5.62, 14.75, 14.9, SANDSTONE);
  s.slab(16, 5.37, 14.9, 16.2, SANDSTONE_DARK);
  const triglyph = (x: number, y: number, alongX: boolean) => {
    for (const k of [-0.25, 0, 0.25]) s.slab(alongX ? 0.1 : 0.06, alongX ? 0.06 : 0.1, 14.9, 16.2, SANDSTONE, alongX ? [x + k, y] : [x, y + k]);
  };
  const relief = (x: number, y: number, seed: number) => {   // panels between them carry reliefs
    for (let k = 0; k < 2; k++) s.ball([x - 0.28 + 0.52 * k, y, 15.4 + 0.12 * ((seed + k) % 3)], [0.2, 0.09, 0.42], SANDSTONE, 6);
  };
  for (let i = 0; i <= 16; i++) for (const y of [-5.42, 5.42]) {
    const x = -15.55 + i * 1.944;
    triglyph(x, y, true);
    if (i < 16) relief(x + 0.97, y, i);
  }
  for (let i = 0; i <= 5; i++) for (const x of [-16.05, 16.05]) triglyph(x, -4.95 + i * 1.98, false);
  s.slab(16.45, 5.82, 16.2, 16.42, SANDSTONE);
  for (let i = 0; i <= 33; i++) for (const y of [-6.1, 6.1]) s.slab(0.27, 0.3, 16.42, 16.55, SANDSTONE, [-16.04 + i * 0.972, y]);
  s.slab(16.95, 6.4, 16.55, 16.95, SANDSTONE);
  s.slab(16.98, 6.43, 16.95, 17.02, COPPER);
  // The upper storey: a level wall, steps that climb to the middle, and the block that carries the Quadriga
  s.slab(15.3, 4.35, 17.02, 19.35, SANDSTONE);
  s.slab(15.42, 4.47, 19.35, 19.5, SANDSTONE_DARK);
  for (let i = 0; i <= 30; i++) for (const y of [-4.5, 4.5]) s.slab(0.13, 0.13, 19.33, 19.5, SANDSTONE, [-15 + i, y]);
  s.slab(15.65, 4.7, 19.5, 19.78, SANDSTONE);
  s.slab(15.5, 4.55, 19.78, 19.86, COPPER);
  for (let i = 0; i < 7; i++) s.slab(14.6 - i * 1.42, 5.1 - i * 0.1, 17.02 + i * 0.32, 17.34 + i * 0.32, SANDSTONE);
  s.slab(4.65, 5.3, 17.02, 19.7, SANDSTONE);
  s.slab(4.8, 5.45, 19.7, 19.88, SANDSTONE_DARK);
  s.slab(5.05, 5.7, 19.88, 20.3, SANDSTONE);
  s.slab(3.95, 5.34, 17.65, 19.35, SANDSTONE_DARK);
  for (let i = 0; i < 17; i++) {   // the relief: a procession, reduced to walking figures
    const x = -3.6 + i * 0.45;
    s.limb([[x, -5.36, 17.8], [x + 0.06 * (i % 3), -5.4, 18.45], [x + 0.03, -5.4, 18.85]], [0.1, 0.15, 0.1], SANDSTONE, 6);
    s.ball([x + 0.04, -5.42, 19.08], [0.09, 0.09, 0.11], SANDSTONE, 6);
  }
  s.within([0, 0, 20.3], 0, 1, () => quadriga(s));
  s.both(() => sideHall(s));
}

function quadriga(s: Sculptor): void {
  s.slab(3.6, 4.6, 0, 0.1, PATINA);
  [-2.55, -0.88, 0.88, 2.55].forEach((x, i) => horse(s, [x, -2.1, 0.1], 3.3, Math.sign(x) * (i % 3 ? 0.4 : 1.2), x < 0 ? -1 : 1, PATINA));
  // Chariot: two spoked wheels, a curved car and the pole with its yoke
  s.both(() => {
    s.within([1.02, 1.9, 0.98], 90, 1, () => {
      s.wreath([0, 0, 0], 0.8, 0.08, PATINA);
      for (let k = 0; k < 5; k++) {
        const angle = (k * Math.PI) / 5;
        const [c, z] = [0.8 * Math.cos(angle), 0.8 * Math.sin(angle)];
        s.limb([[-c, 0, -z], [c, 0, z]], [0.045, 0.045], PATINA, 5);
      }
      s.ball([0, 0, 0], [0.16, 0.2, 0.16], PATINA, 8);
    });
    s.limb([[0.3, -2.4, 1.75], [1.7, -2.4, 1.85]], [0.05, 0.05], PATINA, 5);
    s.limb([[0.35, 1.1, 1.9], [0.88, -2.2, 2.35]], [0.022, 0.022], PATINA, 4);
    s.limb([[0.4, 1.1, 1.9], [2.55, -2.2, 2.35]], [0.022, 0.022], PATINA, 4);
  });
  s.limb([[0, 1.2, 0.95], [0, -2.4, 1.75]], [0.07, 0.05], PATINA, 6);
  s.loft([[0.75, 0.72, 0.7, 0, 1.9], [1.1, 0.82, 0.8, 0, 1.85], [1.75, 0.85, 0.86, 0, 1.8], [1.8, 0.8, 0.8, 0, 1.8]], PATINA, { folds: 10, depth: 0.05 });
  // Victoria with wings and the staff: wreath, iron cross and eagle
  person(s, [0, 1.8, 1.25], 0, 2.55, PATINA, { dress: "gown", right: [[-0.21, -0.1, 0.77], [-0.17, -0.2, 0.9]], left: [[0.19, -0.05, 0.62], [0.12, -0.2, 0.62]] });
  s.both(() => wing(s, [0.2, 2.05, 3.05], 1.25, 62, 0.22, PATINA));
  const [x, y] = [-0.43, 1.28];
  s.limb([[x, y, 1.2], [x, y, 4.05]], [0.045, 0.04], PATINA, 7);
  s.wreath([x, y, 4.4], 0.34, 0.075, PATINA);
  for (const turn of [0, 1, 2, 3]) {   // the arms of the cross widen outwards
    const [c, z] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn];
    s.block([x + 0.02 * c - 0.05 * Math.abs(z), y - 0.03, 4.4 + 0.02 * z - 0.05 * Math.abs(c)], [x + 0.15 * c + 0.05 * Math.abs(z), y + 0.03, 4.4 + 0.15 * z + 0.05 * Math.abs(c)], PATINA);
    s.block([x + 0.14 * c - 0.09 * Math.abs(z), y - 0.03, 4.4 + 0.14 * z - 0.09 * Math.abs(c)], [x + 0.26 * c + 0.09 * Math.abs(z), y + 0.03, 4.4 + 0.26 * z + 0.09 * Math.abs(c)], PATINA);
  }
  eagle(s, [x, y, 4.76], 0.82, PATINA);
}

/** Open hall beside the gate and the gatehouse in front of it. The city model gives their outlines and roofs. */
function sideHall(s: Sculptor): void {
  for (const at of HALL_COLUMNS) s.doric(at, 0, 7.9, 0.5, SANDSTONE, GRANITE, 16);
  // Hall, x 16.2 to 32.1; gatehouse, y -5 to -23
  for (const [a, b] of [[[16.2, -5.06], [32.07, 5.18]], [[20.3, -23], [30.75, -5.06]]] as [Spot, Spot][]) {
    const box = (grow: number, z0: number, z1: number, paint: Paint) => s.block([Math.max(16.2, a[0] - grow), a[1] - grow, z0], [b[0] + grow, b[1] + grow, z1], paint);
    box(-0.45, 7.9, 8.55, SANDSTONE);
    box(-0.5, 8.55, 9.1, SANDSTONE_DARK);
    box(0, 9.1, 9.4, SANDSTONE);
  }
  s.roof([16.2, -5.3], [32.3, 5.4], 9.4, 10.8, "x", COPPER, SANDSTONE);
  s.roof([20.05, -23.2], [31, 0], 9.4, 11, "y", COPPER, SANDSTONE);
  // The gatehouse behind its columns, with the windows and door seen from the square
  s.block([22.2, -21.1, 0], [28.8, -6, 7.95], PLASTER);
  s.block([22.05, -21.25, 0], [28.95, -5.9, 0.7], GRANITE);
  for (const [z0, z1] of [[0.4, 3.3], [4.9, 6.3]]) s.block([24.85, -21.28, z0], [26.15, -21, z1], IRON);
  for (const y of [-8.5, -13.5, -18.5]) s.block([22.02, y - 0.6, 4.9], [22.3, y + 0.6, 6.3], IRON);
}

/* ---------- Siegessäule ---------- */

export function victoryColumn(s: Sculptor): void {
  s.slab(13.6, 13.6, 0, 0.18, GRANITE);
  const base = (grow: number, z0: number, z1: number, paint: Paint) => {
    s.slab(11.35 + grow, 11.35 + grow, z0, z1, paint);
    s.slab(12.95 + grow, 8.1 + grow, z0, z1, paint);
    s.slab(8.1 + grow, 12.95 + grow, z0, z1, paint);
  };
  base(0.25, 0.18, 1.5, RED_GRANITE);
  base(0.12, 1.5, 1.8, RED_GRANITE);
  base(0, 1.8, 5.9, RED_GRANITE);
  base(0.3, 5.9, 6.5, RED_GRANITE);
  s.turned([[11.3, 6.5], [8.7, 7.3], [8.6, 7.8], [0, 7.8]], 48, GREY_STONE);
  for (let side = 0; side < 4; side++) {
    s.within([0, 0, 0], side * 90, 1, () => {   // bronze reliefs, melted figures in rows
      s.slab(6.6, 0.06, 3, 5.3, DARK_BRONZE, [0, -12.98]);
      for (let i = 0; i < 26; i++) {
        const x = -6.2 + i * 0.496;
        s.limb([[x, -13.04, 3.25], [x + 0.12 * ((i * 7) % 3 - 1), -13.1, 4.1], [x + 0.05, -13.08, 4.7 - 0.2 * (i % 3)]], [0.12, 0.2, 0.13], BRONZE, 5);
      }
      if (side % 2 === 0) s.slab(0.75, 0.1, 0.2, 2.8, IRON, [0, -13.15]);
    });
  }
  // Round hall: mosaic wall behind sixteen granite columns
  s.turned([[4.7, 7.8], [4.7, 14.8]], 40, { colour: "#a5803f", shine: 0.25 });
  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * 2 * Math.PI;
    const tints = ["#7a3b2c", "#35506b", "#c39a45", "#5c6b3a", "#8a5a3a"];
    s.limb([[4.72 * Math.cos(angle), 4.72 * Math.sin(angle), 9.3], [4.72 * Math.cos(angle), 4.72 * Math.sin(angle), 12 + 0.5 * (i % 3)]], [0.34, 0.24], { colour: tints[(i * 3) % 5] }, 5);
  }
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.5) / 16) * 2 * Math.PI;
    const at: [number, number] = [7.15 * Math.cos(angle), 7.15 * Math.sin(angle)];
    s.turned([[0.78, 7.8], [0.78, 8.05], [0.62, 8.2], [0.56, 8.35], [0.5, 13.9], [0.52, 14], [0.78, 14.55], [0.8, 14.8]], 14, RED_GRANITE, at);
    s.turned([[0.53, 13.85], [0.8, 14.5], [0.82, 14.82]], 14, DARK_BRONZE, at);
  }
  s.turned([[6.4, 14.8], [7.85, 14.8], [7.85, 15.5], [7.95, 15.5], [7.95, 16.6], [8.45, 16.9], [8.45, 17.3], [8.1, 17.45], [3.8, 18.2]], 48, GREY_STONE);
  // Shaft: four grooved drums, slimmer towards the top
  s.turned([[3.6, 18.1], [3.6, 18.6], [3.3, 18.8], [3.4, 19.1], [3.1, 19.4]], 32, GREY_STONE);
  const radius = (z: number) => 3.05 - ((z - 19.4) / 27.4) * 0.55;
  for (let drum = 0; drum < 4; drum++) {
    const [low, high] = [19.4 + drum * 6.85, 26.25 + drum * 6.85];
    s.fluted([0, 0], low, high - 0.45, radius(low), radius(high), 20, GREY_STONE);
    s.turned([[radius(high), high - 0.5], [radius(high) + 0.16, high - 0.4], [radius(high) + 0.16, high - 0.1], [radius(high), high]], 32, GREY_STONE);
    for (let i = 0; i < 20; i++) {
      const angle = ((i + 0.62) / 20) * 2 * Math.PI;
      const r = radius(low) - 0.02;
      const [c, d] = [Math.cos(angle), Math.sin(angle)];
      if (drum < 3) {   // captured gun barrels, twenty to a drum
        s.turned([[0.1, low + 0.5], [0.2, low + 0.6], [0.2, low + 1.5], [0.16, low + 1.6], [0.13, low + 3.5], [0.18, low + 3.7], [0.13, low + 3.75]], 7, GOLD, [r * c, r * d]);
      } else {          // garlands
        const next = angle + Math.PI / 20;
        s.limb([[r * c, r * d, low + 1.7], [(r + 0.06) * Math.cos(next), (r + 0.06) * Math.sin(next), low + 1.1], [r * Math.cos(next + Math.PI / 20), r * Math.sin(next + Math.PI / 20), low + 1.7]], [0.09, 0.15, 0.09], GOLD, 5);
      }
    }
    if (drum < 3) s.turned([[radius(low) + 0.12, low + 0.25], [radius(low) + 0.2, low + 0.4], [radius(low) + 0.12, low + 0.55]], 32, GOLD);
  }
  // Capital with eagles, viewing platform with gilded railing and dark cage
  s.turned([[2.5, 46.8], [2.7, 47.1], [2.5, 47.3], [2.7, 48.6], [3.4, 49.6]], 24, GREY_STONE);
  for (let i = 0; i < 8; i++) s.within([0, 0, 0], i * 45, 1, () => eagle(s, [0, -2.85, 47.5], 2.1, GREY_STONE));
  s.turned([[3.3, 49.6], [3.85, 49.8], [3.85, 50.66], [0, 50.66]], 8, GREY_STONE);
  for (let i = 0; i < 8; i++) {
    const corner = (k: number): [number, number] => [3.7 * Math.sin((k * Math.PI) / 4), 3.7 * Math.cos((k * Math.PI) / 4)];
    const [[ax, ay], [bx, by]] = [corner(i), corner(i + 1)];
    for (const [z, r, paint] of [[50.8, 0.05, GOLD], [51.75, 0.06, GOLD], [52.6, 0.03, IRON], [53.3, 0.04, IRON]] as const) s.limb([[ax, ay, z], [bx, by, z]], [r, r], paint, 5);
    for (let k = 0; k < 8; k++) {
      const [x, y] = [ax + ((bx - ax) * k) / 8, ay + ((by - ay) * k) / 8];
      const [ex, ey] = [ax + ((bx - ax) * (k + 1)) / 8, ay + ((by - ay) * (k + 1)) / 8];
      s.limb([[x, y, 50.8], [ex, ey, 51.75]], [0.025, 0.025], GOLD, 4);
      s.limb([[ex, ey, 50.8], [x, y, 51.75]], [0.025, 0.025], GOLD, 4);
      if (k % 2 === 0) s.limb([[x, y, 51.75], [x, y, 53.3]], [0.025, 0.025], IRON, 4);
    }
  }
  s.turned([[2, 50.66], [2, 51], [1.85, 51.2], [1.85, 53.7], [2.05, 53.95], [2.05, 54.2], [1.6, 54.45], [0, 54.45]], 28, GREY_STONE);
  // Victoria, 8.32 m, lifts the laurel wreath and holds the staff that ends at 67 m
  const foot = 54.45;
  person(s, [0, 0, foot], 0, 8.32, GOLD, { dress: "gown", hat: "helmet", right: [[-0.23, -0.12, 0.87], [-0.33, -0.2, 1.0]], left: [[0.2, -0.08, 0.68], [0.12, -0.2, 0.74]] });
  s.wreath([-2.75, -1.85, foot + 9.05], 0.62, 0.11, GOLD);
  s.both(() => wing(s, [0.6, 0.85, foot + 6.3], 4.4, 48, 0.3, GOLD));
  s.limb([[1, -1.68, foot + 3.2], [1, -1.68, 65]], [0.09, 0.08], GOLD, 7);
  s.wreath([1, -1.68, 65.5], 0.5, 0.1, GOLD);
  s.block([0.7, -1.74, 65.42], [1.3, -1.62, 65.58], GOLD);
  s.block([0.92, -1.74, 65.2], [1.08, -1.62, 65.8], GOLD);
  s.turned([[0.04, 66], [0.16, 66.35], [0.02, 67]], 6, GOLD, [1, -1.68]);
}

/* ---------- Soviet War Memorial ---------- */

const STOA = { middle: -32.6, inner: 31, outer: 34.6 };   // two arcs fitted to the city's outline
const STOA_PILLARS = [[7.7, 10.6], [14.2, 18.4], [22, 26.2], [29.8, 34.2]];   // degrees from the axis
const onArc = (radius: number, degrees: number): [number, number] =>
  [radius * Math.sin((degrees * Math.PI) / 180), STOA.middle + radius * Math.cos((degrees * Math.PI) / 180)];

/** A curved block between two angles and two radii. */
function bend(s: Sculptor, from: number, to: number, r0: number, r1: number, z0: number, z1: number, paint: Paint): void {
  const steps = Math.max(1, Math.round((to - from) / 2.5));
  const corners: Point[] = [];
  const quad = (a: Point, b: Point, c: Point, d: Point) => corners.push(a, b, c, a, c, d);
  const p = (r: number, degrees: number, z: number): Point => [...onArc(r, degrees), z];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
    quad(p(r0, a, z0), p(r0, b, z0), p(r0, b, z1), p(r0, a, z1));
    quad(p(r1, b, z0), p(r1, a, z0), p(r1, a, z1), p(r1, b, z1));
    quad(p(r0, a, z1), p(r0, b, z1), p(r1, b, z1), p(r1, a, z1));
    quad(p(r1, a, z0), p(r1, b, z0), p(r0, b, z0), p(r0, a, z0));
  }
  quad(p(r1, from, z0), p(r0, from, z0), p(r0, from, z1), p(r1, from, z1));
  quad(p(r0, to, z0), p(r1, to, z0), p(r1, to, z1), p(r0, to, z1));
  s.triangles(corners, paint);
}

export function sovietMemorial(s: Sculptor): void {
  s.both(() => {
    bend(s, 4, 35, 30.4, 35.3, 0, 0.25, GRANITE);
    for (const [a, b] of STOA_PILLARS) {
      bend(s, a, b, 31.1, 34.5, 0.25, 6.3, LIMESTONE);
      const middle = (a + b) / 2;   // each pillar has a raised strip with a gilded emblem
      bend(s, middle - 0.9, middle + 0.9, 30.98, 34.62, 0.25, 6.3, LIMESTONE);
      const [x, y] = onArc(30.94, middle);
      s.within([x, y, 5.5], -middle, 1, () => s.wreath([0, 0, 0], 0.3, 0.06, GOLD));
    }
    bend(s, 4, 34.2, 31, 34.6, 6.3, 7.35, LIMESTONE);
    bend(s, 4, 34.6, 30.75, 34.85, 7.35, 7.7, LIMESTONE);
  });
  // Middle block in steps, 12 m high, under the 8 m soldier
  s.slab(3.3, 4.2, 0, 0.5, GRANITE);
  s.slab(2.85, 3.75, 0.5, 10.3, LIMESTONE);
  s.slab(3, 3.9, 10.3, 10.6, LIMESTONE);
  s.slab(2.3, 3, 10.6, 11.4, LIMESTONE);
  s.slab(1.7, 2.2, 11.4, 12, LIMESTONE);
  s.slab(1.9, 0.06, 4.2, 7.6, GRANITE, [0, -3.76]);
  for (let i = 0; i < 6; i++) s.slab(1.35 - 0.12 * (i % 3), 0.04, 4.7 + i * 0.44, 4.85 + i * 0.44, GOLD, [0, -3.82]);   // stands for the inscription
  person(s, [0, -0.4, 12], 0, 8, BRONZE, { dress: "soldier", hat: "helmet", cloak: true, left: [[0.22, -0.08, 0.66], [0.25, -0.2, 0.5]], right: [[-0.19, 0.03, 0.64], [-0.15, -0.05, 0.5]] });
  s.limb([[-1.35, 0.55, 18.4], [-1.05, 0.75, 14.6]], [0.09, 0.13], BRONZE, 6);   // rifle on the shoulder
  for (const [x, y] of [[-7.1, -32.8], [7, -32.8]]) {   // sarcophagi
    s.slab(0.75, 1.35, 0, 0.35, GRANITE, [x, y]);
    s.slab(0.6, 1.2, 0.35, 0.6, IRON, [x, y]);
  }
  s.within([-22.3, -31.5, 0], 0, 1, () => howitzer(s));
  s.within([21.6, -31.5, 0], 0, 1, () => howitzer(s));
  s.within([-38.8, -51.2, 0], 0, 1, () => tank(s));
  s.within([38.9, -51, 0], 0, 1, () => tank(s));
}

function howitzer(s: Sculptor): void {
  s.slab(4, 3.3, 0, 0.5, LIMESTONE);
  s.both(() => {
    s.within([0.95, 0, 1.15], 90, 1, () => { s.wreath([0, 0, 0], 0.52, 0.14, IRON); s.ball([0, 0, 0], [0.42, 0.12, 0.42], ARMY_GREEN, 10); });
    s.limb([[0.3, 0.4, 1.1], [1.3, 2.9, 0.7]], [0.12, 0.09], ARMY_GREEN, 6);
    s.block([0.16, -0.75, 1.1], [0.95, -0.68, 2.2], ARMY_GREEN);
  });
  s.limb([[0, 0.9, 1.6], [0, -0.6, 2.0], [0, -3, 2.75], [0, -3.35, 2.86]], [0.2, 0.17, 0.11, 0.17], ARMY_GREEN, 9);
  s.limb([[0, 0.5, 1.4], [0, -1.6, 2.02]], [0.13, 0.13], ARMY_GREEN, 7);
}

/** A T-34: 3 m wide and 6 m long without the gun. */
function tank(s: Sculptor): void {
  s.slab(2.3, 4, 0, 1.6, LIMESTONE);
  s.slab(2.45, 4.15, 1.6, 1.85, LIMESTONE);
  s.within([0, 0, 1.85], 0, 1, () => {
    s.both(() => {
      s.block([1, -2.45, 0.05], [1.5, 2.45, 0.14], IRON);
      s.block([1, -2.8, 0.82], [1.5, 2.8, 0.92], IRON);
      for (let i = 0; i < 5; i++) s.add(disc(0.41, 0.4, [1.25, -1.95 + i * 0.98, 0.52]), ARMY_GREEN);
      for (const y of [-2.75, 2.75]) s.add(disc(0.3, 0.38, [1.25, y, 0.6]), ARMY_GREEN);
    });
    s.loft([[0.4, 0.95, 2.6], [0.95, 1.45, 3], [1.5, 1.05, 2.1, 0, 0.35]], ARMY_GREEN, { sides: 4 });
    s.block([-0.98, -2.5, 0.4], [0.98, 2.6, 1], ARMY_GREEN);
    s.block([-1.05, -1.4, 1], [1.05, 2.2, 1.5], ARMY_GREEN);
    s.loft([[1.5, 0.95, 1.2, 0, -0.35], [1.95, 0.85, 1.1, 0, -0.35], [2.2, 0.62, 0.8, 0, -0.3]], ARMY_GREEN, { sides: 12 });
    s.limb([[0, -1.3, 1.85], [0, -4.2, 1.95]], [0.14, 0.08], ARMY_GREEN, 8);
  });
}

/** A wheel lying across the axis x. */
function disc(radius: number, width: number, [x, y, z]: Point): THREE.BufferGeometry {
  const helper = new Sculptor();
  helper.turned([[0, -width / 2], [radius, -width / 2], [radius, width / 2], [0, width / 2]], 14, IRON);
  const shape = helper.finish().rotateY(Math.PI / 2).translate(x, y, z);
  return shape;
}

/* ---------- Bismarck, Moltke, Roon ---------- */

export function bismarck(s: Sculptor): void {
  s.slab(10, 6, 0, 0.2, RED_GRANITE);
  s.slab(9.2, 5.4, 0.2, 0.4, RED_GRANITE);
  s.slab(8.4, 4.8, 0.4, 0.6, RED_GRANITE);
  s.slab(7.45, 2.9, 0.6, 2.7, RED_GRANITE);
  s.turned([[4, 0.6], [4, 2.7]], 32, RED_GRANITE, [0, -0.6]);
  s.slab(7.6, 3.05, 2.7, 3, RED_GRANITE);
  s.turned([[4.15, 2.7], [4.15, 3], [0, 3]], 32, RED_GRANITE, [0, -0.6]);
  s.slab(2, 2, 3, 3.5, RED_GRANITE);
  s.loft([[3.5, 1.85, 1.85], [3.8, 1.6, 1.6], [7.4, 1.45, 1.45]].map(([z, x, y]) => [z, x * 1.3, y * 1.3] as [number, number, number]), RED_GRANITE, { sides: 8 });
  s.slab(1.95, 1.95, 7.4, 7.7, RED_GRANITE);
  s.slab(1.75, 1.75, 7.7, 8.1, RED_GRANITE);
  s.slab(1.4, 1.4, 8.1, 8.4, DARK_BRONZE);
  person(s, [0, 0, 8.4], 0, 6.6, DARK_BRONZE, { hat: "helmet", cloak: true, left: [[0.2, 0.03, 0.62], [0.19, -0.09, 0.5]], right: [[-0.2, -0.03, 0.63], [-0.2, -0.17, 0.52]] });
  s.limb([[1.26, -0.6, 11.7], [1.7, 1.4, 9.1]], [0.07, 0.05], DARK_BRONZE, 5);   // sabre
  s.slab(0.35, 0.35, 8.4, 11.6, DARK_BRONZE, [-1.35, -1]);                        // support with the founding charter
  // Atlas in front, Siegfried behind, the Sibyl and Germania at the sides
  seated(s, [0, -3.4, 2.5], 0, 2.5, DARK_BRONZE, false);
  s.ball([0, -3.1, 5.5], [0.85, 0.85, 0.85], DARK_BRONZE, 14);
  person(s, [0, 3, 3], 180, 2.8, DARK_BRONZE, { dress: "soldier", right: [[-0.22, -0.1, 0.85], [-0.12, -0.2, 1]] });
  beast(s, [-5.4, -0.4, 3], -1);
  seated(s, [-5.2, -0.5, 3.3], -15, 2.4, DARK_BRONZE);
  beast(s, [5.4, -0.4, 3], 1);
  person(s, [5.1, -0.5, 3.7], 10, 3, DARK_BRONZE, { dress: "gown", hat: "helmet", right: [[-0.22, -0.06, 0.8], [-0.24, -0.14, 0.95]] });
}

/** The lying sphinx or panther under a side figure. */
function beast(s: Sculptor, at: Point, side: number): void {
  s.within(at, 0, 1, () => {
    s.block([-1.7, -0.7, 0], [1.7, 0.7, 0.2], DARK_BRONZE);
    s.limb([[-side * 1.1, 0.1, 0.55], [0, 0, 0.6], [side * 0.95, 0, 0.75], [side * 1.35, -0.05, 1.25]], [0.45, 0.4, 0.42, 0.28], DARK_BRONZE, 10);
    for (const y of [-0.35, 0.35]) s.limb([[side * 0.9, y, 0.5], [side * 1.65, y, 0.32]], [0.2, 0.13], DARK_BRONZE, 7);
    s.limb([[-side * 1.1, -0.45, 0.45], [-side * 0.5, -0.6, 0.32]], [0.3, 0.13], DARK_BRONZE, 7);
  });
}

function pedestal(s: Sculptor, stone: Paint): void {
  s.slab(2.5, 2.5, 0, 0.35, stone);
  s.slab(2, 2, 0.35, 0.8, stone);
  s.slab(1.75, 1.75, 0.8, 1.3, stone);
  s.slab(1.5, 1.5, 1.3, 5.1, stone);
  s.slab(1.65, 1.65, 5.1, 5.35, stone);
  s.slab(1.85, 1.85, 5.35, 5.7, stone);
  s.slab(1.5, 1.5, 5.7, 6, stone);
}

export function moltke(s: Sculptor): void {
  pedestal(s, MARBLE);
  s.both(() => {   // scrolls on the corners
    s.limb([[1.5, -1.45, 1.5], [1.55, -1.5, 3], [1.45, -1.45, 5]], [0.28, 0.16, 0.2], MARBLE, 7);
    s.slab(0.09, 0.03, 4.3, 4.75, GOLD, [0.15, -1.52]);
    s.slab(0.09, 0.03, 4.3, 4.75, GOLD, [0.5, -1.52]);
    s.slab(0.09, 0.03, 4.3, 4.75, GOLD, [0.85, -1.52]);
  });
  s.slab(1.15, 0.45, 6, 8.4, MARBLE, [0, 0.75]);
  s.slab(1.28, 0.55, 8.4, 8.65, MARBLE, [0, 0.75]);
  person(s, [0, 0.05, 6], 0, 5, MARBLE, { hat: "cap", right: [[-0.19, -0.04, 0.63], [-0.02, -0.15, 0.52]], left: [[0.19, -0.04, 0.63], [0.02, -0.15, 0.53]] });
}

export function roon(s: Sculptor): void {
  pedestal(s, LIMESTONE);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) s.slab(0.12, 0.03, 4, 4.4, GOLD, [x, -1.52]);
  s.slab(1.3, 1.1, 6, 6.15, BRONZE);
  person(s, [0, 0, 6.15], 0, 4.75, BRONZE, { right: [[-0.24, 0.04, 0.63], [-0.12, -0.05, 0.56]], left: [[0.19, -0.02, 0.62], [0.2, -0.13, 0.52]] });
  s.loft([[6.15, 0.42, 0.4, -0.85, 0.35], [7.6, 0.34, 0.32, -0.85, 0.35], [8.2, 0.42, 0.36, -0.85, 0.3], [8.4, 0.2, 0.2, -0.85, 0.3]], BRONZE, { folds: 7, depth: 0.2 });
  s.turned([[0.3, 8.35], [0.28, 8.6], [0.12, 8.8], [0.03, 9.05]], 10, BRONZE, [0.95, -0.72]);   // helmet in his hand
}

/* ---------- Poets and composers ---------- */

function fence(s: Sculptor, radius: number, height: number): void {
  const corner = (k: number): [number, number] => [radius * Math.sin(((k + 0.5) * Math.PI) / 4), -radius * Math.cos(((k + 0.5) * Math.PI) / 4)];
  for (let i = 0; i < 8; i++) {
    const [[ax, ay], [bx, by]] = [corner(i), corner(i + 1)];
    for (const z of [0.25, height - 0.12]) s.limb([[ax, ay, z], [bx, by, z]], [0.035, 0.035], IRON, 4);
    const bars = Math.round(Math.hypot(bx - ax, by - ay) / 0.28);
    for (let k = 0; k < bars; k++) {
      const [x, y] = [ax + ((bx - ax) * k) / bars, ay + ((by - ay) * k) / bars];
      s.slab(k ? 0.014 : 0.05, k ? 0.014 : 0.05, 0, height + (k ? 0 : 0.12), IRON, [x, y]);
    }
  }
}

export function composers(s: Sculptor): void {
  s.turned([[5.6, 0], [5.6, 0.2], [5.1, 0.2], [5.1, 0.4], [4.6, 0.4], [4.6, 0.6], [0, 0.6]], 40, GREY_STONE);
  /** Six-sided body: three broad faces with a composer each, and narrow ones between them. */
  const body = (rings: [number, number][], paint: Paint) => {
    const corners: Point[] = [];
    const angles = [-38, 38, 82, 158, 202, 278].map((a) => ((a - 90) * Math.PI) / 180);
    const p = ([r, z]: [number, number], k: number): Point => [r * Math.cos(angles[k % 6]), r * Math.sin(angles[k % 6]), z];
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < 6; k++) {
      const [a, b, c, d] = [p(rings[i - 1], k), p(rings[i - 1], k + 1), p(rings[i], k + 1), p(rings[i], k)];
      corners.push(a, b, c, a, c, d);
    }
    for (let k = 0; k < 6; k++) corners.push([0, 0, rings.at(-1)![1]], p(rings.at(-1)!, k), p(rings.at(-1)!, k + 1));
    s.triangles(corners, paint);
  };
  body([[2.9, 0.6], [2.9, 0.95], [2.65, 1.1], [2.25, 1.9], [2.05, 2.2], [1.9, 5.3], [2, 5.5]], MARBLE);
  body([[2.35, 5.5], [2.5, 5.75], [2.5, 6], [2.1, 6.2]], MARBLE);
  s.turned([[1.8, 6.15], [1.75, 6.5], [1.45, 7], [0.9, 7.35], [0, 7.5]], 24, MARBLE);
  for (let i = 0; i < 3; i++) {
    s.within([0, 0, 0], i * 120, 1, () => {
      // Niche: the shaded recess, its arch, and the half figure on a bracket
      const y = -1.52;
      s.slab(0.68, 0.1, 2.5, 4.3, SANDSTONE_DARK, [0, y]);
      s.add(arch(0.68, 0.1, 4.3, y), SANDSTONE_DARK);
      s.limb(Array.from({ length: 9 }, (_, k): Point => [-0.76 * Math.cos((k * Math.PI) / 8), y - 0.1, 4.3 + 0.76 * Math.sin((k * Math.PI) / 8)]), Array(9).fill(0.09), MARBLE, 5);
      s.loft([[1.7, 0.3, 0.25, 0, y - 0.15], [2.3, 0.45, 0.35, 0, y - 0.2], [2.6, 0.62, 0.42, 0, y - 0.2], [2.72, 0.62, 0.42, 0, y - 0.2]], MARBLE);
      s.within([0, y - 0.18, 1.35], 0, 2.75, () => {
        s.loft([[0.5, 0.13, 0.095], [0.62, 0.105, 0.08], [0.75, 0.13, 0.086], [0.81, 0.13, 0.066], [0.855, 0.04, 0.04]], MARBLE, { folds: 6, depth: 0.06 });
        s.both(() => s.limb([[0.13, 0, 0.78], [0.17, -0.03, 0.63], [0.04, -0.12, 0.62]], [0.048, 0.038, 0.026], MARBLE));
        s.ball([0, -0.01, 0.93], [0.046, 0.053, 0.062], MARBLE);
        s.ball([0, 0.012, 0.945], [0.06, 0.055, 0.06], MARBLE);
      });
    });
    s.within([0, 0, 0], 60 + i * 120, 1, () => {   // gilded ornaments on the narrow sides and the roof ribs
      s.limb([[0, -1.92, 4.9], [0, -2.02, 4.4], [0, -1.98, 3.9]], [0.28, 0.2, 0.08], GOLD, 7);
      s.limb([[0, -2.15, 6.25], [0, -1.85, 6.7], [0, -1.2, 7.2], [0, -0.45, 7.7], [0, -0.3, 8.1]], [0.24, 0.13, 0.1, 0.12, 0.1], GOLD, 7);
    });
  }
  for (let i = 0; i < 3; i++) person(s, [0.3 * Math.sin((i * 2 * Math.PI) / 3), -0.3 * Math.cos((i * 2 * Math.PI) / 3), 8], i * 120, 1.35, GOLD, { dress: "soldier", right: [[-0.2, -0.05, 0.92], [-0.17, -0.12, 1.1]], left: [[0.2, -0.05, 0.92], [0.17, -0.12, 1.1]] });
  s.within([0, 0, 9.62], 0, 1, () => {
    for (let k = 0; k < 14; k++) s.ball([0.62 * Math.cos((k * Math.PI) / 7), 0.62 * Math.sin((k * Math.PI) / 7), 0.08 * (k % 2)], [0.22, 0.22, 0.2], GOLD, 6);
  });
  s.turned([[0.5, 9.6], [0.5, 9.85], [0, 10]], 10, GOLD);
}

/** The half round top of a niche, facing the front. */
function arch(radius: number, half: number, z: number, y: number): THREE.BufferGeometry {
  const helper = new Sculptor();
  helper.turned([[0, -half], [radius, -half], [radius, half], [0, half]], 24, MARBLE);
  return helper.finish().rotateX(Math.PI / 2).translate(0, y, z);
}

export function goethe(s: Sculptor): void {
  s.turned([[3.1, 0], [3.1, 0.18], [2.75, 0.18], [2.75, 0.36], [2.4, 0.36], [2.4, 0.55], [0, 0.55]], 32, MARBLE);
  s.turned([[1.25, 0.55], [1.25, 0.8], [1.05, 0.95], [0.95, 1.1], [0.88, 2.8], [1.05, 2.95], [1.1, 3.12], [0.8, 3.16], [0.8, 3.28], [0, 3.28]], 32, MARBLE);
  person(s, [0, 0, 3.28], 0, 2.72, MARBLE, { cloak: true, right: [[-0.19, 0.04, 0.64], [-0.13, 0.05, 0.54]], left: [[0.18, -0.03, 0.62], [0.12, -0.13, 0.62]] });
  for (let i = 0; i < 3; i++) s.within([0, 0, 0], i * 120 + 60, 1, () => {   // Poetry, Drama and Science, each with a child
    s.slab(0.5, 0.35, 0.55, 1, MARBLE, [0, -1.3]);
    seated(s, [0, -1.35, 0.55], 0, 1.55, MARBLE);
    person(s, [0.62, -1.4, 0.55], -20, 1.05, MARBLE, { dress: "soldier" });
  });
  fence(s, 4.1, 1.25);
}

export function lessing(s: Sculptor): void {
  s.turned([[2.6, 0], [2.6, 0.2], [2.2, 0.2], [2.2, 0.45], [0, 0.45]], 8, GREY_STONE, [0, 0], Math.PI / 8);
  s.slab(1.35, 1.35, 0.45, 0.9, RED_GRANITE);
  s.loft([[0.9, 1.35, 1.35], [1.3, 1.1, 1.1], [2.4, 0.95, 0.95], [3.4, 1.05, 1.05]], RED_GRANITE, { sides: 8 });
  s.slab(1.05, 1.05, 3.4, 3.65, RED_GRANITE);
  s.slab(0.85, 0.85, 3.65, 4, RED_GRANITE);
  person(s, [0, 0, 4], 0, 3, MARBLE, { right: [[-0.22, 0.03, 0.64], [-0.12, -0.04, 0.55]], left: [[0.19, -0.02, 0.62], [0.17, -0.12, 0.55]] });
  seated(s, [0, -1.3, 0.75], 0, 1.7, BRONZE, false);   // the genius of humanity with his fire bowl
  s.limb([[0.3, -1.45, 2.1], [0.65, -1.6, 2.7]], [0.07, 0.05], BRONZE, 6);
  s.turned([[0.06, 2.7], [0.24, 2.85], [0.2, 2.9], [0.08, 3.1], [0, 3.2]], 9, BRONZE, [0.67, -1.62]);
  fence(s, 4.1, 1.1);
}

export function wagner(s: Sculptor): void {
  s.slab(3.6, 3.6, 0, 0.45, MARBLE);
  s.slab(3, 3, 0.45, 0.7, MARBLE);
  s.slab(2.5, 2.5, 0.7, 0.95, MARBLE);
  s.slab(1.45, 1.45, 0.95, 1.4, MARBLE);
  s.slab(1.2, 1.2, 1.4, 3.6, MARBLE);
  s.slab(1.35, 1.35, 3.6, 3.85, MARBLE);
  s.slab(0.75, 0.6, 3.85, 4.65, MARBLE, [0, 0.35]);
  s.slab(0.75, 0.14, 4.65, 5.75, MARBLE, [0, 0.85]);
  seated(s, [0, 0.35, 3.85], 0, 2.7, MARBLE);
  person(s, [1.1, -1.75, 0.95], 60, 2, MARBLE, { cloak: true, right: [[-0.2, -0.1, 0.85], [-0.16, -0.18, 1.02]] });   // Wolfram
  seated(s, [-1.75, -0.6, 0.95], -60, 1.7, MARBLE);
  seated(s, [1.8, 0.7, 0.95], 80, 1.6, MARBLE);
  // The shelter of 1987, 9.3 m high in the city model
  for (const x of [-4.75, 4.75]) {
    for (const y of [-4.6, 0, 4.6]) s.limb([[x, y, 0], [x, y, 5]], [0.12, 0.12], STEEL, 8);
    s.limb([[x, -4.8, 5], [x, 4.8, 5]], [0.12, 0.12], STEEL, 6);
  }
  for (let i = 0; i < 17; i++) {
    const y = -4.8 + i * 0.6;
    const bow = Array.from({ length: 15 }, (_, k): Point => [-4.75 * Math.cos((k * Math.PI) / 14), y, 5 + 4.24 * Math.sin((k * Math.PI) / 14)]);
    s.limb(bow, bow.map(() => 0.06), STEEL, 4);
  }
}

/* ---------- What stops a walker ---------- */

export const gateObstacles: Obstacle[] = [
  ...PIERS.map((x) => ({ x, y: 0, rx: 0.97, ry: 5.5 })),
  ...[1, -1].flatMap((side) => [
    ...HALL_COLUMNS.map(([x, y]) => ({ x: side * x, y, radius: 0.56 })),
    { x: side * 25.5, y: -13.5, rx: 3.45, ry: 7.75 },
  ]),
];
export const stoaObstacles: Obstacle[] = STOA_PILLARS.flatMap(([a, b]) => [1, -1].flatMap((side) =>
  [0.2, 0.8].flatMap((part) => [31.9, 33.7].map((r) => {
    const [x, y] = onArc(r, a + (b - a) * part);
    return { x: side * x, y, radius: 1 };
  }))));
