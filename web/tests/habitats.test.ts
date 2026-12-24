import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HABITATS, type HabitatId, LONGEST, type Network, reachable } from "../src/analysis/habitats.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const network = (id: string): Network => ({ patches: read(`habitat_${id}.json`), lines: read(`habitat_${id}_lines.json`) });

test("a longer reach joins patches, a barrier never does", () => {
  const patch = (n: number, in_park_m2: number, in_park = true) => ({ type: "Feature", geometry: null, properties: { n, in_park, in_park_m2 } });
  const line = (a: number, b: number, metres: number, blocked = false) => ({ type: "Feature", geometry: null, properties: { a, b, metres, blocked } });
  const small = {
    patches: { type: "FeatureCollection", features: [patch(0, 100), patch(1, 900), patch(2, 0, false), patch(3, 50)] },
    lines: { type: "FeatureCollection", features: [line(0, 2, 20), line(2, 1, 30), line(1, 3, 5, true)] },
  } as unknown as Network;
  assert.deepEqual(reachable(small, 20).groups.map((g) => g.m2), [900, 100, 50]);
  const all = reachable(small, 30);
  assert.deepEqual(all.groups, [{ m2: 1000, patches: 3 }, { m2: 50, patches: 1 }]);
  assert.deepEqual(all.group, [0, 0, 0, 1]);
  assert.deepEqual(all.link, [true, true, false]);
});

test("the map and the pipeline agree on groups and shares", () => {
  const { kinds } = read("habitat_stats.json");
  assert.deepEqual(Object.keys(kinds).sort(), Object.keys(HABITATS).sort());
  for (const [id, kind] of Object.entries(kinds) as [HabitatId, { reach_m: number; tried: { reach_m: number; groups: number; largest_percent: number }[] }][]) {
    assert.equal(HABITATS[id].reach, kind.reach_m);
    const own = network(id);
    own.patches.features.forEach((f, i) => assert.equal(f.properties.n, i));
    for (const { reach_m, groups, largest_percent } of kind.tried) {
      assert.ok(reach_m <= LONGEST);
      const found = reachable(own, reach_m).groups;
      assert.equal(found.length, groups, `${id} at ${reach_m} m`);
      const total = found.reduce((sum, g) => sum + g.m2, 0);
      assert.ok(Math.abs((100 * found[0].m2) / total - largest_percent) < 0.2, `${id} at ${reach_m} m`);
    }
  }
});
