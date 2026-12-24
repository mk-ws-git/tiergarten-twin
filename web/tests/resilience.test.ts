import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type ResilienceStats, dotColours, toleranceOf } from "../src/analysis/resilience.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const stats: ResilienceStats = read("resilience.json");
const trees: { species: string }[] = read("trees.json").features.map((f: { properties: { species: string } }) => f.properties);

test("the figures in the panel match the trees on the map", () => {
  const counted = { low: 0, medium: 0, high: 0, none: 0 };
  for (const tree of trees) {
    assert.ok(tree.species in stats.ratings, tree.species);
    counted[toleranceOf(stats, tree.species)]++;
  }
  assert.deepEqual(counted, stats.classes);
  assert.equal(trees.length, stats.trees);
});

test("each species has one colour on the flat map, and an unknown one counts as not scored", () => {
  const names = (dotColours(stats) as unknown as unknown[]).filter(Array.isArray).slice(1).flat();
  assert.equal(new Set(names).size, names.length);
  assert.equal(toleranceOf(stats, "Arbor ignota"), "none");
});
