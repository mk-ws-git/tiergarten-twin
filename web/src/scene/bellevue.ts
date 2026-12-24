/**
 * Schloss Bellevue. Outline, eaves and ridges are the city's 3D model; axes, pilasters, gable, statues and
 * the three storeys of the wings follow the published description. Window sizes, frames and the forecourt
 * were read from photographs and the aerial photo.
 * The frame: x along the front, the courtyard on the -y side, the garden on the +y side.
 */
import { person } from "./figures.ts";
import type { Paint, Point, Sculptor } from "./sculpt.ts";

const WALL: Paint = { colour: "#fbf4e2" };
const TRIM: Paint = { colour: "#e6e4dd" };
const SHADE: Paint = { colour: "#cfccc2" };
const GLASS: Paint = { colour: "#28323a", shine: 0.55 };
const SASH: Paint = { colour: "#e9e7df" };
const ROOF: Paint = { colour: "#6f5a53" };
const STONE: Paint = { colour: "#b9ad97" };
const LEAF: Paint = { colour: "#2f4a2a" };
const LAWN: Paint = { colour: "#56783f" };
const DOOR: Paint = { colour: "#50301f" };
const GOLD: Paint = { colour: "#d9a531", shine: 0.9 };
const IRON: Paint = { colour: "#23282a", shine: 0.2 };
const POLE: Paint = { colour: "#e2e4e4", shine: 0.4 };

type Crown = "none" | "gable" | "bow" | "shelf";

/** A window on a wall that faces -y at y = 0, in the wall's own frame. */
function pane(s: Sculptor, x: number, sill: number, w: number, h: number, crown: Crown): void {
  s.slab(w / 2, 0.02, sill, sill + h, GLASS, [x, 0]);
  // Frame, sash bars, sill
  for (const side of [-1, 1]) s.slab(0.12, 0.09, sill, sill + h, TRIM, [x + side * (w / 2 + 0.12), 0]);
  s.slab(w / 2 + 0.24, 0.09, sill + h, sill + h + 0.2, TRIM, [x, 0]);
  s.slab(w / 2 + 0.34, 0.2, sill - 0.2, sill, TRIM, [x, 0]);
  s.slab(0.045, 0.05, sill, sill + h, SASH, [x, 0]);
  s.slab(w / 2, 0.05, sill + h * 0.66, sill + h * 0.66 + 0.09, SASH, [x, 0]);
  const top = sill + h + 0.42;
  const half = w / 2 + 0.42;
  if (crown === "none") return;
  s.slab(w / 2 + 0.2, 0.12, sill + h + 0.2, top, SHADE, [x, 0]);
  s.slab(half, 0.28, top, top + 0.14, TRIM, [x, 0]);
  if (crown === "gable") {
    s.triangles([[x - half, -0.1, top + 0.14], [x + half, -0.1, top + 0.14], [x, -0.1, top + 0.62]], SHADE);
    s.limb([[x - half, -0.18, top + 0.14], [x, -0.18, top + 0.66], [x + half, -0.18, top + 0.14]], [0.09, 0.09, 0.09], TRIM, 4);
  }
  if (crown === "bow") {
    const bow = Array.from({ length: 7 }, (_, k): Point => [x - half * Math.cos((k * Math.PI) / 6), -0.18, top + 0.14 + 0.46 * Math.sin((k * Math.PI) / 6)]);
    s.limb(bow, bow.map(() => 0.09), TRIM, 4);
  }
}

/** The oval windows under the cornice. */
function oval(s: Sculptor, x: number, z: number): void {
  s.ball([x, 0, z], [0.72, 0.1, 0.58], TRIM, 9);
  s.ball([x, -0.04, z], [0.52, 0.1, 0.4], GLASS, 9);
}

/** The arched carriageway through a side bay. */
function gateway(s: Sculptor, x: number): void {
  s.slab(1.35, 0.03, 0, 3.2, GLASS, [x, 0]);
  s.ball([x, 0, 3.2], [1.35, 0.03, 1.35], GLASS, 14);
  const arch = Array.from({ length: 11 }, (_, k): Point => [x - 1.45 * Math.cos((k * Math.PI) / 10), -0.05, 3.2 + 1.45 * Math.sin((k * Math.PI) / 10)]);
  s.limb([[x - 1.45, -0.05, 0], ...arch, [x + 1.45, -0.05, 0]], Array(13).fill(0.15), TRIM, 5);
}

