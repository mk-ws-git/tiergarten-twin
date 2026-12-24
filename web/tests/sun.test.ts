import assert from "node:assert/strict";
import { test } from "node:test";
import { berlinTime, dayParts, fromBerlin, PARK, sunPosition } from "../src/live/sun.ts";

const highest = (date: string) => Math.max(...Array.from({ length: 288 }, (_, i) => sunPosition(fromBerlin(date, i * 5)).elevation));

test("at noon the sun is 90° minus latitude plus or minus the tilt of the Earth", () => {
  assert.ok(Math.abs(highest("2026-06-21") - (90 - PARK.lat + 23.44)) < 0.05);
  assert.ok(Math.abs(highest("2026-12-21") - (90 - PARK.lat - 23.44)) < 0.05);
});

test("at the equinox the sun rises in the east, stands south at noon and sets in the west", () => {
  const at = (minutes: number) => sunPosition(fromBerlin("2026-03-20", minutes));
  assert.ok(Math.abs(at(6 * 60 + 12).azimuth - 90) < 3 && Math.abs(at(6 * 60 + 12).elevation) < 2);
  assert.ok(Math.abs(at(12 * 60 + 14).azimuth - 180) < 1);
  assert.ok(Math.abs(at(18 * 60 + 18).azimuth - 270) < 3 && Math.abs(at(18 * 60 + 18).elevation) < 2);
});

test("Berlin clock times survive the trip there and back, in winter and summer", () => {
  for (const date of ["2026-01-15", "2026-03-29", "2026-07-15", "2026-10-25"]) {
    assert.deepEqual(berlinTime(fromBerlin(date, 13 * 60 + 5)), { date, minutes: 13 * 60 + 5 });
  }
  assert.equal(fromBerlin("2026-07-15", 720).toISOString(), "2026-07-15T10:00:00.000Z");
});

test("the parts of a day follow the sun, also in December", () => {
  for (const date of ["2026-06-21", "2026-12-21"]) {
    const { rise, morning, midday, evening, set } = dayParts(date);
    assert.ok(0 < rise && rise < morning && morning < midday && midday < evening && evening < set, date);
  }
  assert.ok(Math.abs(dayParts("2026-12-21").rise - (8 * 60 + 15)) <= 15);   // almanac: about 08:15 in Berlin
});
