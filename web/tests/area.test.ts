import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Polygon } from "geojson";
import { areaOf, askArea, blank, circle, crosses, meanIn, rainIn, shareIn, spread, toPicture, treesIn } from "../src/places/area.ts";
import { within } from "../src/places/placeFacts.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const { places } = read("places.json");

test("a circle has the right size and a crossing outline is noticed", () => {
  const around = circle([13.35, 52.514], 50);
  assert.ok(Math.abs(areaOf(around) / (Math.PI * 2500) - 1) < 0.01);
  assert.ok(within([13.35, 52.514], around));
  const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  assert.equal(crosses(square), false);
  assert.equal(crosses([[0, 0], [1, 1], [1, 0], [0, 1]]), true);
  assert.equal(crosses(square.slice(0, 3)), false);
  assert.equal(askArea(square).shape.coordinates[0].length, 5);
});

test("the browser finds the same trees and heat as the pipeline", () => {
  const trees = read("trees.json"), { names } = read("tree_kinds.json"), gaps = read("register_gaps.json"), climate = read("climate_spots.json");
  for (const place of places) {
    const points = spread(place.zone);
    const found = treesIn(trees, names, place.zone, shareIn(gaps, points));
    assert.ok(Math.abs(found.count - place.trees.count) <= Math.max(2, 0.015 * place.trees.count), `${place.id}: ${found.count} trees, not ${place.trees.count}`);   // outlines and positions are rounded
    assert.ok(Math.abs(found.gap_percent - place.trees.gap_percent) <= 2, `${place.id}: ${found.gap_percent}% gap, not ${place.trees.gap_percent}%`);
    assert.equal(found.top[0][0], place.trees.top[0][0]);
    const inside = spread(place.outline);
    for (const layer of ["measured", "model", "sun_hours"] as const) {
      const value = meanIn(climate, layer, inside)!;
      assert.ok(Math.abs(value - place.heat[layer]) <= 0.4, `${place.id}: ${layer} ${value}, not ${place.heat[layer]}`);
    }
  }
});

test("hollows count by the ground they cover", () => {
  const square = (low: number, high: number): Polygon => ({ type: "Polygon", coordinates: [[[low, 0], [high, 0], [high, 1], [low, 1], [low, 0]]] });
  const hollow = (depth_cm: number, low: number, high: number) => ({ type: "Feature" as const, geometry: square(low, high), properties: { depth_cm, area_m2: 1, fill_mm: 1, agree_percent: 100 } });
  const { percent, deepest } = rainIn({ type: "FeatureCollection", features: [hollow(10, 0, 0.25), hollow(30, 0.75, 1), hollow(90, 3, 4)] }, spread(square(0, 1), 1000));
  assert.ok(Math.abs(percent - 50) < 3);
  assert.equal(deepest?.depth_cm, 30);
});

test("a spot is found in the old pictures", () => {
  const { corners, size_m } = read("history/history.json");
  for (const { centre, history: { look }, outline } of places) {
    if (outline.type !== "Polygon") continue;
    const [x, y] = toPicture(centre, corners, size_m);
    assert.ok(Math.hypot(x - look[0], y - look[1]) < look[2] / 2, `${x} ${y} is not near ${look}`);
  }
  const [x, y] = toPicture(corners[2], corners, size_m);
  assert.ok(Math.hypot(x - size_m[0], y - size_m[1]) < 1.5);
});

test("empty paper on an old plan is noticed", () => {
  const pixels = (...colours: number[][]) => colours.flatMap((colour) => [...colour, 255]);
  const paper = [239, 233, 219], ink = [90, 80, 60];
  assert.equal(blank(pixels(paper, [235, 236, 214], paper)), true);
  assert.equal(blank(pixels(paper, ink, paper)), false);
});
