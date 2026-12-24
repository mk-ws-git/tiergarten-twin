import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { BRIDGES } from "../src/scene/bridges.ts";
import { GERMAN } from "../src/i18n/german.ts";
import { fixed, number, setLanguage, t } from "../src/i18n/language.ts";
import { MONUMENTS } from "../src/scene/monuments.ts";
import { treeName, treeNameInText } from "../src/i18n/names.ts";
import { LOST, SIGNS } from "../src/analysis/risk.ts";
import { GROUND } from "../src/analysis/since1953.ts";
import { WISHES } from "../src/walk/walks.ts";

const data = (file: string) => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
const holes = (text: string) => [...new Set(text.match(/\{\w+\}|<\/?\w+>/g))].sort();
const lacking = (texts: Iterable<string>) => [...new Set(texts)].filter((text) => !(text in GERMAN));

test("every text in the interface has a German version", () => {
  const texts: string[] = [];
  for (const file of readdirSync(new URL("../src", import.meta.url), { recursive: true, encoding: "utf8" }).filter((name) => /\.tsx?$/.test(name) && !name.endsWith("language.ts"))) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
    for (const [, text] of source.matchAll(/\bt\(("(?:[^"\\]|\\.)*")/g)) texts.push(JSON.parse(text).trim());
  }
  assert.ok(texts.length > 400);
  assert.deepEqual(lacking(texts), []);
});

test("a German text keeps the values and links of the English one", () => {
  for (const [english, german] of Object.entries(GERMAN)) assert.deepEqual(holes(german), holes(english), english);
});

test("texts from the data files have a German version", () => {
  const labels = ["meta.json", "access.json", "tree_benefits.json"]
    .flatMap((file) => [...JSON.stringify(data(file)).matchAll(/"label":"([^"]+)"/g)].map(([, label]) => label));
  assert.ok(labels.length > 30);
  const { periods } = data("history/history.json") as { periods: Record<"title" | "kind" | "note", string>[] };
  const { plants, gardens } = data("flower_beds.json") as { plants: Record<string, { name: string }>; gardens: Record<string, { note: string }> };
  const { places, sources } = data("places.json") as { places: { name: string; named: boolean; history: { fact: { text: string } | null; seen: [number, string][] } }[]; sources: Record<string, { name: string }> };
  const { features: lamps } = data("lamps.json") as { features: { properties: Record<"kind" | "power" | "state", string> }[] };
  const { habitats } = data("wildlife.json") as { habitats: Record<string, { orders: { name: string }[] }> };
  const { photos, todays } = data("photos/photos.json") as { photos: Record<"title" | "date" | "shows" | "changed" | "how", string>[]; todays: Record<string, { date: string; note: string }> };
  assert.deepEqual(lacking([
    ...photos.flatMap(({ title, date, shows, changed, how }) => [title, shows, changed, how, ...(/[a-z]/.test(date) ? [date] : [])]),
    ...Object.values(todays).flatMap(({ date, note }) => [date, note]),
    ...Object.values(habitats).flatMap(({ orders }) => orders.map((order) => order.name)),
    ...[...SIGNS, ...LOST].map((c) => c.label), ...Object.values(GROUND).flatMap(({ label, long }) => [label, long]),
    ...lamps.flatMap(({ properties: { kind, power, state } }) => [kind, power, state].filter(Boolean)),
    ...Object.values(WISHES).flatMap((wish) => [wish, wish.toLowerCase()]),
    ...places.flatMap(({ name, named, history }) => [...(named ? [] : [name]), ...(history.fact ? [history.fact.text] : []), ...history.seen.map(([, text]) => text)]),
    ...Object.values(sources).map((source) => source.name),
    ...labels, data("drought.json").rain_attribution,
    ...periods.flatMap((period) => [period.title, period.kind, period.note]),
    ...Object.values(plants).map((plant) => plant.name), ...Object.values(gardens).map((garden) => garden.note),
    ...[...MONUMENTS, ...BRIDGES].map((built) => String(built.basis)),
    ...MONUMENTS.map((built) => built.name).filter((name) => /Memorial|Gate/.test(name)),
  ]), []);
});

test("the chosen language decides texts, numbers and tree names", () => {
  setLanguage("de");
  try {
    assert.equal(t(" Close "), " Schließen ");
    assert.equal(t("{n}%", { n: 12.5 }), "12,5\u00a0%");
    assert.equal(t("no such text"), "no such text");
    assert.equal(number.format(13689), "13.689");
    assert.equal(fixed(1234.5, 1), "1234,5");
    assert.equal(treeNameInText("Quercus robur"), "Stieleiche");
    const { genera } = data("tree_kinds.json") as { genera: { genus: string; species: { species: string }[] }[] };
    assert.deepEqual(genera.flatMap((g) => [g.genus, ...g.species.map((s) => s.species)]).filter((kind) => treeName(kind) === kind && kind !== "Ginkgo"), []);
  } finally {
    setLanguage("en");
  }
  assert.equal(t("{n}%", { n: 12.5 }), "12.5%");
  assert.equal(treeNameInText("Quercus"), "oak");
});
