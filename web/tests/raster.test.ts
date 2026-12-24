import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeDistance, soften, tileNoise } from "../src/data/raster.ts";

test("distances to a shore are true to scale on both sides", () => {
  const [width, height] = [30, 20];
  const inside = Uint8Array.from({ length: width * height }, (_, i) => (i % width >= 10 && i % width < 20 ? 1 : 0));
  const d = edgeDistance(inside, width, height, 2, 16);
  const row = d.slice(5 * width, 6 * width);
  assert.equal(row[10], 1);    // the edge is half a cell away
  assert.equal(row[14], 9);
  assert.equal(row[19], 1);
  assert.equal(row[9], -1);
  assert.equal(row[7], -5);
  assert.equal(row[0], -16);   // cut off
});

test("softening keeps flat areas and rounds steps", () => {
  const flat = soften(new Float32Array(100).fill(3), 10, 10, 2);
  assert.ok(flat.every((v) => Math.abs(v - 3) < 1e-5));
  const step = soften(Float32Array.from({ length: 100 }, (_, i) => (i % 10 < 5 ? 0 : 1)), 10, 10, 1);
  assert.ok(step[44] > 0.3 && step[44] < 0.35 && step[45] > 0.65);
});

test("noise fills 0 to 1 and repeats without a seam", () => {
  const size = 64;
  const noise = tileNoise(size, 4, 2, 1);
  assert.ok(noise.every((v) => v >= 0 && v <= 1));
  let [inner, seam] = [0, 0];
  for (let y = 0; y < size; y++) {
    seam = Math.max(seam, Math.abs(noise[y * size] - noise[y * size + size - 1]));
    for (let x = 1; x < size; x++) inner = Math.max(inner, Math.abs(noise[y * size + x] - noise[y * size + x - 1]));
  }
  assert.ok(seam <= inner);
});
