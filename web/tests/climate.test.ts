import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { readSpot, type SpotFile } from "../src/analysis/climate.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));

test("a tap finds the right cell, and unknown places give no value", () => {
  const degree = 6378137 * Math.PI / 180;
  const grid = (codes: number[], low: number, step: number) => ({ low, step, values: Buffer.from(codes).toString("base64") });
  const file: SpotFile = {
    bounds: [0, 0, 2 * degree, degree], columns: 2, rows: 1, nothing: 255,
    layers: { sun_hours: grid([30, 255], 0, 0.1), model: grid([50, 100], 15, 0.2), measured: grid([90, 120], -10, 0.1) },
  };
  const left = readSpot(file, [0.5, 0.5]);
  assert.deepEqual([left.sunHours, left.modelled, left.measured].map((v) => Math.round(v! * 10) / 10), [3, 25, -1]);
  const right = readSpot(file, [1.5, 0.5]);
  assert.equal(right.sunHours, null);
  assert.equal(Math.round(right.modelled!), 35);
  assert.equal(readSpot(file, [3, 0.5]).modelled, null);
});

test("the published grid knows a sunny lawn, a wood and the city outside", () => {
  const file: SpotFile = read("climate_spots.json");
  for (const { values } of Object.values(file.layers)) assert.equal(Buffer.from(values, "base64").length, file.columns * file.rows);
  assert.equal(readSpot(file, [13.45, 52.55]).modelled, null);
  const star = readSpot(file, [13.35007, 52.51450]);   // the roundabout at the Siegessäule
  assert.ok(star.modelled! > 30 && star.measured! > 1);
});

test("there is a shade picture for every hour the slider offers", () => {
  const { shade } = read("meta.json").stats.climate;
  assert.equal(shade.hours.length, shade.to_hour - shade.from_hour + 1);
  for (const { hour } of shade.hours) assert.ok(existsSync(new URL(`../public/data/shade/${String(hour).padStart(2, "0")}.png`, import.meta.url)));
});