/** A roof whose four sides all slope. The ridge runs along x or y between two places. */
function hipped(s: Sculptor, [x0, y0]: [number, number], [x1, y1]: [number, number], eaves: number, ridge: number, along: "x" | "y", from: number, to: number): void {
  const c: Point[] = [[x0, y0, eaves], [x1, y0, eaves], [x1, y1, eaves], [x0, y1, eaves]];
  if (along === "x") {
    const [a, b]: Point[] = [[from, (y0 + y1) / 2, ridge], [to, (y0 + y1) / 2, ridge]];
    s.triangles([c[0], c[1], b, c[0], b, a, c[2], c[3], a, c[2], a, b, c[1], c[2], b, c[3], c[0], a], ROOF);
  } else {
    const [a, b]: Point[] = [[(x0 + x1) / 2, from, ridge], [(x0 + x1) / 2, to, ridge]];
    s.triangles([c[1], c[2], b, c[1], b, a, c[3], c[0], a, c[3], a, b, c[0], c[1], a, c[2], c[3], b], ROOF);
  }
}

/** "Bellevue" over the entrance: strokes on a grid of 2 by 4. */
const LETTERS: Record<string, [number, number][][]> = {
  B: [[[0, 0], [0, 4], [1.6, 4], [1.6, 2.2], [0, 2.2], [2, 2], [2, 0], [0, 0]]],
  e: [[[0, 1.4], [1.8, 1.4], [1.6, 2.4], [0.3, 2.4], [0, 1.4], [0.3, 0], [1.8, 0.1]]],
  l: [[[0.4, 4], [0.4, 0.3], [0.9, 0]]],
  v: [[[0, 2.5], [0.9, 0], [1.8, 2.5]]],
  u: [[[0, 2.5], [0, 0.3], [0.5, 0], [1.6, 0.3]], [[1.6, 2.5], [1.6, 0]]],
};
function lettering(s: Sculptor, y: number, z: number): void {
  let x = -1.95;
  for (const letter of "Bellevue") {
    for (const stroke of LETTERS[letter]) s.limb(stroke.map(([i, j]): Point => [x + i * 0.2, y, z + j * 0.16]), stroke.map(() => 0.035), GOLD, 4);
    x += letter === "l" ? 0.33 : 0.53;
  }
}

/** Middles of the 19 window axes: three in the middle, five on each side of it, three in each side bay. */
const INNER = [0, 1, 2, 3, 4].map((i) => 8.75 + i * 3.32);
const OUTER = [26.3, 30.5, 34.7];

function front(s: Sculptor, garden: boolean): void {
  // Middle bay: door and tall windows between four pilasters
  s.within([0, -0.62, 0], 0, 1, () => {
    for (const x of [-4.15, 0, 4.15]) {
      if (x === 0 && !garden) {
        s.slab(1.05, 0.04, 0.8, 4.5, DOOR, [0, 0]);
        s.slab(0.03, 0.07, 0.8, 4.5, SHADE, [0, 0]);
        s.slab(1.3, 0.1, 4.5, 4.75, TRIM);
        s.slab(1.6, 0.3, 4.95, 5.1, TRIM);
      } else pane(s, x, 1.7, 1.5, 3.1, "bow");
      pane(s, x, 8, 1.5, 3.5, "shelf");
      s.slab(1, 0.08, 6.6, 7.5, SHADE, [x, 0]);
    }
    for (const x of [-6.25, -2.1, 2.1, 6.25]) {
      s.slab(0.62, 0.3, 0.75, 1.5, TRIM, [x, 0]);
      s.slab(0.48, 0.22, 1.5, 12.5, TRIM, [x, 0]);
      for (const k of [-0.27, 0, 0.27]) s.slab(0.06, 0.25, 1.9, 12.2, SHADE, [x + k, 0]);   // grooves
      s.loft([[12.5, 0.5, 0.26, x, 0], [12.9, 0.62, 0.36, x, 0], [13.25, 0.56, 0.32, x, 0], [13.6, 0.76, 0.46, x, 0]], TRIM, { sides: 8 });
      s.slab(0.76, 0.42, 13.6, 13.75, TRIM, [x, 0]);
    }
  });
  s.both(() => {
    for (const [i, x] of INNER.entries()) {
      pane(s, x, 1.7, 1.45, 2.9, i % 2 ? "bow" : "gable");
      pane(s, x, 7.7, 1.45, 3.1, "shelf");
      oval(s, x, 13.3);
    }
    s.within([0, -0.42, 0], 0, 1, () => {
      for (const [i, x] of OUTER.entries()) {
        if (i === 1) gateway(s, x);
        else pane(s, x, 1.7, 1.45, 2.9, "gable");
        pane(s, x, 7.7, 1.45, 3.1, "shelf");
        oval(s, x, 13.3);
      }
    });
  });
}

