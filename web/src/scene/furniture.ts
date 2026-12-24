/** Benches, bins and boards for walking. They stand where OpenStreetMap records them; their design is illustrative. */
import type { FeatureCollection, Point } from "geojson";
import * as THREE from "three";
import { closest, type Spot } from "../walk/walk.ts";

type Furniture = FeatureCollection<Point, Record<string, string | number>>["features"];
type Part = [size: [number, number, number], at: [number, number, number], colour: string, lean?: number];

/** Boxes joined to one model. Sizes and places in metres; `lean` tips a part back. */
function boxes(parts: Part[]): THREE.BufferGeometry {
  const [position, normal, colours, index]: number[][] = [[], [], [], []];
  for (const [size, at, colour, lean = 0] of parts) {
    const box = new THREE.BoxGeometry(...size).rotateX(lean).translate(...at);
    const first = position.length / 3;
    position.push(...box.getAttribute("position").array);
    normal.push(...box.getAttribute("normal").array);
    const { r, g, b } = new THREE.Color(colour);
    for (let i = 0; i < 24; i++) colours.push(r, g, b);
    index.push(...[...box.getIndex()!.array].map((n) => n + first));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  return geometry;
}

const [WOOD, IRON] = ["#8a6a45", "#2d3530"];
/** Models that look to the north, which is +y. */
const MODELS: Record<string, Part[]> = {
  Bench: [
    ...[-0.14, 0, 0.14].map((y): Part => [[1.8, 0.11, 0.035], [0, y + 0.03, 0.45], WOOD]),
    ...[0.6, 0.76].map((z): Part => [[1.8, 0.03, 0.12], [0, -0.21 - (z - 0.6) * 0.25, z], WOOD, 0.24]),
    ...[-0.72, 0.72].flatMap((x): Part[] => [
      [[0.05, 0.05, 0.45], [x, 0.17, 0.22], IRON], [[0.05, 0.05, 0.88], [x, -0.2, 0.43], IRON, 0.12], [[0.05, 0.42, 0.04], [x, 0, 0.42], IRON],
    ]),
  ],
  "Waste basket": [[[0.36, 0.3, 0.6], [0, 0, 0.62], "#39463c"], [[0.4, 0.34, 0.05], [0, 0, 0.95], IRON], [[0.06, 0.06, 0.4], [0, 0, 0.2], IRON]],
  "Information board": [[[0.9, 0.05, 0.6], [0, 0, 1.35], "#d9d5c6"], [[0.98, 0.04, 0.68], [0, -0.03, 1.35], "#40533f"],
    [[0.07, 0.07, 1.7], [-0.45, -0.03, 0.85], IRON], [[0.07, 0.07, 1.7], [0.45, -0.03, 0.85], IRON]],
};

/** The closest point on a path, for the way a bench looks. */
function pathNear(at: Spot, paths: { line: Spot[]; width: number }[]): { on: Spot; away: number; width: number } | null {
  let best: { on: Spot; away: number; width: number } | null = null;
  for (const { line, width } of paths) {
    for (let i = 1; i < line.length; i++) {
      if (Math.abs(line[i][0] - at[0]) > 40 || Math.abs(line[i][1] - at[1]) > 40) continue;
      const on = closest(at, line[i - 1], line[i]);
      const away = Math.hypot(on[0] - at[0], on[1] - at[1]);
      if (!best || away < best.away) best = { on, away, width };
    }
  }
  return best;
}

/** Which way a bench faces is not recorded, so all of them look at the closest path. */
export function buildFurniture(furniture: Furniture, local: (lonLat: number[]) => THREE.Vector3, paths: { line: Spot[]; width: number }[]): THREE.InstancedMesh[] {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  return Object.entries(MODELS).map(([kind, parts]) => {
    const all = furniture.filter((f) => f.properties.kind === kind).map((f) => local(f.geometry.coordinates));
    const mesh = new THREE.InstancedMesh(boxes(parts), material, all.length);
    const [matrix, turn, up, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 1, 1)];
    all.forEach(({ x, y }, i) => {
      const near = pathNear([x, y], paths);
      let [dx, dy] = near ? [near.on[0] - x, near.on[1] - y] : [0, 1];
      const at = new THREE.Vector3(x, y, 0);
      if (near && near.away > 0.05 && near.away < near.width / 2 + 0.35) {
        // Drawn paths have a usual width, so a bench recorded at the edge may land on them: move it just beside
        const push = near.width / 2 + 0.35 - near.away;
        at.x -= (dx / near.away) * push;
        at.y -= (dy / near.away) * push;
      }
      if (Math.hypot(dx, dy) < 0.05) [dx, dy] = [0, 1];
      mesh.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(up, Math.atan2(-dx, dy)), one));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  });
}
