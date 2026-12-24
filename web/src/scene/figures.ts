/** Bronze and marble figures. They follow the pose of the real ones; faces and clothes are simplified. */
import type { Paint, Point, Ring, Sculptor } from "./sculpt.ts";

export type Dress = "gown" | "coat" | "soldier";
export type Hat = "none" | "cap" | "helmet";
interface Pose {
  dress?: Dress;
  hat?: Hat;
  cloak?: boolean;
  /** Elbow and hand of each arm. The figure is 1 high, looks towards -y, and its right hand is at -x. */
  right?: [Point, Point];
  left?: [Point, Point];
}

const HANGING: [Point, Point] = [[-0.185, 0.02, 0.63], [-0.165, -0.06, 0.48]];
const mirrored = ([a, b]: [Point, Point]): [Point, Point] => [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]]];

function head(s: Sculptor, paint: Paint, hat: Hat, [x, y, z]: Point): void {
  s.limb([[x, y + 0.006, z - 0.085], [x, y, z - 0.03]], [0.042, 0.038], paint);
  s.ball([x, y, z], [0.049, 0.057, 0.067], paint, 12);
  s.ball([x, y - 0.057, z - 0.008], [0.01, 0.015, 0.017], paint, 6);         // nose
  s.ball([x, y - 0.04, z - 0.045], [0.023, 0.02, 0.018], paint, 6);         // chin
  if (hat === "none") s.ball([x, y + 0.016, z + 0.016], [0.056, 0.058, 0.06], paint, 10);
  if (hat === "cap") {
    s.turned([[0.054, z + 0.025], [0.055, z + 0.045], [0.068, z + 0.063], [0, z + 0.074]], 14, paint, [x, y]);
    s.ball([x, y - 0.052, z + 0.027], [0.042, 0.032, 0.007], paint, 8);
  }
  if (hat === "helmet") s.turned([[0.068, z + 0.012], [0.062, z + 0.032], [0.05, z + 0.057], [0.022, z + 0.073], [0, z + 0.076]], 14, paint, [x, y]);
}

/** A standing figure from the feet at the origin to a crown 1 above it, times `height`. */
export function person(s: Sculptor, at: Point, turn: number, height: number, paint: Paint, pose: Pose = {}): void {
  const { dress = "coat", hat = "none", cloak = false, right = HANGING, left = mirrored(HANGING) } = pose;
  s.within(at, turn, height, () => {
    const chest: Ring[] = [[0.6, 0.1, 0.074], [0.67, 0.112, 0.082, 0, -0.004], [0.74, 0.137, 0.088, 0, -0.004], [0.785, 0.15, 0.074], [0.815, 0.128, 0.062], [0.838, 0.08, 0.05], [0.86, 0.042, 0.042]];
    if (dress === "gown") {
      s.loft([[0, 0.17, 0.16, 0, 0.02], [0.05, 0.155, 0.14, 0, 0.015], [0.25, 0.135, 0.115], [0.45, 0.125, 0.1], [0.56, 0.105, 0.082]], paint, { folds: 13, depth: 0.2 });
      s.loft([[0.47, 0.142, 0.115], [0.54, 0.118, 0.092], [0.61, 0.1, 0.078]], paint, { folds: 11, depth: 0.14 });
    } else {
      const hem = dress === "coat" ? 0.3 : 0.36;
      s.loft([[hem, 0.135, 0.108], [0.45, 0.122, 0.098], [0.54, 0.112, 0.086], [0.61, 0.1, 0.075]], paint, { folds: 8, depth: 0.1 });
      s.turned([[0.104, 0.582], [0.106, 0.6], [0.1, 0.615]], 14, paint);
      for (const side of [-1, 1]) {
        const forward = side > 0 ? -0.05 : 0.01;
        s.limb([[side * 0.055, 0, 0.5], [side * 0.062, forward - 0.01, 0.27], [side * 0.07, forward + 0.01, 0.05]], [0.064, 0.047, 0.036], paint);
        s.ball([side * 0.075, forward - 0.028, 0.02], [0.033, 0.07, 0.024], paint, 8);
      }
    }
    s.loft(chest, paint, { folds: 7, depth: 0.07 });
    if (cloak) s.loft([[0.1, 0.17, 0.05, 0, 0.09], [0.4, 0.165, 0.055, 0, 0.075], [0.7, 0.15, 0.06, 0, 0.045], [0.815, 0.13, 0.06, 0, 0.02], [0.85, 0.07, 0.04, 0, 0.015]], paint, { folds: 9, depth: 0.22 });
    for (const [side, [elbow, hand]] of [[-1, right], [1, left]] as const) {
      s.limb([[side * 0.122, 0, 0.772], elbow, hand], [0.046, 0.041, 0.029], paint);
      s.ball(hand, [0.026, 0.026, 0.032], paint, 7);
    }
    head(s, paint, hat, [0, -0.01, 0.924]);
  });
}

