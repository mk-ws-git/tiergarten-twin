import assert from "node:assert/strict";
import { test } from "node:test";
import { type Frame, fromFrame, placeLabels, toFrame } from "../src/walk/chart.ts";

const frame: Frame = { x: 100, y: 50, width: 200, height: 100, metres: 2 };

test("north is up on the key map, and a tap finds the same spot again", () => {
  assert.deepEqual(toFrame([100, 50], frame), [100, 50]);
  assert.deepEqual(toFrame([120, 90], frame), [110, 30]);
  assert.deepEqual(fromFrame(toFrame([37, 61], frame), frame), [37, 61]);
});

test("labels stay inside the map and never touch", () => {
  const marks = [[100, 50], [104, 52], [290, 50], [100, 140]].map(([x, y], i) => ({ name: `Place ${i}`, at: [x, y] as [number, number] }));
  const labels = placeLabels(marks, frame, () => 40);
  assert.ok(labels.length >= 3);
  for (const { u, v } of labels) assert.ok(u >= 0 && u + 40 <= 200 && v >= 0 && v <= 100);
  labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.u - b.u) >= 40 || Math.abs(a.v - b.v) >= 16)));
});
