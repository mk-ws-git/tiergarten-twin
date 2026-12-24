import assert from "node:assert/strict";
import { test } from "node:test";
import { crownLoad, previewSnow, readSnow, whiteness } from "../src/live/snow.ts";

test("a trace of snow leaves the ground as it is, 5 cm cover it", () => {
  assert.equal(whiteness(0), 0);
  assert.equal(whiteness(0.4), 0);
  assert.ok(whiteness(2) > 0.4 && whiteness(2) < 0.7);
  assert.equal(whiteness(5), 1);
  assert.equal(whiteness(40), 1);
});

test("crowns hold fresh snow in frost and lose it in a thaw", () => {
  const frost = Array(12).fill(-3);
  const fell = [2, 2, ...Array(10).fill(0)];
  assert.equal(crownLoad(Array(12).fill(0), frost), 0);
  assert.ok(crownLoad(fell, frost) > 0.9);
  assert.ok(crownLoad(fell, Array(12).fill(4)) < 0.01);
  assert.equal(crownLoad([null, null], [null, null]), 0);
});

test("the answer of the weather model is read in centimetres, and a missing depth is not taken for zero", () => {
  const hourly = { snowfall: [1, 0], temperature_2m: [-1, -1] };
  const snow = readSnow({ current: { time: 1798000000, snow_depth: 0.07 }, hourly });
  assert.ok(Math.abs(snow.depth - 7) < 1e-9);
  assert.equal(snow.time.getTime(), 1798000000000);
  assert.throws(() => readSnow({ current: { time: 1798000000, snow_depth: null }, hourly }));
  assert.equal(previewSnow(0).crowns, 0);
});
