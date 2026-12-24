import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Benefits, rounded, treeBenefit } from "../src/analysis/benefits.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const data: Benefits = read("tree_benefits.json");
const trees: { properties: Record<string, number | string> }[] = read("trees.json").features;

test("every value belongs to the tree at the same place in trees.json", () => {
  assert.equal(data.carbon_kg.length, trees.length);
  assert.equal(data.first_tree, trees[0].properties.tree_id);
  assert.equal(data.last_tree, trees.at(-1)!.properties.tree_id);
  trees.forEach(({ properties: p }, i) => {
    if (p.crown_m !== undefined) assert.equal(data.crown_m[i], p.crown_m);
    assert.equal(data.carbon_kg[i] === null, p.trunk_cm === undefined || p.height_m === undefined);
  });
});

test("the total and the classes agree with the single trees", () => {
  const { carbon, cooling } = data.stats;
  const tonnes = data.carbon_kg.reduce<number>((sum, kg) => sum + (kg ?? 0), 0) / 1000;
  assert.ok(Math.abs(tonnes - carbon.tonnes) < 5);
  assert.ok(carbon.least_tonnes < carbon.tonnes && carbon.tonnes < carbon.most_tonnes);
  assert.equal(carbon.classes.reduce((sum, c) => sum + c.trees, 0), carbon.trees);
  assert.ok(cooling.litres_per_m2[1] < cooling.official.possible_mm_day);
});

test("one tree: a 10 m crown gives off 55 to 134 litres a day", () => {
  const one = { ...data, carbon_kg: [300], stretched_kg: [300], crown_m: [10] };
  const tree = treeBenefit(one, 0);
  assert.deepEqual(tree.litres!.map(Math.round), [55, 134]);
  assert.equal(Math.round(tree.co2Kg!), 1100);
  assert.equal(tree.thicker, false);
  assert.equal(treeBenefit({ ...one, carbon_kg: [null], crown_m: [null] }, 0).kwh, null);
});

test("figures keep two leading digits", () => {
  assert.deepEqual([10575, 1541, 635, 7.26, 0].map(rounded), [11000, 1500, 640, 7.3, 0]);
});
