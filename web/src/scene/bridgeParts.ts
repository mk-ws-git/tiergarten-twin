/** What bridges are made of: colours, bars and faces, arches and girders, railings, lamps. */
import type { Spot } from "../walk/walk.ts";
import type { Monument } from "./monuments.ts";
import { type Paint, type Point, Sculptor } from "./sculpt.ts";

export const ASPHALT: Paint = { colour: "#77756f" };
export const GRAVEL: Paint = { colour: "#b3a27f" };
export const SETT: Paint = { colour: "#928d84" };
export const CONCRETE: Paint = { colour: "#b3aea2" };
export const PLANKS: Paint = { colour: "#a5977f" };
export const TIMBER: Paint = { colour: "#8a7f6c" };
export const EARTH: Paint = { colour: "#625f3c" };
export const YELLOW_BRICK: Paint = { colour: "#b39a66" };
export const RED_BRICK: Paint = { colour: "#8a5344" };
export const CLINKER: Paint = { colour: "#805046" };
export const RED_SANDSTONE: Paint = { colour: "#96604f" };
export const RED_SANDSTONE_LIGHT: Paint = { colour: "#a87560" };
export const SANDSTONE: Paint = { colour: "#bba985" };
export const GREY_STONE: Paint = { colour: "#9b968b" };
export const PALE_STONE: Paint = { colour: "#d8c9a4" };
export const RENDER: Paint = { colour: "#cfb684" };
export const PALE_YELLOW: Paint = { colour: "#dcc78f" };
export const GOLDEN: Paint = { colour: "#cf922d", shine: 0.7 };
export const GOLD: Paint = { colour: "#e9ab2c", shine: 1 };
export const IRON: Paint = { colour: "#2f3435", shine: 0.2 };
export const BLUE_IRON: Paint = { colour: "#3f434a", shine: 0.2 };
export const GREY_STEEL: Paint = { colour: "#5c625e", shine: 0.2 };
export const GREEN_STEEL: Paint = { colour: "#54756c", shine: 0.2 };
export const RUST_RED: Paint = { colour: "#7c3a2c", shine: 0.1 };
export const WINE_RED: Paint = { colour: "#7d3436", shine: 0.1 };
export const LAMP_GLASS: Paint = { colour: "#f3ead0", shine: 0.6 };

type Railing = "bars" | "coarse" | "rings" | "lattice" | "timber" | "net" | "parapet" | "panels" | "balusters" | "none";

export interface Look {
  /** An arch of masonry, a flat girder, or nothing below the deck because the design draws it. */
  body: "arch" | "beam" | "none";
  face: Paint;
  trim: Paint;
  deck: Paint;
  /** What the ramps are paved with. */
  way: Paint;
  bank: Paint;
  railing: Railing;
  iron: Paint;
  /** Widths of the openings, with piers between them. Without it one opening fills the length. */
  openings?: number[];
  pier?: number;
  /** Thickness of deck and girder in metres. */
  thick: number;
  /** Everything that only this bridge has. */
  extra?: (w: Works) => void;
  /** Railings stop a walker only this far from the middle, where a path runs below the ends. */
  fenced?: number;
  /** Stairs instead of ramps. */
  stairs?: boolean;
}

export interface Size {
  /** Metres between the abutments, and between the outer sides. */
  length: number;
  width: number;
  /** Deck above the ground in the middle and at the abutments. */
  middle: number;
  end: number;
  ramp: number;
}

export interface Bridge extends Monument { size: Size; look: Look; facts: { length_m: number; width_m: number } }

export const SIDE = 1.4;   // metres that the bank of a ramp runs out for each metre of height

/** Height of the deck or ramp above the ground, `x` metres from the middle along the bridge. */
export function deckAt({ length, middle, end, ramp }: Size, x: number): number {
  const beyond = Math.abs(x) - length / 2;
  if (beyond <= 0) return end + (middle - end) * (1 - ((2 * x) / length) ** 2);
  return beyond < ramp ? (end / 2) * (1 + Math.cos((Math.PI * beyond) / ramp)) : 0;
}