/** A figure sitting on something 0.3 high; standing up it would be 1.35 times as tall. */
export function seated(s: Sculptor, at: Point, turn: number, height: number, paint: Paint, gown = true): void {
  s.within(at, turn, height, () => {
    s.loft([[0.28, 0.17, 0.13], [0.4, 0.145, 0.115], [0.55, 0.15, 0.11, 0, 0.005], [0.7, 0.19, 0.105, 0, 0.015], [0.76, 0.17, 0.085, 0, 0.015], [0.8, 0.1, 0.065, 0, 0.01], [0.84, 0.055, 0.055, 0, 0.01]], paint, { folds: 7, depth: 0.08 });
    if (gown) s.loft([[0, 0.2, 0.11, 0, -0.27], [0.15, 0.17, 0.1, 0, -0.24], [0.33, 0.17, 0.14, 0, -0.18], [0.42, 0.13, 0.12, 0, -0.1]], paint, { folds: 9, depth: 0.2 });
    for (const side of [-1, 1]) {
      s.limb([[side * 0.08, 0, 0.35], [side * 0.105, -0.29, 0.37], [side * 0.11, -0.28, 0.05]], [0.09, 0.066, 0.045], paint);
      s.ball([side * 0.115, -0.33, 0.025], [0.045, 0.09, 0.03], paint, 7);
      s.limb([[side * 0.15, 0.01, 0.69], [side * 0.21, -0.03, 0.51], [side * 0.13, -0.2, 0.46]], [0.062, 0.048, 0.034], paint);
    }
    s.within([0, 0, -0.3], 0, 1.32, () => head(s, paint, "none", [0, -0.01, 0.915]));
  });
}

/** One wing from the shoulder outwards (+x), spread upwards by `lift` degrees. */
export function wing(s: Sculptor, root: Point, length: number, lift: number, back: number, paint: Paint): void {
  const feathers = 11;
  for (let i = 0; i < feathers; i++) {
    const part = i / (feathers - 1);
    // The first feathers point along the wing, the last hang down
    const angle = ((lift - 95 * part) * Math.PI) / 180;
    const reach = length * (1 - 0.5 * part);
    const start: Point = [root[0] + 0.28 * length * (1 - part) * Math.cos((lift * Math.PI) / 180), root[1] + 0.01 * i * length, root[2] + 0.28 * length * (1 - part) * Math.sin((lift * Math.PI) / 180)];
    const tip: Point = [start[0] + reach * 0.75 * Math.cos(angle), start[1] + back * reach, start[2] + reach * 0.75 * Math.sin(angle)];
    const mid: Point = [(start[0] + tip[0]) / 2, (start[1] + tip[1]) / 2, (start[2] + tip[2]) / 2];
    s.limb([start, mid, tip], [length * 0.06, length * 0.075, length * 0.025], paint, 6);
  }
}

export function eagle(s: Sculptor, at: Point, size: number, paint: Paint): void {
  s.within(at, 0, size, () => {
    s.limb([[0, 0.05, 0.05], [0, 0, 0.35], [0, -0.03, 0.62]], [0.08, 0.17, 0.1], paint);
    s.ball([0, -0.06, 0.74], [0.075, 0.1, 0.08], paint, 8);
    s.limb([[0, -0.13, 0.74], [0, -0.21, 0.69]], [0.035, 0.012], paint, 5);
    s.both(() => wing(s, [0.1, 0.03, 0.5], 0.75, 58, 0.05, paint));
  });
}

/** A trotting horse, 1 high from hoof to ears. `look` turns its head, `lift` says which foreleg is raised. */
export function horse(s: Sculptor, at: Point, height: number, look: number, lift: -1 | 1, paint: Paint): void {
  s.within(at, 0, height, () => {
    s.limb([[0, -0.27, 0.6], [0, -0.05, 0.57], [0, 0.22, 0.6]], [0.135, 0.14, 0.142], paint, 12);
    s.limb([[0, -0.31, 0.63], [look * 0.02, -0.4, 0.76], [look * 0.05, -0.43, 0.87]], [0.125, 0.09, 0.062], paint, 10);
    s.limb([[look * 0.05, -0.44, 0.895], [look * 0.085, -0.52, 0.81], [look * 0.11, -0.57, 0.735]], [0.058, 0.045, 0.033], paint, 8);
    for (const side of [-1, 1]) s.limb([[look * 0.05 + side * 0.03, -0.42, 0.94], [look * 0.05 + side * 0.035, -0.42, 0.985]], [0.018, 0.005], paint, 5);
    for (let i = 0; i < 7; i++) {   // mane
      const part = i / 6;
      s.ball([look * 0.045 * part, -0.24 - 0.13 * part, 0.74 + 0.2 * part], [0.022, 0.05, 0.06], paint, 6);
    }
    for (const side of [-1, 1]) {
      const fore: Point[] = side === lift
        ? [[side * 0.075, -0.3, 0.52], [side * 0.08, -0.46, 0.41], [side * 0.08, -0.42, 0.24], [side * 0.08, -0.45, 0.2]]
        : [[side * 0.075, -0.29, 0.52], [side * 0.075, -0.3, 0.29], [side * 0.075, -0.29, 0.06], [side * 0.075, -0.31, 0.02]];
      s.limb(fore, [0.06, 0.036, 0.024, 0.032], paint, 7);
      const step = side === lift ? 0.07 : -0.05;
      s.limb([[side * 0.08, 0.23, 0.55], [side * 0.085, 0.2 + step, 0.36], [side * 0.085, 0.3 + step, 0.26], [side * 0.085, 0.27 + step, 0.05], [side * 0.085, 0.25 + step, 0.02]], [0.09, 0.05, 0.035, 0.025, 0.033], paint, 7);
    }
    s.limb([[0, 0.34, 0.67], [0, 0.43, 0.6], [0, 0.46, 0.4], [0, 0.44, 0.24]], [0.03, 0.045, 0.045, 0.012], paint, 7);
  });
}
