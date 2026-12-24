import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Color } from "three";
import { crownRatios, FORMS, formOf, leafColour, outlineAt, shaded } from "../src/scene/forms.ts";

test("species and garden forms get their own shape", () => {
  assert.equal(formOf({ genus: "Quercus", species: "Quercus robur" }), "oak");
  assert.equal(formOf({ genus: "Quercus", species: "Quercus rubra" }), "redoak");
  assert.equal(formOf({ genus: "Quercus", species: "Quercus robur 'Fastigiata'" }), "column");
  assert.equal(formOf({ genus: "Salix", species: "Salix alba 'Tristis'" }), "weeping");
  assert.equal(formOf({ genus: "Fagus", species: "Fagus sylvatica 'Dawyck Purple'" }), "column");
  assert.notEqual(leafColour("column", "Fagus sylvatica 'Dawyck Purple'"), FORMS.column.colour);
  assert.equal(formOf({}), "unknown");
});

test("almost every registered tree has a shape for its genus", () => {
  const { features } = JSON.parse(readFileSync(new URL("../public/data/trees.json", import.meta.url), "utf8"));
  const plain = features.filter((f: { properties: object }) => formOf(f.properties) === "unknown").length;
  assert.ok(plain / features.length < 0.005, `${plain} trees without a shape`);
});

test("outlines are read between their points", () => {
  assert.equal(outlineAt({ ...FORMS.oak, outline: [[0, 0], [1, 1]] }, 0.25), 0.25);
  assert.equal(outlineAt(FORMS.oak, 1), FORMS.oak.outline.at(-1)![1]);
});

test("crown ratios are medians of recorded trees and need enough of them", () => {
  const tree = (genus: string, crown_m?: number) => ({ genus, height_m: 10, crown_m });
  const ratios = crownRatios([tree("Tilia", 4), tree("Tilia", 5), tree("Tilia", 9), tree("Tilia"), tree("Ulmus", 3)], 3);
  assert.deepEqual([...ratios], [["Tilia", 0.5]]);
});

test("no crown turns black, however dark its species", () => {
  for (const form of Object.values(FORMS)) {
    const full = new Color(form.colour);
    const darkest = shaded(full.clone(), 0);
    for (const part of ["r", "g", "b"] as const) assert.ok(darkest[part] >= 0.69 * full[part], form.colour);
  }
});