/** Collects the many flat faces and bars of one bridge by colour, so that each colour is one shape. */
export class Works {
  private faces = new Map<Paint, Point[]>();
  readonly s: Sculptor;
  readonly size: Size;
  readonly look: Look;

  constructor(s: Sculptor, size: Size, look: Look) {
    this.s = s;
    this.size = size;
    this.look = look;
  }

  readonly top = (x: number) => deckAt(this.size, x);

  quad(a: Point, b: Point, c: Point, d: Point, paint: Paint): void {
    this.triangle(a, b, c, paint);
    this.triangle(a, c, d, paint);
  }

  /** A surface that faces the sky, whichever way round its corners run. Snow lies only on those. */
  floor(a: Point, b: Point, c: Point, d: Point, paint: Paint): void {
    const up = (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0]) > 0;
    if (up) this.quad(a, b, c, d, paint);
    else this.quad(a, d, c, b, paint);
  }

  triangle(a: Point, b: Point, c: Point, paint: Paint): void {
    if (!this.faces.has(paint)) this.faces.set(paint, []);
    this.faces.get(paint)!.push(a, b, c);
  }

  /** A straight bar without ends. Thin ones need only three sides. */
  bar(a: Point, b: Point, r: number, paint: Paint, sides = 3): void {
    const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const length = Math.hypot(...way) || 1;
    const [x, y, z] = way.map((v) => v / length);
    // Two directions across the bar; the first stays level
    const level = Math.hypot(x, y);
    const u = level > 0.05 ? [-y / level, x / level, 0] : [1, 0, 0];
    const v = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
    const reach = sides === 4 ? r * Math.SQRT2 : r;
    const at = (p: Point, k: number): Point => {
      const angle = ((k + (sides === 4 ? 0.5 : 0)) / sides) * 2 * Math.PI;
      const [c, d] = [reach * Math.cos(angle), reach * Math.sin(angle)];
      return [p[0] + c * u[0] + d * v[0], p[1] + c * u[1] + d * v[1], p[2] + c * u[2] + d * v[2]];
    };
    for (let k = 0; k < sides; k++) this.quad(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), paint);
  }

  /** A bar that follows a curve. */
  line(from: number, to: number, y: number, height: (x: number) => number, r: number, paint: Paint, step = 1, sides = 4): void {
    const pieces = Math.max(1, Math.round(Math.abs(to - from) / step));
    const at = (i: number): Point => { const x = from + ((to - from) * i) / pieces; return [x, y, height(x)]; };
    for (let i = 0; i < pieces; i++) this.bar(at(i), at(i + 1), r, paint, sides);
  }

  /** Calls `work` at even distances, both ends included. */
  spread(from: number, to: number, step: number, work: (x: number, next: number) => void): void {
    const pieces = Math.max(1, Math.round((to - from) / step));
    for (let i = 0; i <= pieces; i++) work(from + ((to - from) * i) / pieces, from + ((to - from) * (i + 1)) / pieces);
  }

  /** The same on both sides of the deck. */
  sides(work: (y: number, out: number) => void): void {
    for (const out of [-1, 1]) work(out * (this.size.width / 2), out);
  }

  finish(): void {
    for (const [paint, corners] of this.faces) this.s.triangles(corners, paint);
  }
}

/** Start and end of each opening along the bridge. */
export function openings({ length }: Size, { openings: widths = [length], pier = 0 }: Pick<Look, "openings" | "pier">): Spot[] {
  const whole = widths.reduce((a, b) => a + b, 0) + pier * (widths.length - 1);
  let x = -whole / 2;
  return widths.map((width) => { const span: Spot = [x, x + width]; x += width + pier; return span; });
}

