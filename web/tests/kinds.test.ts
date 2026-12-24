import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type KindStats, belongs, factsOf, kindColours, pickColour, treeKindColour } from "../src/analysis/kinds.ts";
import { GENUS } from "../src/map/layers.ts";
import { treeName } from "../src/i18n/names.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const stats: KindStats = read("tree_kinds.json");
const trees: Record<string, string | number>[] = read("trees.json").features.map((f: { properties: object }) => f.properties);

test("every genus and species in the list has as many trees on the map", () => {
  assert.equal(stats.trees, trees.length);
  let named = 0;
  for (const genus of stats.genera) {
    assert.equal(trees.filter((tree) => belongs(stats, genus.genus, tree)).length, genus.trees, genus.genus);
    for (const { species, trees: count } of genus.species) {
      assert.equal(trees.filter((tree) => belongs(stats, species, tree)).length, count, species);
      named += count;
    }
    assert.equal(genus.species.reduce((sum, s) => sum + s.trees, genus.unnamed), genus.trees);
  }
  assert.equal(named + stats.unnamed, stats.trees);
});

test("every kind has an English name", () => {
  const kinds = stats.genera.flatMap((g) => [g.genus, ...g.species.map((s) => s.species)]);
  assert.deepEqual(kinds.filter((kind) => treeName(kind) === kind && kind !== "Ginkgo" && kind !== "Catalpa" && kind !== "Thuja"), []);
});

test("a chosen kind stands out and the others step back", () => {
  const oak = { species: "Quercus robur 'Fastigiata'", genus: "Quercus" }, beech = { species: "Fagus sylvatica", genus: "Fagus" };
  const all = { stats, mode: "trees" as const, pick: null }, robur = { ...all, pick: "Quercus robur" };
  assert.equal(treeKindColour(all, oak), GENUS.Quercus.colour);
  assert.equal(treeKindColour(robur, oak), GENUS.Quercus.colour);
  assert.notEqual(treeKindColour(robur, beech), GENUS.Fagus.colour);
  assert.ok(JSON.stringify(kindColours(robur)).includes("Fastigiata"));
  assert.notEqual(pickColour(stats, "Ginkgo biloba"), GENUS.none.colour);
  assert.equal(factsOf(stats, "Ginkgo biloba")!.trees, 12);
});
