/**
 * Street and park lamps. Place, type and direction come from the city's lighting register, and from OpenStreetMap where
 * it has none. Heights are usual ones for the type, and every design is an illustration.
 * Model space: the post stands at 0, z points up, and the lamp looks towards +y, which is north before it is turned.
 */
import type { FeatureCollection, Point as At } from "geojson";
import * as THREE from "three";
import { bridgeHeight } from "./bridges.ts";
import { type Point, Sculptor } from "./sculpt.ts";

export type Lamps = FeatureCollection<At, Record<string, string | number>>;
type Design = "top" | "side" | "arm" | "twin" | "triple" | "quad" | "gas" | "gas_arm" | "axis";
interface Model { iron: THREE.BufferGeometry; glass: THREE.BufferGeometry; lights: Point[] }

const [IRON, GLASS] = [{ colour: "#2d3a33" }, { colour: "#ffffff" }];

/** Joins the parts of one lamp: posts and frames in `iron`, everything that shines in `glass`. */
class Builder {
  iron = new Sculptor();
  glass = new Sculptor();
  lights: Point[] = [];

  /** A tapered tube from one point to another. */
  rod(from: Point, to: Point, r0: number, r1 = r0, sides = 5, into = this.iron): void {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const tube = new THREE.CylinderGeometry(r1, r0, way.length(), sides, 1, r0 < 0.06 && into === this.iron).applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
    into.add(tube.translate(...a.add(b).multiplyScalar(0.5).toArray()), into === this.iron ? IRON : GLASS);
  }

  post(height: number, width: number): void {
    this.rod([0, 0, 0], [0, 0, 0.9], width * 1.5, width * 1.4, 7);
    this.rod([0, 0, 0.9], [0, 0, height], width, width * 0.6, 7);
  }

  /** A lantern on top: glass that widens upwards, below a flat hat. */
  lantern(height: number, sides: number): void {
    this.post(height - 0.55, 0.055);
    this.rod([0, 0, height - 0.55], [0, 0, height - 0.12], 0.12, 0.21, sides, this.glass);
    this.rod([0, 0, height - 0.12], [0, 0, height + 0.1], 0.27, 0.05, sides);
    this.lights.push([0, 0, height - 0.3]);
  }

  /** A flat street light on an arm that rises from the post towards `turn` (degrees from the front). */
  arm(height: number, reach: number, turn = 0): void {
    const [x, y] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
    this.rod([0, 0, height - 0.5], [x * reach * 0.7, y * reach * 0.7, height], 0.045, 0.035);
    const [from, to]: Point[] = [[x * reach * 0.6, y * reach * 0.6, height], [x * (reach + 0.35), y * (reach + 0.35), height + 0.03]];
    this.rod(from, to, 0.085, 0.07);
    const below = (p: Point): Point => [p[0], p[1], p[2] - 0.07];
    this.rod(below(from), below(to), 0.06, 0.05, 4, this.glass);
    this.lights.push([x * reach, y * reach, height - 0.1]);
  }

  finish(): Model {
    return { iron: this.iron.finish(), glass: this.glass.finish(), lights: this.lights };
  }
}

const DESIGNS: Record<Design, (b: Builder, height: number) => void> = {
  top: (b, h) => b.lantern(h, 8),
  gas: (b, h) => b.lantern(h, 6),
  side: (b, h) => { b.post(h, 0.065); b.arm(h, 0.35); },
  arm: (b, h) => { b.post(h - 0.45, 0.07); b.arm(h, h > 6 ? 1.6 : 0.9); },
  twin: (b, h) => { b.post(h - 0.45, 0.08); b.arm(h, 1.1); b.arm(h, 1.1, 180); },
  // The register's direction is that of the single, lower lamp, which looks at the footpath; two light the street
  triple: (b, h) => { b.post(h - 0.45, 0.09); b.arm(h, 1.6, 155); b.arm(h, 1.6, 205); b.arm(h / 2, 0.9); },
  quad: (b, h) => { b.post(h - 0.45, 0.09); for (const turn of [0, 90, 180, 270]) b.arm(h, 1.2, turn); },
  gas_arm: (b, h) => {
    b.post(h - 0.3, 0.06);
    b.rod([0, 0, h - 0.3], [0, 0.45, h], 0.03);
    b.rod([0, 0.45, h], [0, 0.8, h - 0.15], 0.03);
    b.rod([0, 0.8, h - 0.35], [0, 0.8, h - 0.12], 0.24, 0.06, 8);
    b.rod([0, 0.8, h - 0.6], [0, 0.8, h - 0.35], 0.07, 0.17, 8, b.glass);
    b.lights.push([0, 0.8, h - 0.5]);
  },
  // Two upright cylinders on a cross-bar. The aerial photo shows the bar along the street, 2.2 m from light to light
  axis: (b, h) => {
    b.post(h - 1.1, 0.1);
    b.rod([0, -1.1, h - 1.25], [0, 1.1, h - 1.25], 0.05);
    for (const y of [-1.1, 1.1]) {
      b.rod([0, y, h - 1.35], [0, y, h - 1.2], 0.1, 0.2, 8);
      b.rod([0, y, h - 1.2], [0, y, h - 0.1], 0.19, 0.19, 8, b.glass);
      b.rod([0, y, h - 0.1], [0, y, h], 0.23, 0.12, 8);
      b.lights.push([0, y, h - 0.6]);
    }
  },
};

