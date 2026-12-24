/**
 * The Reichstag building. Its outline is the city's 3D model and its heights are the surface model of 2025.
 * Window axes, columns and storeys were measured in a photograph taken straight from the front; ornaments,
 * statues and the ribs of the dome are illustrations.
 * The frame: x along the front, the lawn and the steps on the -y side.
 */
import type { Spot } from "../walk/walk.ts";
import type { Paint, Point, Sculptor } from "./sculpt.ts";

const STONE: Paint = { colour: "#cdbfa2" };
const TRIM: Paint = { colour: "#d8ccb2" };
const SHADE: Paint = { colour: "#a99b80" };
const ROOF: Paint = { colour: "#8d9599", shine: 0.25 };
const PANE: Paint = { colour: "#2b3a42", shine: 0.6 };
const DOME: Paint = { colour: "#a9bcc4", shine: 0.7 };
const STEEL: Paint = { colour: "#7d878c", shine: 0.4 };
const POLE: Paint = { colour: "#e2e4e4", shine: 0.4 };

/** Heights in metres: top of the rough base, cornice, edge of the roof, and roof of the corner towers. */
const [BASE, CORNICE, EDGE, TOWER] = [6.2, 26, 28.4, 40.5];
/** Middle of the dome, and its outline from the surface model. */
const DOME_AT: Spot = [0, -2.5];
const OUTLINE: [r: number, z: number][] = [[19.6, 30], [19, 35.2], [17.8, 39.8], [16, 44], [13, 47.7], [10, 50.4], [7, 51.9], [4, 53], [0, 53.4]];

/** A flat half disc that faces -y. */
function halfDisc(s: Sculptor, [x, y, z]: Point, r: number, paint: Paint): void {
  const rim = Array.from({ length: 9 }, (_, k): Point => [x - r * Math.cos((k * Math.PI) / 8), y, z + r * Math.sin((k * Math.PI) / 8)]);
  s.triangles(rim.slice(1).flatMap((p, k) => [[x, y, z] as Point, p, rim[k]]), paint);
}

/** A window on a wall that faces -y at y = 0. */
function pane(s: Sculptor, x: number, sill: number, w: number, h: number, crown: "arch" | "gable" | "shelf"): void {
  const straight = crown === "arch" ? h - w / 2 : h;
  s.slab(w / 2, 0.06, sill, sill + straight, PANE, [x, 0]);
  if (crown === "arch") {
    halfDisc(s, [x, -0.05, sill + straight], w / 2 + 0.34, TRIM);
    halfDisc(s, [x, -0.1, sill + straight], w / 2, PANE);
  }
  for (const side of [-1, 1]) s.slab(0.16, 0.14, sill, sill + straight, TRIM, [x + side * (w / 2 + 0.16), 0]);
  s.slab(w / 2 + 0.4, 0.22, sill - 0.35, sill, TRIM, [x, 0]);
  if (crown === "arch") return;
  const top = sill + h;
  s.slab(w / 2 + 0.45, 0.32, top + 0.15, top + 0.45, TRIM, [x, 0]);
  if (crown === "gable") s.triangles([[x - w / 2 - 0.45, -0.3, top + 0.45], [x + w / 2 + 0.45, -0.3, top + 0.45], [x, -0.3, top + 1.35]], TRIM);
}

/** A column that stands against or before a wall. */
function column(s: Sculptor, [x, y]: Spot, r: number, sides = 10): void {
  s.slab(r * 1.35, r * 1.35, BASE, BASE + 0.8, TRIM, [x, y]);
  s.turned([[r, BASE + 0.8], [r * 0.86, 22.6], [r * 1.3, 24], [0, 24]], sides, TRIM, [x, y]);
}

/** One stretch of wall with its storeys, seen from the front at y = 0: a small window, a tall arch and an upper window on each axis. */
function storeys(s: Sculptor, axes: number[], columns: number[]): void {
  for (const x of axes) {
    s.slab(0.75, 0.06, 3, 4.3, PANE, [x, 0]);
    pane(s, x, 6.9, 2.9, 6.4, "arch");
    pane(s, x, 16, 1.8, 3.2, "gable");
  }
  for (const x of columns) column(s, [x, -0.25], 0.72, 8);
}

/** A row of `count` places, `step` apart, around zero. */
const row = (count: number, step: number): number[] => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step);

