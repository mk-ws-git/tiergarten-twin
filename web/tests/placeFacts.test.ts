import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { Polygon } from "geojson";
import { type PlaceFacts, type PlacesFile, lookOf, placeAt, sightingsNear, within } from "../src/places/placeFacts.ts";
import type { SightingsFile } from "../src/sightings/sightings.ts";

const square = (low: number, high: number) => [[low, low], [high, low], [high, high], [low, high], [low, low]];
const data = (name: string) => new URL(`../public/data/${name}`, import.meta.url);
const file: PlacesFile = JSON.parse(readFileSync(data("places.json"), "utf8"));

test("an island is not part of the lake", () => {
  const lake: Polygon = { type: "Polygon", coordinates: [square(0, 10), square(4, 6)] };
  assert.equal(within([2, 2], lake), true);
  assert.equal(within([5, 5], lake), false);
  assert.equal(within([12, 5], lake), false);
  assert.equal(within([22, 22], { type: "MultiPolygon", coordinates: [lake.coordinates, [square(20, 25)]] }), true);
});

test("a tap on a pond inside a garden finds the pond", () => {
  const place = (id: string, area_m2: number, low: number, high: number) => ({ id, area_m2, outline: { type: "Polygon", coordinates: [square(low, high)] } }) as unknown as PlaceFacts;
  const places = [place("garden", 100, 0, 10), place("pond", 4, 4, 6)];
  assert.equal(placeAt(places, [5, 5])?.id, "pond");
  assert.equal(placeAt(places, [1, 1])?.id, "garden");
  assert.equal(placeAt(places, [11, 1]), null);
});

test("only sightings in the zone count for a place", () => {
  const sightings = { sightings: [[1, 1], [9, 9], [30, 30]] } as unknown as SightingsFile;
  const place = { zone: { type: "Polygon", coordinates: [square(0, 10)] } } as unknown as PlaceFacts;
  assert.equal(sightingsNear(sightings, place).sightings.length, 2);
  assert.equal(sightings.sightings.length, 3);
});

test("the old maps open with the whole place in view", () => {
  assert.deepEqual(lookOf([500, 300, 200], { width: 400, height: 600 }), { x: 500, y: 300, scale: 2 });
  assert.deepEqual(lookOf([500, 300, 200], { width: 1200, height: 300 }), { x: 500, y: 300, scale: 2 });
});

test("every place has its pictures and a source for its fact", () => {
  assert.equal(new Set(file.places.map((place) => place.name)).size, file.places.length);   // places are found by name
  for (const { id, history } of file.places) {
    for (const year of [...history.seen.map(([year]) => year), 2025]) assert.ok(existsSync(data(`places/${id}_${year}.jpg`)), `${id} ${year}`);
    if (history.fact) assert.ok(file.sources[history.fact.source]);
  }
});