/** Deck, body, ramps and banks. */
export function body(w: Works): void {
  const { size, look, top } = w;
  const { length, width, ramp, end } = size;
  const [half, side] = [length / 2, width / 2];
  const spans = openings(size, look);
  const below = (x: number): number => {
    const span = spans.find(([a, b]) => x >= a && x <= b);
    if (!span) return 0;
    const under = top(x) - look.thick;
    if (look.body !== "arch") return under;
    const middle = (span[0] + span[1]) / 2;
    const u = (x - middle) / ((span[1] - span[0]) / 2);
    return Math.max(0, Math.min(under, (top(middle) - look.thick) * Math.max(0, 1 - u * u) ** 0.8));
  };
  const cuts = new Set([-half, half]);
  for (const [a, b] of spans) for (let i = 0, n = Math.max(8, Math.round((b - a) * 1.2)); i <= n; i++) cuts.add(a + ((b - a) * i) / n);
  const xs = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const [a, b] = [xs[i - 1], xs[i]];
    const middle = (a + b) / 2;
    const open = spans.some(([from, to]) => middle > from && middle < to);
    w.quad([a, -side, top(a)], [b, -side, top(b)], [b, side, top(b)], [a, side, top(a)], look.deck);
    if (look.body === "none") continue;
    const [low, high] = open ? [below(a), below(b)] : [0, 0];
    if (open) w.quad([a, -side, low], [a, side, low], [b, side, high], [b, -side, high], look.face);
    w.sides((y, out) => {
      w.quad([a, y, low], [b, y, high], [b, y, top(b)], [a, y, top(a)], look.face);
      // The edge of the deck stands out a little
      const lip = y + out * 0.1;
      const deep = Math.min(0.2, look.thick * 0.6);
      w.quad([a, lip, top(a) - deep], [b, lip, top(b) - deep], [b, lip, top(b) + 0.06], [a, lip, top(a) + 0.06], look.trim);
      w.floor([a, lip, top(a) + 0.06], [b, lip, top(b) + 0.06], [b, y - out * 0.18, top(b) + 0.06], [a, y - out * 0.18, top(a) + 0.06], look.trim);
      w.quad([a, y, top(a) - deep], [b, y, top(b) - deep], [b, lip, top(b) - deep], [a, lip, top(a) - deep], look.trim);
      if (open && look.body === "arch") {   // the ring of wedge stones
        const ring = Math.min(0.42, look.thick * 0.9);
        const face = y + out * 0.04;
        w.quad([a, face, low], [b, face, high], [b, face, Math.min(high + ring, top(b) - 0.1)], [a, face, Math.min(low + ring, top(a) - 0.1)], look.trim);
      }
    });
  }
  if (look.body === "beam") {
    for (const [a, b] of spans) for (const x of [a, b]) w.quad([x, -side, 0], [x, side, 0], [x, side, below(x)], [x, -side, below(x)], look.face);
  }
  for (const way of [-1, 1]) {
    // Wing walls hold the bank of the ramp
    if (end > 0.3) w.sides((y, out) => w.triangle([way * half, y, 0], [way * half, y, end], [way * half, y + out * SIDE * end, 0], look.face));
    if (look.body === "none") w.quad([way * half, -side, 0], [way * half, side, 0], [way * half, side, end], [way * half, -side, end], look.face);
    const pieces = look.stairs ? Math.round(end / 0.165) : Math.max(6, Math.round(ramp));
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [half + (ramp * i) / pieces, half + (ramp * (i + 1)) / pieces];
      if (look.stairs) {
        const z = end * (1 - (i + 1) / pieces);
        const before = end * (1 - i / pieces);
        w.floor([way * a, -side, z], [way * b, -side, z], [way * b, side, z], [way * a, side, z], look.way);
        w.quad([way * a, -side, z], [way * a, side, z], [way * a, side, before], [way * a, -side, before], look.trim);
        w.sides((y) => w.quad([way * a, y, 0], [way * b, y, 0], [way * b, y, z], [way * a, y, z], look.face));
        continue;
      }
      w.floor([way * a, -side, top(a)], [way * b, -side, top(b)], [way * b, side, top(b)], [way * a, side, top(a)], look.way);
      w.sides((y, out) => w.floor([way * a, y, top(a)], [way * b, y, top(b)], [way * b, y + out * SIDE * top(b), 0], [way * a, y + out * SIDE * top(a), 0], look.bank));
    }
  }
}