/** A block of the building with its base, cornice and parapet. */
function mass(s: Sculptor, [x0, y0]: Spot, [x1, y1]: Spot, top = EDGE): void {
  const [x, y, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2];
  s.slab(rx + 0.35, ry + 0.35, 0, BASE - 0.4, SHADE, [x, y]);
  s.slab(rx + 0.5, ry + 0.5, BASE - 0.4, BASE, TRIM, [x, y]);
  s.slab(rx, ry, BASE, top, STONE, [x, y]);
  s.slab(rx + 0.35, ry + 0.35, 24, 24.5, TRIM, [x, y]);
  s.slab(rx + 1, ry + 1, CORNICE - 0.6, CORNICE, TRIM, [x, y]);
}

/** The three sides of a corner tower's big window bay and the lookout with its three arches. */
function tower(s: Sculptor, [x, y]: Spot, turns: number[]): void {
  mass(s, [x - 9, y - 9], [x + 9, y + 9]);
  mass(s, [x - 6.3, y - 11.7], [x + 6.3, y + 11.7]);
  mass(s, [x - 11.7, y - 6.3], [x + 11.7, y + 6.3]);
  s.slab(8.2, 8.2, EDGE, 31, STONE, [x, y]);
  s.slab(7.2, 7.2, 31, 38.6, STONE, [x, y]);
  s.slab(7.5, 7.5, 31, 31.5, TRIM, [x, y]);
  s.slab(8.1, 8.1, 38.6, 39.3, TRIM, [x, y]);
  s.slab(7.6, 7.6, 39.3, TOWER, STONE, [x, y]);
  for (const turn of [0, 90, 180, 270]) s.within([x, y, 0], turn, 1, () => {
    for (const k of [-3, 0, 3]) s.within([0, -7.2, 0], 0, 1, () => pane(s, k, 33, 1.7, 3.6, "arch"));
    // A statue on each corner of the storey below
    s.slab(0.8, 0.8, EDGE, 30, TRIM, [9, -9]);
    s.loft([[30, 0.6, 0.5, 9, -9], [31.6, 0.45, 0.4, 9, -9], [32.8, 0.55, 0.4, 9, -9], [33.2, 0.2, 0.2, 9, -9], [33.7, 0.26, 0.26, 9, -9], [33.95, 0.05, 0.05, 9, -9]], SHADE, { sides: 7 });
  });
  for (const turn of turns) s.within([x, y, 0], turn, 1, () => s.within([0, -11.7, 0], 0, 1, () => {
    pane(s, 0, 7, 3.2, 5.6, "gable");
    pane(s, 0, 16, 5.6, 4.6, "arch");
    s.slab(1.3, 0.06, 2.6, 4.6, PANE);
    for (const k of [-4.6, 4.6]) column(s, [k, -0.5], 0.9);
  }));
  s.turned([[0.12, TOWER], [0.07, 52.5], [0, 52.6]], 6, POLE, [x, y]);
}

/** Lets a set of blocks leave out the two courtyards. */
function roofs(s: Sculptor): void {
  for (const x of [-1, 1]) {
    for (const [y0, y1] of [[-40, -17], [12, 40]]) s.block([x * 20, y0, EDGE], [x * 46, y1, 30], ROOF);
    for (const [x0, x1] of [[19, 25.5], [41.5, 60]]) s.block([x * x0, -28, EDGE], [x * x1, 23, 29.8], ROOF);
  }
  s.block([-20, -26, EDGE], [20, 27, 29.8], ROOF);
}

