/**
 * Bus stops in 3D: the usual sign, and a glass shelter where OpenStreetMap records one. Their design is illustrative.
 * Models look towards the road, which is +y.
 */
import type { FeatureCollection, Point } from "geojson";
import * as THREE from "three";
import { type Paint, Sculptor } from "./sculpt.ts";

export type BusStops = FeatureCollection<Point, Record<string, string | number>>;

const STEEL: Paint = { colour: "#6d7376" }, YELLOW: Paint = { colour: "#f6d21c" }, GREEN: Paint = { colour: "#11733a" }, WHITE: Paint = { colour: "#eceee9" };

/** Post, timetable and the round sign with its H, which faces both ways along the road. */
function sign(): THREE.BufferGeometry {
  const s = new Sculptor();
  s.slab(0.035, 0.035, 0, 2.95, STEEL);
  s.block([-0.03, 0.06, 1.15], [0.03, 0.46, 1.75], WHITE);
  const disc = (radius: number, thick: number, paint: Paint) => s.add(new THREE.CylinderGeometry(radius, radius, thick, 24).rotateZ(Math.PI / 2).translate(0, 0.3, 2.7), paint);
  disc(0.27, 0.03, GREEN);
  disc(0.225, 0.04, YELLOW);
  for (const y of [0.22, 0.38]) s.block([-0.026, y - 0.025, 2.57], [0.026, y + 0.025, 2.83], GREEN);
  s.block([-0.026, 0.22, 2.675], [0.026, 0.38, 2.725], GREEN);
  return s.finishColoured();
}

/** A shelter behind the post, 4 m long, open towards the road. */
function shelter(): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const [frame, glass] = [new Sculptor(), new Sculptor()];
  const [x0, x1, back, front] = [0.8, 4.8, -1.75, -0.35];
  frame.block([x0 - 0.1, back - 0.1, 2.42], [x1 + 0.1, front + 0.15, 2.52], STEEL);
  for (const x of [x0, (x0 + x1) / 2, x1]) frame.block([x - 0.04, back - 0.04, 0], [x + 0.04, back + 0.04, 2.42], STEEL);
  for (const x of [x0, x1]) frame.block([x - 0.04, front - 0.04, 0], [x + 0.04, front + 0.04, 2.42], STEEL);
  frame.block([x0 + 0.5, back + 0.12, 0.44], [x1 - 0.9, back + 0.5, 0.49], { colour: "#8a6a45" });
  for (const x of [x0 + 0.8, x1 - 1.2]) frame.block([x - 0.03, back + 0.2, 0], [x + 0.03, back + 0.4, 0.44], STEEL);
  const pane: Paint = { colour: "#ffffff" };
  glass.block([x0, back - 0.01, 0.2], [x1, back + 0.01, 2.3], pane);
  for (const x of [x0, x1]) glass.block([x - 0.01, back, 0.2], [x + 0.01, front - 0.3, 2.3], pane);
  return { frame: frame.finishColoured(), glass: glass.finish() };
}

export function buildBusStops({ features }: BusStops, local: (lonLat: number[]) => THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const clear = new THREE.MeshLambertMaterial({ color: 0xc9dde0, transparent: true, opacity: 0.32, depthWrite: false });
  const { frame, glass } = shelter();
  const sheltered = features.filter((f) => f.properties.shelter === "yes");
  const [matrix, up, one] = [new THREE.Matrix4(), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 1, 1)];
  for (const [model, material, stops] of [[sign(), solid, features], [frame, solid, sheltered], [glass, clear, sheltered]] as const) {
    const mesh = new THREE.InstancedMesh(model, material, stops.length);
    stops.forEach(({ geometry, properties }, i) => {
      // `turn` is a compass direction, clockwise from north
      const turn = new THREE.Quaternion().setFromAxisAngle(up, (-Number(properties.turn) * Math.PI) / 180);
      mesh.setMatrixAt(i, matrix.compose(local(geometry.coordinates), turn, one));
    });
    mesh.castShadow = material === solid;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}
