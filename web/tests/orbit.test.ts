import assert from "node:assert/strict";
import { test } from "node:test";
import { swing } from "../src/map/swing.ts";

test("a drag turns sideways, tilts up and down, and stops at the limits", () => {
  const from = { bearing: 10, pitch: 60 };
  assert.ok(swing(from, 20, 0, 82).bearing > 10);
  assert.ok(swing(from, 0, -20, 82).pitch > 60);
  assert.equal(swing(from, 0, -900, 82).pitch, 82);
  assert.equal(swing(from, 0, 900, 82).pitch, 0);
});