function portico(s: Sculptor): void {
  mass(s, [-19.5, -47.9], [19.5, -26], 32);
  s.slab(17.5, 10, 32, 35, STONE, [0, -36]);
  // Six columns, glass between the inner ones and reliefs beside them
  s.block([-16, -54.6, 0], [16, -47, BASE], STONE);
  for (const x of [-14, -8.4, -2.9, 2.9, 8.4, 14]) column(s, [x, -53.1], 1.02, 14);
  for (const x of [-5.6, 0, 5.6]) s.slab(2, 0.08, BASE, 23.4, PANE, [x, -48]);
  for (const x of [-7.8, -2.8, 2.8, 7.8]) s.slab(0.5, 0.5, BASE, 24, TRIM, [x, -48]);
  for (const x of [-11.4, 11.4]) s.slab(1.7, 0.2, 7.5, 22.8, SHADE, [x, -48]);
  s.block([-15.6, -54.4, 24], [15.6, -47, 26.4], STONE);
  // "DEM DEUTSCHEN VOLKE": a dark band, not readable at this size
  s.slab(7.6, 0.05, 24.7, 25.6, PANE, [0, -54.42]);
  s.block([-16.8, -55.4, 26.4], [16.8, -47, 27.2], TRIM);
  s.roof([-16.6, -55.2], [16.6, -46], 27.2, 35.3, "y", TRIM, SHADE);
  for (const x of [-1, 1]) s.limb([[x * 16.8, -55.4, 27.4], [0, -55.4, 35.4]], [0.35, 0.35], TRIM, 4);
  // The two pinnacles beside the gable
  for (const x of [-17, 17]) {
    s.slab(2.3, 2.3, 28, 36, STONE, [x, -37]);
    s.slab(2.7, 2.7, 36, 36.7, TRIM, [x, -37]);
    s.turned([[2, 36.7], [1.5, 38.2], [1.35, 40.5], [1.8, 40.8], [0.9, 41.6], [0.5, 42.6], [0, 43.2]], 8, SHADE, [x, -37]);
  }
  // Steps down to the terrace, 1.9 m above the lawn, and on to the ground
  for (let i = 0; i < 12; i++) s.block([-13.5, -55 - i * 0.62, 0], [13.5, -54, BASE - 0.36 - i * 0.36], i % 2 ? STONE : TRIM);
  s.block([-13.5, -71.5, 0], [13.5, -61, 1.9], STONE);
  for (let i = 0; i < 5; i++) s.block([-13.5, -71.5 - i * 0.7, 0], [13.5, -71, 1.55 - i * 0.36], i % 2 ? STONE : TRIM);
  for (const x of [-15, 15]) s.block([x - 1.5, -60.5, 0], [x + 1.5, -54, 4.2], STONE);
}

function dome(s: Sculptor): void {
  const [x, y] = DOME_AT;
  s.turned([[21.5, 29], [21.5, 30.2], [19.6, 30.2]], 48, TRIM, [x, y]);
  s.turned(OUTLINE, 48, DOME, [x, y]);
  const rings = OUTLINE.slice(0, -1);
  for (const [r, z] of rings) s.turned([[r + 0.05, z - 0.14], [r + 0.22, z], [r + 0.05, z + 0.14]], 48, STEEL, [x, y]);
  for (let k = 0; k < 24; k++) {
    const turn = (k / 24) * 2 * Math.PI;
    const at = ([r, z]: [number, number], aside: number): Point =>
      [x + (r + 0.2) * Math.cos(turn) - aside * Math.sin(turn), y + (r + 0.2) * Math.sin(turn) + aside * Math.cos(turn), z];
    s.triangles(rings.slice(1).flatMap((high, i) => {
      const low = rings[i];
      return [at(low, -0.15), at(low, 0.15), at(high, 0.15), at(low, -0.15), at(high, 0.15), at(high, -0.15)];
    }), STEEL);
  }
}

export function reichstag(s: Sculptor): void {
  // Four wings around the two courtyards, and the block with the plenary hall between them
  mass(s, [-60, -45.6], [60, -17]);
  mass(s, [-60, 12], [60, 40.6]);
  for (const x of [-1, 1]) mass(s, [x * 41.5, -28], [x * 66, 23]);
  mass(s, [-25.5, -20], [25.5, 15]);
  roofs(s);
  // The back has a bay of its own
  mass(s, [-19.5, 28], [19.5, 41.2], 35);
  mass(s, [-14, 40], [14, 49.4], 31);

  const axes = [21.8, 27.3, 32.8, 38.3, 43.8];
  const between = [24.5, 30, 35.5, 41];
  s.within([0, -45.6, 0], 0, 1, () => s.both(() => storeys(s, axes, between)));
  s.within([0, 40.6, 0], 180, 1, () => s.both(() => storeys(s, axes, between)));
  s.within([0, 49.4, 0], 180, 1, () => storeys(s, row(5, 5.2), row(6, 5.2)));
  for (const side of [-1, 1]) s.within([side * 66, -2.5, 0], side * 90, 1, () => storeys(s, row(9, 5.2), row(10, 5.2)));

  s.both(() => {
    tower(s, [57, -37.7], [0, 90]);
    tower(s, [57, 32.7], [180, 90]);
  });
  portico(s);
  dome(s);
}

export const REICHSTAG_OBSTACLES = [
  { x: 0, y: -2.5, rx: 68.7, ry: 46.9 },
  { x: 0, y: -51, rx: 16, ry: 9.5 },
];