/** Railings along both sides, on the line of the deck. */
export function railing(w: Works): void {
  const { look: { railing: kind, iron, trim }, size, top } = w;
  if (kind === "none") return;
  const end = size.length / 2;
  const above = (h: number) => (x: number) => top(x) + h;
  w.sides((edge, out) => {
    const y = edge - out * 0.09;
    const post = (x: number, r: number, h: number, paint = iron) => w.bar([x, y, top(x)], [x, y, top(x) + h], r, paint, 4);
    if (kind === "bars" || kind === "coarse" || kind === "rings" || kind === "lattice") {
      const wide = kind === "coarse";
      w.line(-end, end, y, above(1.02), 0.03, iron);
      w.line(-end, end, y, above(0.12), 0.018, iron);
      w.spread(-end, end, wide ? 2.4 : 1.7, (x) => post(x, 0.028, 1.02));
      const band = kind === "rings" ? 0.86 : kind === "lattice" ? 0.78 : 1.02;
      w.spread(-end, end, wide ? 0.3 : 0.15, (x) => w.bar([x, y, top(x) + 0.12], [x, y, top(x) + band], 0.011, iron));
      if (band < 1) w.line(-end, end, y, above(band), 0.018, iron);
      if (kind === "rings") w.spread(-end, end, 0.3, (x) => { w.bar([x - 0.07, y, top(x) + 0.94], [x + 0.07, y, top(x) + 0.94], 0.03, iron, 4); });
      if (kind === "lattice") w.spread(-end, end - 0.2, 0.2, (x) => {
        w.bar([x, y, top(x) + 0.78], [x + 0.2, y, top(x + 0.2) + 1.02], 0.013, iron);
        w.bar([x + 0.2, y, top(x + 0.2) + 0.78], [x, y, top(x) + 1.02], 0.013, iron);
      });
    } else if (kind === "timber") {
      w.spread(-end, end, 1.7, (x) => post(x, 0.06, 1.1, TIMBER));
      for (const h of [0.35, 0.72]) w.line(-end, end, y, above(h), 0.04, TIMBER, 1.7);
      w.line(-end, end, y, above(1.12), 0.065, TIMBER, 1.7);
    } else if (kind === "net") {
      w.spread(-end, end, 2, (x) => { post(x, 0.045, 1.12); w.s.slab(0.07, 0.07, top(x) + 1.12, top(x) + 1.18, iron, [x, y]); });
      w.line(-end, end, y, above(1.03), 0.055, RUST_RED);
      for (const h of [0.1, 0.32, 0.54, 0.76]) w.line(-end, end, y, above(h), 0.01, iron, 2, 3);
      w.spread(-end, end, 0.25, (x) => w.bar([x, y, top(x) + 0.1], [x, y, top(x) + 0.95], 0.01, iron));
    } else if (kind === "parapet") {
      const n = Math.round(size.length);
      for (let i = 0; i < n; i++) {
        const [a, b] = [-end + (size.length * i) / n, -end + (size.length * (i + 1)) / n];
        for (const at of [edge, edge - out * 0.35]) w.quad([a, at, top(a)], [b, at, top(b)], [b, at, top(b) + 0.95], [a, at, top(a) + 0.95], trim);
        w.quad([a, edge, top(a) + 0.95], [b, edge, top(b) + 0.95], [b, edge - out * 0.35, top(b) + 0.95], [a, edge - out * 0.35, top(a) + 0.95], trim);
      }
    } else {
      // Stone posts with iron panels or stone balusters between them
      const panels = kind === "panels";
      w.spread(-end, end, panels ? 3.4 : 4.2, (x, next) => {
        const z = top(x);
        w.s.slab(0.28, 0.24, z, z + 1.05, trim, [x, y]);
        w.s.slab(0.33, 0.29, z + 1.05, z + 1.15, trim, [x, y]);
        if (panels) w.s.ball([x, y, z + 1.36], [0.22, 0.22, 0.22], trim, 8);
        if (next > end + 0.1) return;
        if (panels) {
          for (const h of [0.14, 0.92]) w.line(x, next, y, above(h), 0.03, iron, 4);
          for (let k = 0; k < 5; k++) {   // scrolls, reduced to a wave and its mirror image
            const [a, b] = [x + 0.3 + ((next - x - 0.6) * k) / 5, x + 0.3 + ((next - x - 0.6) * (k + 1)) / 5];
            const [m, h] = [(a + b) / 2, top((a + b) / 2)];
            for (const [p, q] of [[[a, 0.14], [m, 0.92]], [[m, 0.92], [b, 0.14]], [[a, 0.92], [m, 0.14]], [[m, 0.14], [b, 0.92]], [[a, 0.53], [m, 0.75]], [[m, 0.31], [b, 0.53]]]) w.bar([p[0], y, h + p[1]], [q[0], y, h + q[1]], 0.022, iron);
          }
        } else {
          w.line(x, next, y, above(0.12), 0.12, trim, 5);
          w.line(x, next, y, above(1), 0.13, trim, 5);
          w.spread(x + 0.5, next - 0.5, 0.45, (at) => { w.bar([at, y, top(at) + 0.2], [at, y, top(at) + 0.9], 0.085, trim, 4); });
        }
      });
    }
  });
}

