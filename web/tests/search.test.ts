import assert from "node:assert/strict";
import { test } from "node:test";
import { stopsNamed } from "../src/places/find.ts";
import { plain, rank } from "../src/data/search.ts";

const find = (search: string, names: string[]) => rank(names, (name) => [name], search);

test("umlauts can be typed in any usual way", () => {
  for (const typed of ["Löwenbrücke", "loewenbruecke", "lowenbrucke", "LÖWEN", "loewen-brücke"]) assert.deepEqual(find(typed, ["Rosenbrücke", "Löwenbrücke"]), ["Löwenbrücke"]);
  assert.equal(plain("Großer Weg"), plain("grosser weg"));
});

test("names with a word that starts with the text come first, and nothing typed finds nothing", () => {
  assert.deepEqual(find("eiche", ["Steineiche", "Eiche", "Rote Eiche", "Buche"]), ["Eiche", "Rote Eiche", "Steineiche"]);
  assert.deepEqual(find("  ", ["Eiche"]), []);
  assert.deepEqual(find("?", ["Eiche"]), []);
});

test("stations and bus stops are found by name, and a bus stop below its station only once", () => {
  const named = stopsNamed([
    { name: "Hansaplatz", kinds: ["subway"], at: [13.342, 52.518] }, { name: "Hansaplatz", kinds: ["bus"], at: [13.3416, 52.5181] },
    { name: "Bellevue", kinds: ["train"], at: [13.348, 52.52] }, { name: "Großer Stern", kinds: ["bus"], at: [13.3499, 52.5153] },
  ]);
  assert.deepEqual(named.map(({ place, what, also }) => [place.id, what, ...also]),
    [["station-hansaplatz", "Station", "U-Bahn"], ["station-bellevu", "Station", "S-Bahn"], ["stop-grosser-stern", "Bus stop"]]);
});
