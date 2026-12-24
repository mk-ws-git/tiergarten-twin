import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LOST, type RiskStats, SIGNS } from "../src/analysis/risk.ts";
import { GROUND, type Ground, type SinceStats } from "../src/analysis/since1953.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const rows = (file: string): Record<string, number>[] => read(file).features.map((f: { properties: object }) => f.properties);

test("the hectares on the map add up to the figures in the panel", () => {
  const stats: RiskStats = read("risk.json");
  const hectares = rows("risk_areas.json");
  assert.equal(hectares.length, stats.hectares);
  assert.equal(hectares.filter((h) => h.signs >= 2 && h.shade === 1).length, stats.most);
  for (const h of hectares) {
    const signs = (["low", "age", "dry"] as const).filter((key) => h[`${key}_percent`] >= stats.from_percent[key]);
    assert.equal(h.signs, signs.length);
  }
  assert.equal(SIGNS[0].from, 0);
});

test("losing trees never adds shade, and small losses are left out", () => {
  const stats: RiskStats = read("risk.json");
  assert.ok(stats.after.path_percent < stats.before.path_percent && stats.after.benches < stats.before.benches);
  assert.ok(rows("risk_paths.json").every((p) => p.lost >= LOST[0].from && p.after < p.before));
  const benches = rows("risk_benches.json");
  assert.equal(benches.length, stats.benches);
  assert.ok(benches.every((b) => b.lost === b.before - b.after && b.lost >= stats.bench_from_hours));
});

test("the shade before the loss is the one the walking tool shows", () => {
  const { stats } = read("access.json");
  assert.equal((read("risk.json") as RiskStats).before.benches, stats.benches[0]);
});

test("every tree has one letter for the ground of 1953", () => {
  const stats: SinceStats = read("since_1953.json");
  assert.equal(stats.found.length, rows("trees.json").length);
  for (const key of Object.keys(GROUND) as Ground[]) assert.equal([...stats.found].filter((l) => l === key).length, stats.counts[key]);
});
