import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GROUP_IDS, type SightingsFile, countOf, findSpecies, licenceUrl, plainName, sightingAt, toPoints } from "../src/sightings/sightings.ts";

const file: SightingsFile = JSON.parse(readFileSync(new URL("../public/data/sightings.json", import.meta.url), "utf8"));

test("every row unpacks to a complete, credited sighting", () => {
  assert.equal(file.sightings.length, file.stats.sightings + file.stats.unconfirmed.sightings);
  file.sightings.forEach((_, i) => {
    const s = sightingAt(file, i);
    assert.ok(s.scientific && s.group && s.licence.startsWith("CC"));
    assert.match(s.date, /^\d{4}(-\d\d){0,2}$/);
    assert.ok(s.observer || s.licence === "CC0", `no name for ${s.page}`);
    assert.ok(s.accuracy === null || s.accuracy <= file.stats.accuracy_m);
    if (s.photo) assert.match(s.photo.url, /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/medium\.\w+$/);
  });
});

test("rows are in order of date, so the newest sighting of a spot comes first", () => {
  const dates = file.sightings.map((row) => row[3]);
  assert.deepEqual(dates, [...dates].sort());
});

test("the counts beside the groups are those on the map", () => {
  const groups = toPoints(file).features.filter((f) => !f.properties!.unconfirmed).map((f) => f.properties!.group);
  for (const id of GROUP_IDS) assert.equal(groups.filter((g) => g === id).length, file.stats.groups[id].sightings);
});

test("a species is found by its English, German or Latin name", () => {
  const duck = findSpecies(file, "Mandarin Duck (Aix galericulata)");
  assert.ok(duck !== null && countOf(file, duck, false) > 100);
  for (const name of ["mandarin duck", " Mandarinente", "Aix galericulata"]) assert.equal(findSpecies(file, name), duck);
  assert.equal(findSpecies(file, "Mandarin"), null);
  assert.equal(findSpecies(file, ""), null);
});

test("licences link to their text", () => {
  assert.equal(licenceUrl("CC BY-NC"), "https://creativecommons.org/licenses/by-nc/4.0/");
  assert.equal(licenceUrl("CC0"), "https://creativecommons.org/publicdomain/zero/1.0/");
});

test("names show without emojis, and nothing else of them changes", () => {
  assert.equal(plainName("Hobby\u{1F4F8}mit\u2764\uFE0Fzur Natur"), "Hobby mit zur Natur");
  assert.equal(plainName("Jürgen O'Neill-Šik 2"), "Jürgen O'Neill-Šik 2");
  assert.equal(plainName("\u{1F98A}"), "\u{1F98A}");   // nothing would be left to credit
  const changed = file.people.filter((name) => plainName(name) !== name.replace(/\s+/g, " ").trim());
  assert.ok(changed.length < 5, changed.join(", "));
});
