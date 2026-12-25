import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type BuildingFile, KINDS, layOutWalls, unsqueeze } from "../src/scene/walls.ts";

const file: BuildingFile = JSON.parse(readFileSync(new URL("../public/data/city_model.json", import.meta.url), "utf8"));

test("a gabled wall knows its width and where the eaves are", () => {
  // 10 m wide, eaves at 6 m, ridge at 9 m; the corners in steps of 10 cm
  const corners = [[0, 0], [100, 0], [100, 60], [50, 90], [0, 60]].flatMap(([x, z]) => [x, 0, z, 7]);
  const { walls, index } = layOutWalls(Int32Array.from(corners), Int32Array.from([0, 1, 2, 0, 2, 4, 4, 2, 3]), new Set());
  assert.equal(index.length, 9);
  assert.deepEqual([...walls.slice(1, 4)], [100, 60, 0]);
});

test("packed numbers come back, also negative and large ones", () => {
  // squeeze(np.array([[1, -2], [-300, 70000], [5, 0]])) in the pipeline
  assert.deepEqual([...unsqueeze("AlliA+TfAAICACIiAAAAAAICAAAAAAAA", 2)], [1, -2, -300, 70000, 5, 0]);
});

test("no triangle of the city model gets lost, and buildings drawn by hand leave", () => {
  const [vertices, triangles] = [unsqueeze(file.vertices, 4), unsqueeze(file.triangles, 1)];
  assert.equal(layOutWalls(vertices, triangles, new Set()).index.length, triangles.length);
  const { corners } = layOutWalls(vertices, triangles, new Set([5]));
  for (let i = 3; i < corners.length; i += 4) assert.notEqual(corners[i], 5);
});

test("garages and memorials under trees are no longer as high as the trees", () => {
  const memorial = file.buildings.find(([id]) => id === "DEBE01YYK0002PJQ")!;
  assert.ok(memorial[1] <= 3 && memorial[6] === 1);
  for (const [id, , , kind] of file.buildings) {
    assert.ok(KINDS.includes(kind), id);
  }
});