/** An arch that carries the deck from above: two bent beams with posts between them, and rods down to the deck. */
export function bowed(w: Works, reach: number, foot: number, crown: number, deep: number, y: number, paint: Paint): void {
  const lower = (x: number) => foot + (crown - deep - foot) * (1 - (x / reach) ** 2);
  const upper = (x: number) => foot + (crown - foot) * (1 - (x / reach) ** 2) + 0.35 * Math.min(1, (reach - Math.abs(x)) / 4);
  const step = reach / 14;
  w.line(-reach, reach, y, lower, 0.17, paint, step);
  w.line(-reach, reach, y, upper, 0.2, paint, step);
  w.spread(-reach + step, reach - step, step, (x) => {
    w.bar([x, y, lower(x)], [x, y, upper(x)], 0.11, paint, 4);
    const deck = w.top(x);
    if (Math.abs(x) <= w.size.length / 2 && Math.abs(lower(x) - deck) > 0.4) w.bar([x, y, deck - 0.3], [x, y, lower(x)], 0.06, paint, 4);
  });
}

/** Street lamp on a cast post, with one or three lanterns. */
export function lamp({ s }: Works, x: number, y: number, z: number, height: number, arms = 1): void {
  s.turned([[0.16, z], [0.13, z + 0.5], [0.07, z + 0.7], [0.05, z + height - 0.6]], 8, IRON, [x, y]);
  const lantern = (at: Spot, base: number) => {
    s.turned([[0.07, base], [0.17, base + 0.42]], 6, LAMP_GLASS, at);
    s.turned([[0.2, base + 0.42], [0.09, base + 0.56], [0.02, base + 0.72]], 6, IRON, at);
  };
  lantern([x, y], z + height - 0.6);
  if (arms > 1) for (const side of [-0.5, 0.5]) {
    s.limb([[x, y, z + height - 1.3], [x + side, y, z + height - 1.15]], [0.03, 0.03], IRON, 5);
    lantern([x + side, y], z + height - 1.1);
  }
}
