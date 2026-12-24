import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type FlowerFile, bedHolds, inFlower, plantOn, readBeds, setPlants } from "../src/scene/flowers.ts";

const file: FlowerFile = JSON.parse(readFileSync(new URL("../public/data/flower_beds.json", import.meta.url), "utf8"));
const local = ([lon, lat]: number[]) => ({ x: (lon - 13.35) * 67700, y: (lat - 52.514) * 111300 });
const beds = readBeds(file, local);
const look = (key: string, day: number, planting = {}) => plantOn(file.plants[key], { plant: key, share: 1, ...planting }, day);

test("every plant of every bed is described, and every source has a name", () => {
  for (const { beds } of Object.values(file.gardens)) {
    for (const { plant, source } of beds.flat()) {
      assert.ok(file.plants[plant], plant);
      if (source) assert.ok(file.sources[source]?.name, source);
    }
  }
});

test("plants flower in their own time and not in deep winter", () => {
  for (const [key, plant] of Object.entries(file.plants)) {
    if (plant.bloom[0] > 365) continue;   // grown for its leaves
    const middle = (plant.bloom[0] + plant.bloom[1]) / 2;
    assert.ok(look(key, middle).bloom > 0.9, key);
    assert.equal(look(key, 5).bloom, 0, key);
    for (let day = 1; day <= 366; day++) {
      const { grown, bloom, dry } = look(key, day);
      for (const v of [grown, bloom, dry]) assert.ok(v >= 0 && v <= 1, `${key} on ${day}`);
      if (bloom > 0.5) assert.ok(grown > 0.6 && dry < 0.6, `${key} flowers on ${day} before it has grown`);
    }
  }
});

test("bulbs vanish in summer, roses keep bare stems, summer bedding is cleared", () => {
  assert.equal(look("snowdrop", 185).grown, 0);
  assert.ok(look("schneewittchen", 15).grown > 0.5 && look("schneewittchen", 15).dry === 1);
  assert.equal(look("begonia", 340, { from: 130, to: 300 }).grown, 0);
  assert.ok(look("lavender", 15).dry === 0);
});

test("plants stand inside their bed and not in the lawn that a ring leaves free", () => {
  for (const [i, bed] of beds.entries()) {
    const places = setPlants(bed, i, file.plants);
    assert.ok(places.length > 0, String(i));
    if (!bed.single) for (const { x, y } of places) assert.ok(bedHolds(bed, [x, y]));
  }
  const ring = beds[file.features.findIndex((f) => f.properties.reference === "west_ring")];
  assert.ok(!bedHolds(ring, [(ring.box[0] + ring.box[2]) / 2, (ring.box[1] + ring.box[3]) / 2]));
});

test("the Rosengarten flowers in July and rests in January", () => {
  assert.ok(inFlower(file, "roses", 0, 185).length === 2);
  assert.equal(inFlower(file, "roses", 0, 15).length, 0);
});
