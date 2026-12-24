import assert from "node:assert/strict";
import { test } from "node:test";
import { laneMarks } from "../src/scene/roadMarks.ts";
import type { Spot } from "../src/walk/walk.ts";

const road = (width: number, ...line: Spot[]) => ({ line, width });

test("large roads get dashes between their lanes, small ones none", () => {
  const marks = laneMarks([road(13, [0, 0], [90, 0])]);
  assert.deepEqual([...new Set(marks.map(([a]) => a[1]))], [-3.25, 0, 3.25]);
  assert.equal(laneMarks([road(7, [0, 0], [90, 0])]).length, 0);
});

test("no dash lies on a crossing road", () => {
  const marks = laneMarks([road(9, [0, 0], [90, 0]), road(7, [45, -40], [45, 40])]);
  assert.ok(marks.length > 0);
  assert.ok(marks.every(([a, b]) => b[0] < 41.5 || a[0] > 48.5));
});

test("the dashes go on where one road continues the other", () => {
  const cut = laneMarks([road(9, [0, 0], [45, 0]), road(9, [45, 0], [90, 0])]);
  assert.ok(cut.some(([, b]) => b[0] > 37 && b[0] <= 45));
});
