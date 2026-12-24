import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { aimLikePhoto, fitBox, type PhotosFile, photoLight, photoPose, photosNear } from "../src/history/photos.ts";

const folder = new URL("../public/data/photos/", import.meta.url);
const file: PhotosFile = JSON.parse(readFileSync(new URL("photos.json", folder), "utf8"));
const photo = (id: string) => file.photos.find((p) => p.id === id)!;
const screen = { width: 1280, height: 900 };

/** Where a point of the scene appears, as shares of the photo's own width and height. */
function seen(id: string, at: THREE.Vector3): [number, number] {
  const box = fitBox(photo(id).size, { x: 40, y: 70, width: 900, height: 520 });
  const { x, y, heading, tilt, photo: view } = photoPose(photo(id), box);
  const camera = new THREE.PerspectiveCamera(60, screen.width / screen.height, 0.1, 9000);
  const rad = Math.PI / 180;
  camera.up.set(0, 0, 1);
  camera.position.set(x, y, view.camera.eye);
  camera.lookAt(x + Math.sin(heading * rad) * Math.cos(tilt * rad), y + Math.cos(heading * rad) * Math.cos(tilt * rad), view.camera.eye + Math.sin(tilt * rad));
  aimLikePhoto(camera, view, screen.width, screen.height);
  camera.updateMatrixWorld();
  const p = at.clone().project(camera);
  return [((p.x + 1) / 2 * screen.width - box.x) / box.width, ((1 - p.y) / 2 * screen.height - box.y) / box.height];
}

/** From the gate's own frame (pipeline/photos.yaml) to the scene. */
const atGate = (x: number, y: number, z: number) =>
  new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 0, 1), (95 * Math.PI) / 180).add(new THREE.Vector3(1617.85, 298.7, 0));

test("the 3D view shows a column of the gate where the photo of 1860 shows it", () => {
  const [across, down] = seen("y1860", atGate(15.25, 4.55, 0));
  assert.ok(Math.abs(across - 0.2) < 0.01 && Math.abs(down - 0.846) < 0.015, `${across}, ${down}`);
});

test("a photo keeps its shape inside its frame", () => {
  assert.deepEqual(fitBox([200, 100], { x: 10, y: 0, width: 100, height: 100 }), { x: 10, y: 25, width: 100, height: 50 });
});

test("every photo has its pictures, credit, licence and accuracy, oldest first", () => {
  const pictures = [...file.photos.flatMap(({ id }) => [id, `${id}_small`]), ...Object.keys(file.todays)];
  for (const name of pictures) assert.ok(existsSync(new URL(`${name}.jpg`, folder)), name);
  for (const p of [...file.photos, ...Object.values(file.todays)]) {
    assert.ok(p.author && p.source.startsWith("https://commons.wikimedia.org/"));
    assert.match(p.licence, /^(Public domain|CC0|CC BY(-SA)? \d)/);
  }
  assert.deepEqual(file.photos.map((p) => p.year), file.photos.map((p) => p.year).sort((a, b) => a - b));
  for (const p of file.photos) {
    assert.ok(p.within_m >= 1 && p.how.endsWith("."));
    assert.ok(!p.today || file.todays[p.today]);
    assert.ok(photoLight(p).elevation > 0);
  }
});

test("a place lists the photos taken in it or of it", () => {
  const { from: [lon, lat] } = photo("y1904");
  const zone = { type: "Polygon", coordinates: [[[lon - 1e-4, lat - 1e-4], [lon + 1e-4, lat - 1e-4], [lon + 1e-4, lat + 1e-4], [lon - 1e-4, lat + 1e-4], [lon - 1e-4, lat - 1e-4]]] };
  assert.deepEqual(photosNear(file, { zone } as never).map((p) => p.id), ["y1904"]);
});
