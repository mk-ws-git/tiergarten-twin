import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { groupPins, ringParts } from "../src/map/pins.ts";
import type { SightingsFile } from "../src/sightings/sightings.ts";

const file: SightingsFile = JSON.parse(readFileSync(new URL("../public/data/sightings.json", import.meta.url), "utf8"));
const at = (index: number, species: number, x: number, more = {}) => ({ index, species, group: 1, photo: true, x, y: 100, ...more });

test("neighbours share a pin, and every sighting is counted once", () => {
  assert.deepEqual(groupPins([at(1, 1, 100), at(2, 2, 120), at(3, 3, 300)], {}).map((p) => p.members.map((m) => m.index)), [[3], [2, 1]]);
  const many = Array.from({ length: 500 }, (_, i) => at(i, i % 40, (i * 37) % 900, { y: (i * 61) % 700 }));
  const pins = groupPins(many, {});
  assert.deepEqual(pins.flatMap((p) => p.members.map((m) => m.index)).sort((a, b) => a - b), many.map((m) => m.index));
  const feet = pins.map((p) => many[p.at]);
  feet.forEach((a, i) => feet.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= 46 || Math.abs(a.y - b.y) >= 54)));
});

test("pictures show different species where they can", () => {
  assert.deepEqual(groupPins([at(9, 1, 100), at(8, 1, 300), at(2, 2, 310)], {}).map((p) => p.species), [1, 2]);
});

test("the opened sighting keeps its own place, and standing pins theirs", () => {
  const all = [at(1, 1, 100), at(2, 2, 110), at(3, 3, 300), at(4, 4, 310)];
  assert.deepEqual(groupPins(all, { chosen: 1, standing: new Map([[3, 4]]) }).map((p) => [p.at, p.species]), [[1, 1], [3, 4]]);
});

test("a group of unconfirmed names alone has no picture", () => {
  assert.equal(groupPins([at(1, 1, 100, { photo: false })], {})[0].species, null);
  assert.equal(groupPins([at(2, 1, 100, { photo: false }), at(1, 5, 105)], {})[0].species, 5);
});

test("the ring always closes and shows every group", () => {
  const members = [...Array.from({ length: 99 }, (_, i) => at(i, 1, 0)), at(100, 1, 0, { group: 4 })];
  assert.deepEqual(ringParts(members), [0, 11, 0, 0, 1]);
  for (const mix of [[1, 1, 1, 1, 1], [7, 0, 5, 3, 1], [50, 1, 1, 1, 1]]) {
    const parts = ringParts(mix.flatMap((n, group) => Array.from({ length: n }, (_, i) => at(i, 1, 0, { group }))));
    assert.equal(parts.reduce((a, b) => a + b, 0), 12);
    mix.forEach((n, group) => assert.equal(parts[group] > 0, n > 0));
  }
});

test("the photos of the kinds may be cut out, and name licence and author", () => {
  const portraits = file.species.map((s) => s[4]);
  const confirmed = new Set(file.sightings.filter((row) => !row[11]).map((row) => row[2]));
  assert.ok([...confirmed].filter((kind) => !portraits[kind]).length < 0.01 * confirmed.size);
  for (const portrait of portraits) if (portrait) {
    assert.match(portrait[0], /^\d+\.\w*$/);
    assert.ok(!file.licences[portrait[1]].includes("ND"));
    assert.ok(file.people[portrait[2]] || file.licences[portrait[1]] === "CC0");
  }
});
