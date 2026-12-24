import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Network, reachable } from "../src/analysis/habitats.ts";
import { type SightingsFile, daysApart, inRange } from "../src/sightings/sightings.ts";
import { type WildSeasons, type Wildlife, acrossGap, groupsWith, inSeason, nextToStart, phaseOn, roughly } from "../src/sightings/wildlife.ts";

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const seasons = read<WildSeasons>("wild_seasons.json"), wildlife = read<Wildlife>("wildlife.json"), file = read<SightingsFile>("sightings.json");

test("the date filter takes two weeks on both sides, in every year and across the new year", () => {
  const around = { from: "", until: "", around: 1 };
  assert.equal(daysApart(360, 5), 11);
  for (const date of ["2019-12-25", "2026-01-15"]) assert.ok(inRange(around, date), date);
  for (const date of ["2019-12-10", "2026-01-17", "2026-07-01"]) assert.ok(!inRange(around, date), date);
  assert.ok(!inRange({ ...around, from: "2024-01-01" }, "2019-12-25"));
});

test("a season has a start, a middle and an end, also through the new year", () => {
  const summer = { from: 107, until: 181, records: 1 }, winter = { from: 300, until: 70, records: 1 };
  assert.deepEqual([90, 95, 107, 140, 181, 200].map((day) => phaseOn(summer, day)), ["off", "start", "start", "on", "end", "off"]);
  assert.deepEqual([200, 300, 360, 10, 70, 100].map((day) => phaseOn(winter, day)), ["off", "start", "on", "on", "end", "off"]);
});

test("the Nightingale arrives in April and is gone in winter", () => {
  const named = (day: number) => inSeason(seasons.birds, day).map(({ name }) => name);
  assert.equal(inSeason(seasons.birds, 107).find(({ name }) => name === "Luscinia megarhynchos")?.phase, "start");
  assert.ok(!named(15).includes("Luscinia megarhynchos"));
  assert.ok(named(15).includes("Spinus spinus"));
  assert.ok(nextToStart(seasons.birds, 15));
  assert.equal(roughly(107), "mid-April");
});

test("every species named in the results is among the sightings", () => {
  const known = new Set(file.species.map(([name]) => name));
  for (const name of [...Object.keys(seasons.birds), ...Object.keys(seasons.plants), ...Object.values(wildlife.habitats).flatMap((h) => h.species.map((s) => s.name))]) assert.ok(known.has(name), name);
});

test("a gap knows who was seen on its two sides", () => {
  const network: Network = { patches: read("habitat_ponds.json"), lines: read("habitat_ponds_lines.json") };
  const reached = reachable(network, 100);
  const { species } = wildlife.habitats.ponds;
  const duck = species.find((s) => s.name === "Aix galericulata")!;
  assert.ok(groupsWith(duck, reached) > 1 && groupsWith(duck, reached) <= reached.groups.length);
  network.lines.features.forEach(({ properties }, i) => {
    if (reached.link[i]) return;
    const { both, one } = acrossGap(species, reached, properties);
    assert.ok(both.every((s) => !one.includes(s) && s.moves !== "rooted"));
  });
});
