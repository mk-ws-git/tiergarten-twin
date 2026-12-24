import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type HistoryData, limit, pan, start, zoom } from "../src/map/look.ts";

const size: [number, number] = [3300, 1600];
const phone = { width: 390, height: 500 };

test("the place under the finger stays there while zooming", () => {
  const look = { x: 1600, y: 800, scale: 0.5 };
  const at = { x: 100, y: 400 };
  const place = (l: typeof look) => l.x + (at.x - phone.width / 2) / l.scale;
  assert.ok(Math.abs(place(zoom(look, 1.7, at, phone)) - place(look)) < 1e-9);
});

test("the picture fills a phone at the start and cannot be pushed off the screen", () => {
  const look = start(phone, size);
  assert.equal(look.scale, phone.height / size[1]);
  const far = limit(pan(look, 99999, 99999), phone, size);
  assert.equal(far.x, phone.width / 2 / far.scale);
  assert.ok(limit({ ...look, scale: 0.001 }, phone, size).scale * size[0] >= phone.width - 1e-6);
});

test("every period has its picture, credit, licence and measured accuracy", () => {
  const folder = new URL("../public/data/history/", import.meta.url);
  const data: HistoryData = JSON.parse(readFileSync(new URL("history.json", folder), "utf8"));
  assert.deepEqual(data.size_m, size);
  for (const [i, p] of data.periods.entries()) {
    assert.deepEqual([...readFileSync(new URL(`${p.id}.jpg`, folder)).subarray(0, 2)], [0xff, 0xd8]);
    assert.ok(p.credit && p.licence && p.source.startsWith("https://"));
    assert.equal(p.accuracy === null, i === data.periods.length - 1);
  }
  assert.ok(data.today.paths.startsWith("M") && data.today.water.startsWith("M"));
});
