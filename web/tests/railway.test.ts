import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { GERMAN } from "../src/i18n/german.ts";
import { archAt, Axis, describe, Railway, type RailwayFile, type TrackFile } from "../src/scene/railway.ts";
import type { Spot } from "../src/walk/walk.ts";
import { inside } from "../src/walk/walk.ts";

const load = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), "utf8"));
const file: RailwayFile = load("railway");
const { tracks }: TrackFile = load("rail_tracks");
const place = load("scene").placement;
const local = ([lon, lat]: number[]): Spot => {   // the same way round as scene.ts, without its matrix
  const sin = Math.sin((lat * Math.PI) / 180);
  const [u, v] = [lon / 360 + 0.5 - place.origin[0], 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) - place.origin[1]];
  const [a, b, c, d] = [place.east[0], place.north[0], place.east[1], place.north[1]];
  return [(u * d - b * v) / (a * d - b * c), (a * v - c * u) / (a * d - b * c)];
};
const lines = tracks.map(({ use, line }) => ({ use, line: line.map(local) }));
const railway = new Railway(file, lines);
const { axis } = railway;

test("an arch springs from zero and is highest in the middle", () => {
  assert.ok(Math.abs(archAt(4, 4, 2.5)) < 1e-9);
  assert.equal(archAt(0, 4, 2.5), 2.5);
});

test("a place on the axis is found again", () => {
  for (const place of [12, 1655, 2805, 4400, 5900]) for (const offset of [-5, 0, 9]) {
    const [x, y] = axis.at(place, offset, 0);
    const found = axis.find([x, y]);
    assert.ok(Math.abs(found.place - place) < 0.6 && Math.abs(found.offset - offset) < 0.2, `${place} ${offset}`);
  }
});

test("the four tracks lie on the deck, climb gently and run side by side", () => {
  assert.deepEqual(tracks.map((t) => t.use), ["sbahn", "sbahn", "mainline", "mainline"]);
  lines.forEach(({ line }, i) => line.forEach((spot, k) => {
    if (k % 7) return;
    const { place, offset } = axis.find(spot);
    assert.ok(offset > axis.low(place) + 1 && offset < axis.high(place) - 1, `${tracks[i].id} at ${place}`);
    assert.ok(Math.abs(tracks[i].line[k][2] - axis.rail(place)) < 0.1);
  }));
  for (const { line } of tracks) for (let k = 1; k < line.length; k++) assert.ok(Math.abs(line[k][2] - line[k - 1][2]) < 0.15);
});

test("the space that trains need stays free of columns and halls", () => {
  const { position } = railway.solid.finish().attributes;
  const deck = lines.map(({ line }) => line.map((p) => axis.find(p)));
  const near = (place: number, offset: number) => deck.some((track) => {
    const i = track.findIndex((t) => t.place >= place);
    return i > 0 && Math.abs(track[i].offset - offset) < 1.5;
  });
  for (let i = 0; i < position.count; i += 3) {
    const spot: Spot = [position.getX(i), position.getY(i)];
    const { place, offset } = axis.find(spot);
    const up = position.getZ(i) - axis.rail(place);
    if (up > 1.1 && up < 4.4 && place > 5 && place < axis.length - 5) assert.ok(!near(place, offset), `something ${up.toFixed(1)} m above the rail at ${place}`);
  }
});

test("nothing hangs below the ground or stays unnumbered", () => {
  for (const faces of [railway.solid, railway.glass]) {
    const { position } = faces.finish().attributes;
    for (let i = 0; i < position.count * 3; i++) assert.ok(Number.isFinite(position.array[i]));
    for (let i = 0; i < position.count; i++) assert.ok(position.getZ(i) >= 0);
  }
});

test("streets run through under the bridges and arches stop a walker", () => {
  const stopped = (place: number) => { const [x, y] = axis.at(place, 2, 0); return railway.walls.some((area) => inside([x, y], area)); };
  for (const name of ["Straße des 17. Juni", "Altonaer Straße", "Bartningallee"]) {
    const gap = file.openings.find((o) => o.name === name)!;
    assert.ok(!stopped((gap.from + gap.to) / 2), name);
    assert.ok(stopped(gap.to + 20), `east of ${name}`);
  }
});

test("each block that is left out exists in the city model", () => {
  const known = new Set(load("buildings_3d").buildings.map((b: unknown[]) => b[0]));
  assert.ok(file.replaces.length > 30);
  for (const id of file.replaces) assert.ok(known.has(id), id);
});

test("viaduct, bridge and station can be told apart", () => {
  const hall = railway.partAt(2810, axis.rail(2810) + 8);
  assert.equal(railway.parts[hall].name, "Bellevue station");
  assert.equal(railway.parts[railway.partAt(2810, 2)].kind, "viaduct");
  assert.equal(railway.parts[railway.partAt(3000, 5)].name, "Eisenbahnbrücke Bellevue");
  assert.ok(Number(describe(railway.parts[hall], axis).height_m) > 15);
});

test("the railway stays light enough for a phone", () => assert.ok(railway.solid.triangles + railway.glass.triangles < 180_000));

test("what the panel tells about a part has a German version", () => {
  for (const kind of ["viaduct", "bridge", "station"] as const) assert.ok(describe({ name: "", kind, from: 0, to: 10, height: 5 }, axis).basis in GERMAN);
});
