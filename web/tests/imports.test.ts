import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

test("every import names the file ending", () => {
  // The tests need it, and Mac and Windows disks ignore case, so "./Rain" would load rain.ts there and the map would not build.
  const files = readdirSync(new URL("../src", import.meta.url), { recursive: true, encoding: "utf8" }).filter((name) => /\.tsx?$/.test(name));
  assert.ok(files.length > 100);
  const unclear = files.flatMap((file) =>
    [...readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").matchAll(/(?:from |import\(|import )"(\.[^"]+)"/g)]
      .filter(([, path]) => !/\.(tsx?|css)$/.test(path))
      .map(([, path]) => `${file}: ${path}`));
  assert.deepEqual(unclear, []);
});
