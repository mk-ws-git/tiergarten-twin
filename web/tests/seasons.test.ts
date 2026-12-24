import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMS, type FormId } from "../src/scene/forms.ts";
import { SEASONS, dateOfDay, dayOfYear, groundOn, leavesOn } from "../src/live/seasons.ts";

const forms = Object.keys(FORMS) as FormId[];

test("days are counted from 1 January, also in leap years", () => {
  assert.equal(dayOfYear("2026-01-01"), 1);
  assert.equal(dayOfYear("2026-12-31"), 365);
  assert.equal(dayOfYear("2028-12-31"), 366);
});

test("every tree is full and green in July; in winter only evergreens keep their leaves", () => {
  for (const form of forms) {
    for (const chance of [0, 1]) {
      const july = leavesOn(190, form, "", chance);
      assert.deepEqual([july.share, july.young, july.turned], [1, 0, 0], form);
      for (const day of [1, 60, 355]) assert.equal(leavesOn(day, form, "", chance).share, form === "pine" || form === "evergreen" ? 1 : 0, form);
    }
  }
  assert.equal(leavesOn(355, "conifer", "Tsuga").share, 1);
  assert.equal(leavesOn(355, "conifer", "Larix").share, 0);
});

test("species keep their order through the year", () => {
  assert.ok(leavesOn(114, "birch").share > leavesOn(114, "oak").share);
  assert.ok(leavesOn(285, "chestnut").turned > leavesOn(285, "oak").turned);
  assert.ok(leavesOn(290, "maple").turned > 0.3 && leavesOn(290, "maple").share > 0.5);
});

test("half of the leaves are coloured, and later down, on the recorded days", () => {
  assert.equal(leavesOn(294, "oak").turned, 0.5);
  assert.equal(leavesOn(310, "oak").share, 0.5);
  assert.equal(leavesOn(116, "oak").share, 0);
});

test("the ground changes without a jump at New Year", () => {
  assert.ok(Math.abs(groundOn(365).resting - groundOn(1).resting) < 0.01);
  assert.equal(groundOn(190).fallen, 0);
  assert.equal(groundOn(190).resting, 0);
});

test("a day of the year and its date agree, and each season looks like its name", () => {
  for (const year of [2026, 2028]) for (const day of [1, 59, 60, 125, 365]) assert.equal(dayOfYear(dateOfDay(year, day)), day);
  assert.equal(dateOfDay(2026, 357), "2026-12-23");
  const lime = (season: keyof typeof SEASONS) => leavesOn(SEASONS[season].day, "lime");
  assert.equal(lime("winter").share, 0);
  assert.ok(lime("spring").share > 0.5 && lime("spring").young > 0.3);
  assert.deepEqual([lime("summer").share, lime("summer").turned], [1, 0]);
  assert.ok(lime("autumn").turned > 0.5 && lime("autumn").share > 0.3);
});
