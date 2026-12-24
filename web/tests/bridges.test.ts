import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deckAt, openings } from "../src/scene/bridgeParts.ts";
import { besideBridges, bridgeHeight, BRIDGES, standOn, underBridge } from "../src/scene/bridges.ts";
import { monumentObstacles, sculpt } from "../src/scene/monuments.ts";
import { type Spot, WalkWorld } from "../src/walk/walk.ts";

const named = (name: string) => BRIDGES.find((b) => b.name === name)!;
/** A spot `u` metres along and `v` metres across the bridge. */
function spot({ at, turn }: (typeof BRIDGES)[number], u: number, v = 0): Spot {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return [at[0] + u * c - v * s, at[1] + u * s + v * c];
}

test("every bridge stands on the ground, and all together stay light enough for a phone", () => {
  let corners = 0;
  for (const bridge of BRIDGES) {
    const shape = sculpt(bridge);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    assert.ok(min.z > -0.05 && min.z < 0.05, `${bridge.name} starts at ${min.z}`);
    assert.ok(max.z > bridge.height_m + 0.9 && max.z < 12, `${bridge.name} ends at ${max.z}`);
    corners += shape.attributes.position.count;
  }
  assert.ok(corners / 3 < 260_000, `${corners / 3} triangles`);
});

test("decks start and end on the ground without a step", () => {
  for (const { size, name } of BRIDGES) {
    const reach = size.length / 2 + size.ramp;
    assert.ok(deckAt(size, reach) < 0.001, name);
    for (let x = -reach; x < reach; x += 0.05) assert.ok(Math.abs(deckAt(size, x + 0.05) - deckAt(size, x)) < 0.06, `${name} at ${x}`);
  }
});

test("openings and piers fit between the abutments", () => {
  for (const { size, look, name } of BRIDGES) {
    const spans = openings(size, look);
    assert.ok(spans[0][0] >= -size.length / 2 - 0.01 && spans.at(-1)![1] <= size.length / 2 + 0.01, name);
  }
});

test("a walker crosses each bridge, but not through its railing", () => {
  const { walls, posts } = monumentObstacles();
  const lake: Spot[] = [[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000], [-3000, -3000]];
  const world = new WalkWorld({ buildings: walls, water: [[lake]], trunks: posts, bridged: (at) => bridgeHeight(at) > 0, paths: [{ line: [[-2900, -2900], [2900, -2900], [2900, 2900]], width: 1 }] });
  for (const bridge of BRIDGES) {
    const { length, ramp, width } = bridge.size;
    for (let u = -length / 2 - ramp + 0.5; u < length / 2 + ramp - 0.5; u += 0.2) assert.ok(!world.blocked(spot(bridge, u)), `${bridge.name} at ${u}`);
    for (const side of [-1, 1]) assert.ok(world.blocked(spot(bridge, 0, side * (width / 2))), `${bridge.name} railing`);
  }
});

test("walkers climb onto a deck, and stay below when they pass underneath", () => {
  const steg = named("Rosa-Luxemburg-Steg");
  const start = steg.size.length / 2 + steg.size.ramp;
  let [height, from] = [0, null as Spot | null];
  for (let u = -start; u <= 0; u += 0.3) { const to = spot(steg, u); height = standOn(height, from, to); from = to; }
  assert.ok(Math.abs(height - steg.height_m) < 0.05, `${height}`);
  height = 0;
  for (let v = -12; v <= 12; v += 0.3) assert.equal(height = standOn(height, spot(steg, -18, v - 0.3), spot(steg, -18, v)), 0);
});

test("ways are cut where a span is open", () => {
  const lion = named("Löwenbrücke");
  const pieces = besideBridges([spot(lion, -40), spot(lion, 40)]);
  assert.equal(pieces.length, 2);
  for (const piece of pieces) for (const at of piece) assert.ok(!underBridge([at[0], at[1]]) || Math.hypot(at[0] - lion.at[0], at[1] - lion.at[1]) > 8);
  assert.deepEqual(besideBridges([[0, 3000], [10, 3000], [20, 3010]]), [[[0, 3000], [10, 3000], [20, 3010]]]);
});

test("the replaced blocks exist in the city model", () => {
  const { buildings } = JSON.parse(readFileSync(new URL("../public/data/buildings_3d.json", import.meta.url), "utf8"));
  const known = new Set(buildings.map(([id]: [string]) => id));
  for (const { name, replaces } of BRIDGES) for (const id of replaces) assert.ok(known.has(id), `${name}: ${id}`);
});

test("both ramps of a bridge face the sky, so that snow lies on them", () => {
  for (const bridge of BRIDGES) {
    const { size: { length, ramp, width }, look } = bridge;
    if (look.stairs) continue;
    const { position, normal } = sculpt({ ...bridge, at: [0, 0], turn: 0 }).attributes;
    const seen = new Set<number>();
    for (let i = 0; i < position.count; i += 3) {
      const corners = [0, 1, 2].map((k) => [position.getX(i + k), position.getY(i + k), position.getZ(i + k)]);
      const onRamp = corners.every(([x, y, z]) => Math.abs(x) >= length / 2 - 0.001 && Math.abs(x) <= length / 2 + ramp + 0.001
        && Math.abs(Math.abs(y) - width / 2) < 0.001 && Math.abs(z - deckAt(bridge.size, x)) < 0.001);
      if (!onRamp || new Set(corners.map(([, y]) => Math.sign(y))).size < 2) continue;
      if (!normal.getX(i) && !normal.getY(i) && !normal.getZ(i)) continue;   // a sliver without area is never drawn
      seen.add(Math.sign(corners[0][0]));
      assert.ok(normal.getZ(i) > 0, `${bridge.name} at ${corners[0][0]}`);
    }
    assert.equal(seen.size, 2, bridge.name);
  }
});