/** Bridges with a design of their own have their lamps on the piers already. */
const OWN_LAMPS = ["Lutherbrücke", "Moltkebrücke"];

export class LampPosts {
  readonly group = new THREE.Group();
  /** Where walkers bump into a post. */
  readonly posts: { x: number; y: number; radius: number }[] = [];
  private lit = new THREE.MeshLambertMaterial({ color: 0xe9e6d8 });
  private glow = new THREE.PointsMaterial({ color: 0xffd9a0, size: 4, sizeAttenuation: false, transparent: true, depthWrite: false });
  private pools: THREE.InstancedMesh;
  /** Everything that is drawn only near the viewer. */
  private near: { places: THREE.Matrix4[]; meshes: THREE.InstancedMesh[] }[] = [];
  private bright = { value: 0 };

  /** `hidden` tells where a full post does not fit, such as under the railway. */
  constructor(lamps: Lamps, local: (lonLat: number[]) => THREE.Vector3, hidden: (spot: [number, number]) => boolean) {
    const [iron, dark] = [new THREE.MeshLambertMaterial({ color: IRON.colour }), new THREE.MeshLambertMaterial({ color: 0xb9bab0 })];
    const kinds = new Map<string, { design: Design; height: number; on: boolean; places: THREE.Matrix4[] }>();
    const [up, one] = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 1, 1)];
    for (const { geometry, properties: { design, height_m, turn, state, street } } of lamps.features) {
      const { x, y } = local(geometry.coordinates);
      if (hidden([x, y])) continue;
      const deck = bridgeHeight([x, y]);
      if (deck > 0 && OWN_LAMPS.includes(String(street))) continue;
      const on = state === "In use";
      const key = `${design} ${height_m} ${on}`;
      if (!kinds.has(key)) kinds.set(key, { design: design as Design, height: Number(height_m), on, places: [] });
      const way = new THREE.Quaternion().setFromAxisAngle(up, (-Number(turn) * Math.PI) / 180);
      kinds.get(key)!.places.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, deck), way, one));
      this.posts.push({ x, y, radius: 0.1 });
    }
    const lights: THREE.Vector3[] = [];
    const pools: THREE.Matrix4[] = [];
    for (const { design, height, on, places } of kinds.values()) {
      const builder = new Builder();
      DESIGNS[design](builder, height);
      const model = builder.finish();
      const meshes = ([[model.iron, iron], [model.glass, on ? this.lit : dark]] as const).map(([geometry, material]) => {
        const mesh = new THREE.InstancedMesh(geometry, material, places.length);
        mesh.castShadow = material === iron;
        mesh.frustumCulled = false;
        return mesh;
      });
      this.group.add(...meshes);
      this.near.push({ places, meshes });
      if (!on) continue;
      for (const place of places) {
        for (const at of model.lights) {
          const light = new THREE.Vector3(...at).applyMatrix4(place);
          lights.push(light);
          pools.push(new THREE.Matrix4().makeScale(1.8 * at[2], 1.8 * at[2], 1).setPosition(light.x, light.y, 0));
        }
      }
    }
    this.group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(lights), this.glow));
    // Points are squares, which shows close up
    this.glow.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
        "diffuseColor.a *= smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));\n#include <opaque_fragment>");
    };
    this.pools = this.buildPools(pools.length);
    this.near.push({ places: pools, meshes: [this.pools] });
    this.group.add(this.pools);
  }

  /** Light on the ground below each lamp. It is drawn right after the flat ground and before everything that stands on it. */
  private buildPools(count: number): THREE.InstancedMesh {
    const material = new THREE.ShaderMaterial({
      uniforms: { bright: this.bright }, depthTest: false, depthWrite: false,
      // The ground's own colour, multiplied by the light and added to it
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
      vertexShader: "varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float bright; varying vec2 vAt;
        void main() { float d = min(1.0, length(vAt)); gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * bright * pow(1.0 - d * d, 2.0), 1.0); }`,
    });
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16), material, count);
    mesh.renderOrder = -5;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  /** Draws the posts up to `reach` metres from the viewer. Their lights can be seen from anywhere. */
  arrange(eye: THREE.Vector3, reach: number): void {
    for (const { places, meshes } of this.near) {
      const close = places.filter(({ elements: e }) => Math.hypot(e[12] - eye.x, e[13] - eye.y) < reach);
      for (const mesh of meshes) {
        close.forEach((place, i) => mesh.setMatrixAt(i, place));
        mesh.count = close.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** On foot the lights have a true size and shine on the ground. From above they stay visible dots, and the map draws the shine. */
  setWalking(walking: boolean): void {
    this.glow.sizeAttenuation = walking;
    this.glow.size = walking ? 0.55 : 4;
    this.glow.needsUpdate = true;
    this.pools.visible = walking;
  }

  /** How dark it is, 0 to 1. */
  setNight(night: number): void {
    this.glow.opacity = night;
    this.lit.emissive.set("#ffd9a0").multiplyScalar(0.9 * night);
    this.bright.value = 1.6 * night;
  }
}