/** Where the clipped yews of the forecourt stand, on the right side. */
const CONES = [0, 1, 2, 3, 4, 5, 6].map((i): [number, number] => [24.9, -25.6 - i * 5.25]);

function flag(s: Sculptor, [x, y]: [number, number], foot: number, top: number, stripes: Paint[]): void {
  s.turned([[0.09, foot], [0.05, top], [0, top + 0.08]], 8, POLE, [x, y]);
  const high = 1.5 / stripes.length;
  stripes.forEach((paint, i) => {
    for (let k = 0; k < 6; k++) {   // six pieces make the cloth wave
      const at = (n: number): [number, number] => [x + 0.08 + n * 0.4, y + 0.14 * Math.sin(n * 1.3)];
      const [[ax, ay], [bx, by]] = [at(k), at(k + 1)];
      const [z1, z0] = [top - 0.1 - i * high, top - 0.1 - (i + 1) * high];
      s.triangles([[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z0], [bx, by, z1], [ax, ay, z1]], paint);
    }
  });
}

export function bellevue(s: Sculptor): void {
  // Main wing
  s.slab(36.75, 7.9, 0, 15, WALL);
  s.slab(36.85, 8, 0, 0.9, TRIM);
  for (const y of [-1, 1]) {
    s.slab(6.95, 0.31, 0, 15, WALL, [0, y * 8.2]);
    s.both(() => s.slab(6.4, 0.21, 0, 15, WALL, [30.5, y * 8.1]));
  }
  // Cornice, following the bays
  for (const [out, z0, z1, paint] of [[0.12, 13.95, 14.2, TRIM], [0.3, 14.75, 15, SHADE], [0.6, 15, 15.35, TRIM]] as const) {
    s.slab(36.75 + out, 7.9 + out, z0, z1, paint);
    s.slab(6.95 + out, 8.5 + out, z0, z1, paint);
    s.both(() => s.slab(6.4 + out, 8.3 + out, z0, z1, paint, [30.5, 0]));
  }
  hipped(s, [-37.3, -8.6], [37.3, 8.6], 15.35, 21.9, "x", -28.9, 28.9);
  s.within([0, -7.9, 0], 0, 1, () => front(s, false));
  s.within([0, 7.9, 0], 180, 1, () => front(s, true));

  // Gable with clock, reliefs and three statues: farming, hunting and fishing
  s.slab(7.05, 0.35, 13.75, 14.75, TRIM, [0, -8.5]);
  lettering(s, -8.92, 14.08);
  s.roof([-7.5, -9.1], [7.5, -3], 15.35, 18.9, "y", ROOF, WALL);
  s.limb([[-7.5, -9.15, 15.45], [0, -9.15, 19], [7.5, -9.15, 15.45]], [0.24, 0.24, 0.24], TRIM, 4);
  s.ball([0, -9.12, 16.95], [0.72, 0.12, 0.72], TRIM, 16);
  s.ball([0, -9.2, 16.95], [0.54, 0.1, 0.54], IRON, 16);
  s.both(() => {
    s.slab(0.04, 0.02, 16.95, 17.35, GOLD, [0, -9.32]);
    for (const [x, z, r] of [[1.2, 16.6, 0.5], [2.1, 16.35, 0.42], [3, 16.1, 0.34], [3.9, 15.95, 0.24], [1.6, 17.1, 0.24]] as const) s.ball([x, -9.12, z], [r, 0.16, r * 0.8], SHADE, 8);
  });
  for (const [x, z] of [[-6.9, 15.5], [0, 18.9], [6.9, 15.5]]) {
    s.slab(0.5, 0.42, z, z + 0.5, TRIM, [x, -8.6]);
    person(s, [x, -8.6, z + 0.5], 0, 2.3, STONE, { cloak: true, right: [[-0.2, -0.06, 0.66], [-0.24, -0.14, 0.82]] });
    s.limb([[x - 0.58, -8.92, z + 1.1], [x - 0.58, -8.92, z + 3.1]], [0.04, 0.03], STONE, 5);
  }
  // Two chimneys, the walk between them and the president's flag
  s.both(() => {
    s.slab(0.75, 0.5, 20.6, 22.9, SHADE, [5.5, 0.6]);
    s.slab(0.85, 0.6, 22.9, 23.1, TRIM, [5.5, 0.6]);
  });
  s.slab(5, 0.4, 21.75, 21.95, IRON, [0, 0.5]);
  flag(s, [0, 0.2], 21.5, 30, [{ colour: "#b3202c" }, ...Array(8).fill({ colour: "#e3b23a" }), { colour: "#b3202c" }]);
  s.ball([1.25, 0.2, 29.15], [0.36, 0.16, 0.44], IRON, 7);   // its eagle

  // Side wings with their lower heads
  s.both(() => {
    s.block([36.8, -48, 0], [48.4, 7.4, 11.7], WALL);
    s.block([36.7, -48.1, 0], [48.5, 7.5, 0.6], TRIM);
    s.block([36.45, -48.35, 11.7], [48.75, 7.75, 12.05], TRIM);
    hipped(s, [36.35, -48.45], [48.85, 7.85], 12.05, 15.05, "y", -42.2, 0);
    s.block([36.5, -56.2, 0], [48.1, -48, 8.4], WALL);
    s.block([36.2, -56.5, 8.4], [48.4, -48, 8.7], TRIM);
    hipped(s, [36.1, -56.6], [48.5, -44], 8.7, 11.2, "y", -50.8, -46);
    for (const [x, turn] of [[36.8, -90], [48.4, 90]]) {
      s.within([x, -28.6, 0], turn, 1, () => {
        s.slab(19.2, 0.07, 4.2, 4.4, TRIM);
        for (let i = 0; i < 12; i++) for (const [sill, h] of [[1.3, 1.8], [5.2, 1.8], [8.7, 1.5]]) pane(s, -17.05 + i * 3.1, sill, 1.15, h, "none");
      });
      s.within([x > 40 ? 48.1 : 36.5, -52.1, 0], turn, 1, () => {
        for (const i of [-2.6, 0, 2.6]) for (const sill of [1.3, 5.2]) pane(s, i, sill, 1.15, 1.8, "none");
      });
    }
    s.within([42.3, -56.2, 0], 0, 1, () => { for (const i of [-3.6, -1.2, 1.2, 3.6]) for (const sill of [1.3, 5.2]) pane(s, i, sill, 1.15, 1.8, "none"); });
    s.within([42.6, 7.4, 0], 180, 1, () => { for (const i of [-3.6, -1.2, 1.2, 3.6]) for (const [sill, h] of [[1.3, 1.8], [5.2, 1.8], [8.7, 1.5]]) pane(s, i, sill, 1.15, h, "none"); });
  });

  s.block([-23.5, -59, 0], [23.5, -26, 0.16], LAWN);
  // Steps to the door, hedges and lamps before the front
  for (let i = 0; i < 5; i++) s.block([-5.4 - i * 0.35, -11.4 - i * 0.4, 0], [5.4 + i * 0.35, -8.4, 0.75 - i * 0.15], STONE);
  s.both(() => {
    s.block([10.5, -10.6, 0], [22.8, -9.2, 1], LEAF);
    s.turned([[0.16, 0], [0.09, 0.5], [0.06, 3.2], [0.1, 3.3]], 8, IRON, [8.6, -12.4]);
    for (const [dx, dy] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) s.ball([8.6 + dx, -12.4 + dy, dx || dy ? 3.45 : 3.8], [0.16, 0.16, 0.2], SASH, 7);
    for (const at of CONES) s.turned([[1.2, 0], [1.25, 0.35], [0.7, 2], [0, 3.6]], 12, LEAF, at);
  });
  const poles: [number, Paint[]][] = [
    [23.1, [{ colour: "#1c1c1c" }, { colour: "#b3202c" }, { colour: "#e3b23a" }]],
    [16.4, [{ colour: "#23479b" }]],
    [9.6, [{ colour: "#1c1c1c" }, { colour: "#b3202c" }, { colour: "#e3b23a" }]],
  ];
  for (const [x, stripes] of poles) {
    s.slab(0.5, 0.5, 0, 0.35, STONE, [x, -67]);
    flag(s, [x, -67], 0.3, 12, stripes);
  }
}

/** What stops a walker. */
export const BELLEVUE_OBSTACLES = [
  { x: 0, y: 0, rx: 37, ry: 8.6 },
  ...[-1, 1].flatMap((side) => [
    { x: side * 42.6, y: -20.3, rx: 5.9, ry: 27.8 },
    { x: side * 42.3, y: -52, rx: 5.9, ry: 4.4 },
    { x: side * 16.65, y: -9.9, rx: 6.2, ry: 0.8 },
    ...CONES.map(([x, y]) => ({ x: side * x, y, radius: 1.1 })),
  ]),
];
