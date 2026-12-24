import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { easyMetres, type Network, PACES, ask, bandsFor, doorStarts, edgeMinutes, standAt, walkFrom } from "../src/analysis/access.ts";

const published: Network = JSON.parse(readFileSync(new URL("../public/data/access.json", import.meta.url), "utf8"));

const LNG = 111320 * Math.cos((52.514 * Math.PI) / 180), LAT = 111320;
const at = (x: number, y: number) => [13.35 + x / LNG, 52.514 + y / LAT];
/** Entrance 0 to node 1: 100 m of gravel straight on, or 200 m of paving round by node 2. Then 50 m of steps to node 3. */
const small = {
  nodes: 4,
  edges: [
    [0, 1, 100, 2, 1, "gravel", 0, 1, [...at(0, 0), ...at(100, 0)]],
    [0, 2, 100, 0, 1, "paved", 0, 1, [...at(0, 0), ...at(50, 86.6)]],
    [2, 1, 100, 1, 4, "paved", 0, 1, [...at(50, 86.6), ...at(100, 0)]],
    [1, 3, 50, 3, -1, "paved", 1, 1, [...at(100, 0), ...at(150, 0)]],
  ],
  doors: [{ at: at(0, 0), nodes: [0] }],
  benches: [
    { at: at(102, 0), edge: 3, along: 2, off: 1, shaded: "0", state: 2 },
    { at: at(75, 43.3), edge: 2, along: 50, off: 3, shaded: "1", state: 0 },
  ],
  stats: {},
} as unknown as Network;

test("the shortest walk is found, and paved ways only make it longer or impossible", () => {
  assert.deepEqual([...walkFrom(small, doorStarts(small)).metres], [0, 100, 100, 150]);
  assert.deepEqual([...walkFrom(small, doorStarts(small), easyMetres).metres], [0, 200, 100, Infinity]);
  const minutes = edgeMinutes({ net: small, pace: "usual", easyOnly: true, start: null });
  assert.equal(minutes[0], Infinity);
  assert.ok(Math.abs(minutes[1] - 50 / PACES.usual.speed) < 1e-9);
});

test("a spot knows its entrance, its route and the nearest shaded bench", () => {
  const stand = standAt(small, at(95, -4) as [number, number])!;
  assert.equal(stand.edge, 0);
  assert.ok(Math.abs(stand.along - 95) < 0.2 && Math.abs(stand.off - 4) < 0.1);
  const answer = ask(small, stand);
  assert.ok(Math.abs(answer.entrance!.metres - 95) < 0.2);
  assert.deepEqual(answer.entrance!.route[0], at(0, 0));
  assert.deepEqual(answer.entrance!.route.at(-1), stand.at);
  assert.equal(answer.easyEntrance, null);   // it lies on gravel
  assert.ok(Math.abs(answer.shadedBench!.metres - (5 + 50 + 3)) < 0.3);   // not the nearer one in the sun
  assert.equal(standAt(small, at(0, -500) as [number, number]), null);
});

test("two places on the same piece of way are joined directly", () => {
  const stand = standAt(small, at(70, 52) as [number, number])!;
  assert.equal(stand.edge, 2);
  assert.ok(ask(small, stand).shadedBench!.metres < 20);
});

test("the published network agrees with the figures of the pipeline", () => {
  const { stats, edges, nodes, benches, doors } = published;
  assert.ok(edges.every(([a, b, m]) => a < nodes && b < nodes && m > 0));
  assert.equal(doors.length, stats.entrances);
  const minutes = edgeMinutes({ net: published, pace: "usual", easyOnly: false, start: null });
  assert.ok(minutes.every(Number.isFinite));
  const farthest = Math.max(...minutes.filter((_, i) => edges[i][7] === 1)) * PACES.usual.speed;
  assert.ok(Math.abs(farthest - stats.farthest_m) < 1);
  assert.equal(benches.length, 460);
  const [first, last] = stats.hot_hours;
  const shady = benches.filter((b) => !b.shaded.slice(first - stats.from_hour, last - stats.from_hour + 1).includes("0"));
  assert.equal(shady.length, stats.benches[0]);
  assert.ok(bandsFor(false).at(-1)! < farthest / PACES.usual.speed);   // the last class is not empty
});

test("a route on the published network is as long as it says", () => {
  for (const place of [[13.3578, 52.5136], [13.3424, 52.5131], [13.3703, 52.5144]] as [number, number][]) {
    const { entrance } = ask(published, standAt(published, place, 100)!);
    const line = entrance!.route;
    let drawn = 0;
    for (let i = 1; i < line.length; i++) drawn += Math.hypot((line[i][0] - line[i - 1][0]) * LNG, (line[i][1] - line[i - 1][1]) * LAT);
    assert.ok(Math.abs(drawn - entrance!.metres) < 0.02 * entrance!.metres + 5, `${drawn} against ${entrance!.metres}`);
  }
});
