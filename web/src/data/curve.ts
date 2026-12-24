/** Turns the corners of mapped lines into bends. Knows nothing about drawing, so the tests can run it directly. */
import type { Spot } from "../walk/walk.ts";

const STEP = 1.3;                                  // metres between two points of a bend
const SHARP = Math.cos((62 * Math.PI) / 180);      // a corner tighter than this was meant as a corner
const same = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3;
const key = ([x, y]: Spot) => `${Math.round(x * 5)} ${Math.round(y * 5)}`;

function flows(a: Spot, b: Spot, c: Spot): boolean {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
  return ux * vx + uy * vy > SHARP * Math.hypot(ux, uy) * Math.hypot(vx, vy);
}

/** The stretch from b to c of a curve through a, b, c and d (centripetal Catmull-Rom). */
function bend(a: Spot, b: Spot, c: Spot, d: Spot): Spot[] {
  const gap = (p: Spot, q: Spot) => Math.sqrt(Math.max(0.3, Math.hypot(p[0] - q[0], p[1] - q[1])));
  const t1 = gap(a, b);
  const t2 = t1 + gap(b, c);
  const t3 = t2 + gap(c, d);
  const mix = (p: Spot, q: Spot, from: number, to: number, t: number): Spot => {
    const s = (t - from) / (to - from);
    return [p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])];
  };
  const count = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / STEP));
  return Array.from({ length: count }, (_, i) => {
    const t = t1 + ((i + 1) / count) * (t2 - t1);
    const [p, q, r] = [mix(a, b, 0, t1, t), mix(b, c, t1, t2, t), mix(c, d, t2, t3, t)];
    return mix(mix(p, q, 0, t2, t), mix(q, r, t1, t3, t), t1, t2, t);
  });
}

/**
 * Smooth lines through the same points. Where one way ends and another goes on, the bend runs through both.
 * `straight` keeps single stretches as they are, for bridges.
 */
export function smoothLines<T extends { line: Spot[] }>(ways: T[], straight: (a: Spot, b: Spot) => boolean = () => false): T[] {
  const clean = ways.map(({ line }) => {
    const kept = line.filter((p, i) => i === 0 || i === line.length - 1 || !same(p, line[i - 1]));
    if (kept.length > 2 && same(kept[kept.length - 1], kept[kept.length - 2])) kept.splice(-2, 1);
    return kept;
  });
  /** For every end of a way: the next point behind it, by way. */
  const ends = new Map<string, { way: number; next: Spot }[]>();
  clean.forEach((line, way) => {
    if (line.length < 2) return;
    for (const [end, next] of [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]]) {
      const at = key(end);
      ends.set(at, [...(ends.get(at) ?? []), { way, next }]);
    }
  });
  const mirror = (a: Spot, b: Spot): Spot => [2 * b[0] - a[0], 2 * b[1] - a[1]];
  /** The point that follows b on the way from a: on this line, on the one that joins it, or straight on. */
  const beyond = (way: number, a: Spot, b: Spot, next: Spot | undefined): Spot => {
    const others = next ? [next] : (ends.get(key(b)) ?? []).filter((e) => e.way !== way).map((e) => e.next);
    return others.find((c) => flows(a, b, c) && !straight(b, c)) ?? mirror(a, b);
  };
  return ways.map((way, w) => {
    const line = clean[w];
    if (line.length < 2) return way;
    const out: Spot[] = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const [b, c] = [line[i - 1], line[i]];
      if (straight(b, c)) out.push(c);
      else out.push(...bend(beyond(w, c, b, line[i - 2]), b, c, beyond(w, b, c, line[i + 1])));
    }
    return { ...way, line: out };
  });
}
