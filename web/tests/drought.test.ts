import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { type DroughtStats, lawnsIn, listed, rainRank } from "../src/analysis/drought.ts";

const at = (file: string) => new URL(`../public/data/${file}`, import.meta.url);
const stats: DroughtStats = JSON.parse(readFileSync(at("drought.json"), "utf8"));

test("there is a picture for the comparison and for every summer", () => {
  for (const name of ["compare", ...stats.summers.map((s) => s.year)]) assert.ok(existsSync(at(`drought/${name}.png`)));
});

test("the dry group had less rain than every other summer, the wet group more", () => {
  const rain = (years: number[]) => stats.summers.filter((s) => years.includes(s.year)).map((s) => s.rain_mm);
  const others = rain(stats.summers.map((s) => s.year).filter((y) => !stats.dry.includes(y) && !stats.wet.includes(y)));
  assert.ok(Math.max(...rain(stats.dry)) <= Math.min(...others));
  assert.ok(Math.min(...rain(stats.wet)) >= Math.max(...others));
});

test("summers are described in words", () => {
  const summers = [30, 10, 20].map((rain_mm, i) => ({ year: 2018 + i, rain_mm, images: 3, lawn: [0.05, -0.05, 0][i], wood: 0, less_percent: 0, more_percent: 0 }));
  assert.deepEqual(summers.map((s) => rainRank(summers, s.year)), ["the wettest", "the driest", "the 2nd driest"]);
  assert.match(lawnsIn(summers[0], 0.03), /greener/);
  assert.match(lawnsIn(summers[1], 0.03), /less green/);
  assert.match(lawnsIn(summers[2], 0.03), /close/);
  assert.equal(listed([2018, 2020, 2022]), "2018, 2020 and 2022");
});
