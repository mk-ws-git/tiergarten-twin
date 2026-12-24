import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { PlaceFacts } from "../src/places/placeFacts.ts";
import { type WalkEdge, type WalkNet, endsOf, stopsBy, walkTo, busStopId, stopId } from "../src/walk/walks.ts";

// From node 0 to node 3: straight over steps in the sun, or round by node 1 (paved) or node 2 (gravel in full shade)
const way = (a: number, b: number, metres: number, kind: number, steps: 0 | 1, shade: number): WalkEdge =>
  [a, b, metres, kind, 1, "paved", steps, 1, [13.35 + a / 1000, 52.51, 13.35 + b / 1000, 52.51], shade];
const small: WalkNet = {
  nodes: 5, hot_hours: [11, 17], slope_limits: [3, 6],
  edges: [way(4, 0, 100, 0, 0, -1), way(0, 3, 100, 3, 1, 0), way(0, 1, 75, 0, 0, 20), way(1, 3, 75, 0, 0, 20), way(0, 2, 90, 2, 0, 100), way(2, 3, 90, 2, 0, 100)],
  stops: [{ name: "Stop", kinds: ["bus"], at: [13.354, 52.51], starts: [{ edge: 0, along: 40, off: 5 }] }],
};

test("each wish finds its own way", () => {
  const [short, gentle, shaded] = (["short", "gentle", "shaded"] as const).map((wish) => walkTo(small, small.stops[0], [3], wish)!);
  assert.deepEqual([short.metres, gentle.metres, shaded.metres], [165, 215, 245]);   // 5 to the way, 60 to the junction, then on
  assert.deepEqual([short.steps, gentle.steps, shaded.steps], [1, 0, 0]);
  assert.deepEqual([short.shaded, gentle.shaded, shaded.shaded], [0, 20, 100]);
  assert.equal(Math.round(gentle.easy), 100);
  assert.equal(short.park_m, 100);   // the first piece lies outside, where shade is not known
  assert.deepEqual(short.route.at(-1), [13.353, 52.51]);
  assert.ok(Math.abs(short.route[0][0] - 13.3524) < 1e-9, "it begins at the stop");
});

test("stops are sorted by the real walk", () => {
  assert.equal(stopsBy(small, [3])[0].metres, 165);
  assert.deepEqual(stopsBy({ ...small, edges: small.edges.slice(0, 1) }, [3]), []);
});

test("every pond and garden can be reached from every stop, and no walk is shorter than the shortest", () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
  const net: WalkNet = read("walks.json");
  for (const place of read("places.json").places as PlaceFacts[]) {
    const ends = endsOf(net, place), near = stopsBy(net, ends);
    assert.equal(near.length, net.stops.length, place.name);
    const { stop, metres } = near[0];
    const [short, gentle, shaded] = (["short", "gentle", "shaded"] as const).map((wish) => walkTo(net, stop, ends, wish)!);
    assert.ok(Math.abs(short.metres - metres) < 0.5, place.name);
    assert.ok(gentle.metres >= short.metres - 0.5 && shaded.metres >= short.metres - 0.5, place.name);
    assert.ok(gentle.steps <= short.steps && (shaded.shaded ?? 0) <= 100, place.name);
  }
});

test("every bus stop on the map that has walks is found by its name", () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
  const net: WalkNet = read("walks.json");
  const ids = net.stops.map(stopId);
  assert.equal(new Set(ids).size, ids.length);
  const names: string[] = read("bus_stops.json").features.flatMap(({ properties }: { properties: { name?: string } }) => properties.name ?? []);
  for (const name of names) { const id = busStopId(name); assert.ok(id === null || ids.includes(id), name); }
});
