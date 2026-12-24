import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothLines } from "../src/data/curve.ts";
import { closest, type Spot } from "../src/walk/walk.ts";

const away = (p: Spot, line: Spot[]) => Math.min(...line.slice(1).map((b, i) => { const q = closest(p, line[i], b); return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
const has = (line: Spot[], [x, y]: Spot) => line.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-6);

test("a bend passes through every mapped point and stays close to the mapped line", () => {
  const line: Spot[] = [[0, 0], [12, 1], [22, 8], [30, 20]];
  const [{ line: bent }] = smoothLines([{ line }]);
  for (const p of line) assert.ok(has(bent, p));
  assert.ok(bent.length > 20);
  assert.ok(Math.max(...bent.map((p) => away(p, line))) < 1);
});

test("a tight corner stays a corner, and a bridge stays straight", () => {
  const [corner] = smoothLines([{ line: [[0, 0], [10, 0], [10, 10]] as Spot[] }]);
  assert.ok(corner.line.every((p) => away(p, [[0, 0], [10, 0], [10, 10]]) < 1e-6));
  const [bridge] = smoothLines([{ line: [[0, 0], [10, 2], [20, 8]] as Spot[] }], () => true);
  assert.deepEqual(bridge.line, [[0, 0], [10, 2], [20, 8]]);
});

test("two ways that meet end to end share one bend", () => {
  const [a, b] = smoothLines([{ line: [[0, 0], [10, 0]] as Spot[] }, { line: [[10, 0], [18, 6]] as Spot[] }]);
  const [p, q, r] = [a.line.at(-2)!, a.line.at(-1)!, b.line[1]];
  const turn = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
  assert.ok(Math.abs(turn) < 0.2);
});
