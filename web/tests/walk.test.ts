import assert from "node:assert/strict";
import { test } from "node:test";
import { direction, inside, type Spot, WalkWorld } from "../src/walk/walk.ts";

const square = (x: number, y: number, side: number): Spot[] => [[x, y], [x + side, y], [x + side, y + side], [x, y + side]];
const world = new WalkWorld({
  buildings: [[square(10, 0, 10)]],
  water: [[square(-30, 0, 20)]],
  paths: [{ line: [[-50, 10], [0, 10], [0, 50]], width: 3 }],
  trunks: [{ x: 0, y: 30, radius: 0.5 }],
});

test("a hole in an area is outside it", () => {
  const ring = [square(0, 0, 10), square(4, 4, 2)];
  assert.equal(inside([2, 2], ring), true);
  assert.equal(inside([5, 5], ring), false);
});

test("walkers stop at buildings, water and trunks, but cross water on a path", () => {
  assert.equal(world.blocked([15, 5]), true);
  assert.equal(world.blocked([-20, 3]), true);
  assert.equal(world.blocked([-20, 10.5]), false);
  assert.equal(world.blocked([0.6, 30]), true);
  assert.equal(world.blocked([5, 5]), false);
  assert.equal(world.blocked([5000, 5]), true);
});

test("a walker slides along a wall and can leave a blocked spot", () => {
  assert.deepEqual(world.step([9, 5], 2, 1), [9, 6]);
  assert.deepEqual(world.step([15, 5], 1, 0), [16, 5]);
});

test("the nearest path gives a free spot and its compass direction", () => {
  assert.deepEqual(world.nearestPath([3, 20]), { spot: [0, 20], heading: 0, away: 3 });
  assert.equal(direction([0, 0], [1, 0]), 90);
  assert.equal(direction([0, 0], [-1, 0]), 270);
});

test("the bar names the path underfoot, then a landmark, then a path close by", () => {
  const park = new WalkWorld({ buildings: [], water: [], trunks: [], paths: [{ line: [[0, 0], [100, 0]], width: 3, name: "Long Way" }, { line: [[0, 50], [0, 90]], width: 2 }] });
  const marks = [{ name: "the pond", at: [[50, 60], [50, 80]] as Spot[], reach: 30 }];
  assert.equal(park.placeName([50, 2], marks), "Long Way");
  assert.equal(park.placeName([50, 45], marks), "Near the pond");
  assert.equal(park.placeName([5, 60], marks), "Near Long Way");
  assert.equal(park.placeName([5, 400], marks), null);
});

test("a walk begins with an open view, not in front of a wall", () => {
  const park = new WalkWorld({ buildings: [[square(-5, 10, 10)]], water: [], trunks: [], paths: [{ line: [[0, 0], [0, 8]], width: 2 }, { line: [[40, 0], [40, 90]], width: 2 }] });
  assert.equal(park.sight([0, 0], 0, 45), 10);
  assert.deepEqual(park.viewpoint([0, 4], 0), { spot: [0, 4], heading: 180 });   // turned round, the view is free
  const boxedIn = new WalkWorld({ buildings: [[square(-5, 10, 10)], [square(-5, -20, 10)]], water: [], trunks: [], paths: [{ line: [[0, 0], [0, 8]], width: 2 }, { line: [[40, 0], [40, 90]], width: 2 }] });
  assert.deepEqual(boxedIn.viewpoint([0, 4], 0), { spot: [40, 90], heading: 0 });
});

test("a walk begins on dry ground, not on a bridge", () => {
  const lake = new WalkWorld({ buildings: [], water: [[square(-30, -30, 60)]], trunks: [], paths: [{ line: [[-80, 0], [-40, 0], [0, 0], [40, 0], [90, 0]], width: 3 }] });
  assert.equal(lake.blocked([0, 0]), false);
  assert.deepEqual(lake.viewpoint([5, 0], 90).spot, [40, 0]);
});
