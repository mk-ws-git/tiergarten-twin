import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GROUP_IDS, type SightingsFile, findSpecies, yearRange, ALL_TIME } from "../src/sightings/sightings.ts";
import { axisTop, countKinds, listed, overviewOf, rowsOf, searchKinds, speciesOf, tally } from "../src/sightings/speciesHistory.ts";

const file: SightingsFile = JSON.parse(readFileSync(new URL("../public/data/sightings.json", import.meta.url), "utf8"));

test("only names of a species count as one", () => {
  assert.equal(speciesOf("Corvus"), null);
  assert.equal(speciesOf("Anas platyrhynchos f. domesticus"), "Anas platyrhynchos");
  assert.equal(speciesOf("Platanus × hispanica"), "Platanus × hispanica");
});

test("years, months and kinds each add up to the confirmed sightings", () => {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  for (const id of GROUP_IDS) {
    const all = overviewOf(file, id);
    assert.equal(all.sightings, file.stats.groups[id].sightings);
    assert.equal(sum(all.years.map((y) => y.sightings)), all.sightings);
    assert.equal(sum(all.months), all.sightings);
    assert.equal(sum(all.kinds.map((k) => k.sightings)), all.sightings);
    assert.equal(new Set(all.kinds.map((k) => k.species).filter(Boolean)).size, all.species);
    all.years.forEach((y, n) => assert.equal(y.year, all.years[0].year + n));
    for (const k of all.kinds) assert.equal(sum(k.perYear), k.sightings);
  }
});

test("one kind alone gives the same numbers as its line in the list", () => {
  const duck = findSpecies(file, "Mandarin Duck")!;
  const alone = overviewOf(file, "birds", duck);
  const line = overviewOf(file, "birds").kinds.find((k) => k.index === duck)!;
  assert.equal(alone.sightings, line.sightings);
  assert.equal(file.sightings[alone.rows[0]][3], line.first);
  assert.equal(alone.species, 1);
});

test("the list can be searched in German and sorted by first report", () => {
  const { kinds } = overviewOf(file, "birds");
  assert.deepEqual(listed(kinds, "most", "mandarinen").map((k) => k.en), ["Mandarin Duck"]);
  const dates = listed(kinds, "first", "").map((k) => k.first);
  assert.deepEqual(dates, [...dates].sort());
});

test("a time range keeps both of its days, and the yearly parts add up to the whole", () => {
  const day = file.sightings.find((row) => !row[11] && file.species[row[2]][3] === GROUP_IDS.indexOf("birds"))![3];
  assert.ok(overviewOf(file, "birds", null, { from: day, until: day }).sightings >= 1);
  const all = tally(file, ALL_TIME);
  GROUP_IDS.forEach((id, n) => {
    const { years, sightings, species } = overviewOf(file, id);
    assert.deepEqual(all.groups[n], { sightings, species });
    for (const y of years) assert.equal(tally(file, yearRange(String(y.year))).groups[n].sightings, y.sightings);
  });
  assert.equal(all.unconfirmed, file.stats.unconfirmed.sightings);
  assert.equal(overviewOf(file, "birds", null, { from: "2020-01-01", until: "2019-01-01" }).sightings, 0);
});

test("the axis ends on a round number", () => {
  assert.deepEqual([1, 2, 5, 11, 475, 1000].map(axisTop), [2, 2, 6, 20, 600, 1000]);
});

test("a search finds kinds by any of their names, and the map list agrees with the counts", () => {
  const kinds = countKinds(file, ALL_TIME, false);
  const first = (search: string) => file.species[searchKinds(file, kinds, search)[0].index][0];
  for (const search of ["mandarin", "Mandarinente", " aix gal"]) assert.equal(first(search), "Aix galericulata");
  assert.deepEqual(searchKinds(file, kinds, "xyzxyz"), []);
  assert.equal(kinds.reduce((sum, kind) => sum + kind.sightings, 0), file.stats.sightings);

  const year = yearRange("2025");
  for (const { index, sightings } of countKinds(file, year, true).slice(0, 20)) {
    const rows = rowsOf(file, index, year, true);
    assert.equal(rows.length, sightings);
    assert.deepEqual(rows, [...rows].sort((a, b) => b - a));
    assert.ok(rows.every((row) => file.sightings[row][3].startsWith("2025")));
  }
});
