import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMonument, MONUMENTS, monumentObstacles, sculpt } from "../src/scene/monuments.ts";
import { type Spot, WalkWorld } from "../src/walk/walk.ts";

const { walls, posts } = monumentObstacles();
const world = new WalkWorld({ buildings: walls, water: [], trunks: posts, paths: [{ line: [[-2000, -2000], [2000, 2000]], width: 2 }] });
/** Walks east or west in small steps along the gate's own axis, `aside` metres north of its middle. */
function through(aside: number): Spot {
  const [x, y] = MONUMENTS[0].at;
  const axis = (5 * Math.PI) / 180;
  let spot: Spot = [x - 12 * Math.cos(axis) - aside * Math.sin(axis), y - 12 * Math.sin(axis) + aside * Math.cos(axis)];
  for (let i = 0; i < 240; i++) {
    const next: Spot = [spot[0] + 0.1 * Math.cos(axis), spot[1] + 0.1 * Math.sin(axis)];
    if (world.blocked(next)) break;
    spot = next;
  }
  return spot;
}

test("every monument stands on the ground and ends at its stated height", () => {
  let corners = 0;
  for (const monument of MONUMENTS) {
    const shape = sculpt(monument);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    assert.ok(Math.abs(max.z - monument.height_m - (monument.above ?? 0)) < 0.1, `${monument.name}: ${max.z}`);
    assert.ok(min.z > -0.2 && min.z < 0.05, `${monument.name} starts at ${min.z}`);
    corners += shape.attributes.position.count;
  }
  assert.ok(corners / 3 < 290_000, `${corners / 3} triangles are too many for a phone`);
});

test("the five passages of the gate are open and its piers are not", () => {
  for (const aside of [-12.4, -6.65, 0, 6.65, 12.4]) assert.ok(through(aside)[0] > MONUMENTS[0].at[0] + 10, `passage at ${aside}`);
  for (const aside of [-9.52, -3.79, 3.79, 9.52]) assert.ok(through(aside)[0] < MONUMENTS[0].at[0] - 4, `pier at ${aside}`);
});

test("the replaced blocks exist in the city model", () => {
  const { buildings } = JSON.parse(readFileSync(new URL("../public/data/buildings_3d.json", import.meta.url), "utf8"));
  const known = new Set(buildings.map(([id]: [string]) => id));
  for (const { name, replaces } of MONUMENTS) for (const id of replaces) assert.ok(known.has(id), `${name}: ${id}`);
});

test("only the monument's own outline is left out, not its neighbours", () => {
  assert.ok(isMonument([[1625, 279], [1643, 281], [1644, 269], [1628, 268]]));    // gatehouse
  assert.ok(!isMonument([[1618, 332], [1636, 332], [1636, 361], [1618, 361]]));   // Liebermann house
});
