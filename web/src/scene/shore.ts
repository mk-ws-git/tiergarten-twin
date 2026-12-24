/** Low earth banks and reeds along the ponds. Their height is illustrative: the terrain data does not show the water's edge. */
import * as THREE from "three";
import type { Area, Spot } from "../walk/walk.ts";
import { type Cover, grainPicture, HEAD, ink, LYING, PLANTS, SNOWFALL, surroundings } from "./cover.ts";
import type { GroundMap } from "./groundMap.ts";
import { grassModel } from "./treeModels.ts";

const HEIGHT = 0.28;
/** The bank from the water to the land: metres from the shore, and share of the height. */
const PROFILE: [number, number][] = [[-0.45, -0.2], [-0.15, 0.7], [0.3, 1], [1.1, 0.55], [2.2, 0]];
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

interface Stand { at: Spot; land: Spot; height: number }

/** The shores in steps of about 1.5 m, each step with the way to the land. Where two waters touch there is no shore. */
function shores(water: Area[], cover: Cover, ground: GroundMap): Stand[][] {
  const out: Stand[][] = [];
  for (const ring of water.flat()) {
    const points: Spot[] = [];
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
      for (let k = 0; k < count; k++) points.push([a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]);
    }
    const n = points.length;
    if (n < 6) continue;
    let run: Stand[] = [];
    const end = () => { if (run.length > 2) out.push(run); run = []; };
    for (let i = 0; i <= n; i++) {
      const [before, at, after] = [points[(i + n - 1) % n], points[i % n], points[(i + 1) % n]];
      const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      let land: Spot = [(after[1] - before[1]) / long, -(after[0] - before[0]) / long];
      const depth = (way: number) => cover.inland(at[0] + land[0] * way, at[1] + land[1] * way);
      const [one, other] = [depth(2), depth(-2)];
      if (one > 0) land = [-land[0], -land[1]];
      if (one > 0 === other > 0) { end(); continue; }
      const open = [0.8, 2.2].map((reach) => (ground.near("path", at[0] + land[0] * 1.2, at[1] + land[1] * 1.2, reach) ? 0 : 0.5));
      run.push({ at, land, height: HEIGHT * (open[0] + open[1]) * (0.75 + 0.5 * noise(Math.floor(i / 4))) });
    }
    end();
  }
  // The bank rises and falls gently towards paths and bridges
  for (const run of out) {
    const limit = (i: number, from: number) => { run[i].height = Math.min(run[i].height, (run[from]?.height ?? 0) + 0.06); };
    for (let i = 0; i < run.length; i++) limit(i, i - 1);
    for (let i = run.length - 1; i >= 0; i--) limit(i, i + 1);
  }
  return out;
}

function bankShape(runs: Stand[][]): THREE.BufferGeometry {
  const position: number[] = [];
  const away: number[] = [];
  const index: number[] = [];
  const across = PROFILE.length;
  for (const run of runs) {
    run.forEach(({ at, land, height }, i) => {
      const n = position.length / 3;
      for (const [out, up] of PROFILE) {
        position.push(at[0] + land[0] * out, at[1] + land[1] * out, height * up);
        away.push(height > 0.02 ? out : 9);
      }
      if (i === run.length - 1) return;
      if (Math.min(height, run[i + 1].height) < 0.03) return;
      for (let k = 0; k < across - 1; k++) index.push(n + k, n + k + 1, n + across + k, n + k + 1, n + across + k + 1, n + across + k);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("away", new THREE.Float32BufferAttribute(away, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Rings run both ways round, so make every face look up
  const normal = geometry.getAttribute("normal");
  for (let i = 0; i < normal.count; i++) if (normal.getZ(i) < 0) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return geometry;
}

const everything = { value: new THREE.Vector3(1, 1, 1) };

export function buildShore(water: Area[], cover: Cover, ground: GroundMap): THREE.Object3D[] {
  const runs = shores(water, cover, ground);
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surroundings, cover.uniforms, { grainMap: { value: grainPicture() }, shown: everything });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float away; varying float vAway; varying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position; vAway = away;");
    // The same lawn or woodland floor as around it, with wet earth towards the water
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}${LYING}\nvarying float vAway;`)
      .replace("#include <color_fragment>", `${PLANTS}
        vec3 earth = mix(${ink("#3a3122")}, ${ink("#5d5036")}, fine.b) * (0.5 + 0.7 * fine.a) * (0.6 + 0.8 * blade.a);
        diffuseColor.rgb = mix(earth, diffuseColor.rgb, smoothstep(-0.1, 0.7, vAway + (fine.r - 0.5) * 0.9));
        ${SNOWFALL}`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
  };
  const bank = new THREE.Mesh(bankShape(runs), material);
  bank.receiveShadow = true;
  bank.frustumCulled = false;

  const places = runs.flatMap((run, r) => run.flatMap(({ at, land, height }, i) => {
    // Reeds stand in groups, with open shore between them
    if (height < 0.15 || noise(Math.floor(i / 9) + r * 31) < 0.6) return [];
    return [0, 1, 2, 3].map((k) => {
      const [out, side] = [-0.75 + 0.9 * noise(i * 4 + k + r), 1.5 * noise(i * 7 + k * 3 + r)];
      return [at[0] + land[0] * out - land[1] * side, at[1] + land[1] * out + land[0] * side, noise(i * 5 + k)];
    });
  }));
  const { geometry, picture } = grassModel();
  const blades = new THREE.MeshLambertMaterial({ alphaMap: picture, alphaTest: 0.4, side: THREE.DoubleSide });
  blades.onBeforeCompile = (shader) => {
    shader.uniforms.season = surroundings.season;
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed *= 1.0 - smoothstep(90.0, 130.0, distance(instanceMatrix[3].xy, cameraPosition.xy));`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 season;")
      .replace("#include <alphamap_fragment>", `
        vec4 spray = texture2D(alphaMap, vAlphaMapUv);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${ink("#a08a58")}, 0.85 * season.y) * (0.35 + 0.8 * spray.r) * (0.5 + 0.6 * vAlphaMapUv.y);
        diffuseColor.a *= spray.g;`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
  };
  const reeds = new THREE.InstancedMesh(geometry, blades, places.length);
  const [matrix, turn, colour, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Color(), new THREE.Vector3(0, 0, 1)];
  places.forEach(([x, y, chance], i) => {
    turn.setFromAxisAngle(up, chance * 20);
    const wide = 0.55 + 0.4 * chance;
    reeds.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, y, 0), turn, new THREE.Vector3(wide, wide, 0.7 + 0.9 * noise(i))));
    reeds.setColorAt(i, colour.set("#6f8240").offsetHSL(0.03 * (chance - 0.5), 0, 0.08 * (noise(i + 0.5) - 0.5)));
  });
  reeds.receiveShadow = true;
  reeds.frustumCulled = false;
  return [bank, reeds];
}
