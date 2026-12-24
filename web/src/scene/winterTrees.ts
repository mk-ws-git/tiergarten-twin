/**
 * Trees without leaves. Every model grows limbs, branches and twigs from the same leaf masses as its summer crown.
 * Close trees are drawn as branches with sprays of twigs. The others are portraits of these models that turn to the viewer.
 */
import * as THREE from "three";
import { surroundings } from "./cover.ts";
import type { Form } from "./forms.ts";
import { canvas, dice, limbStart, masses, MODEL_HEIGHT, type Pen } from "./treeModels.ts";

const V = THREE.Vector3;
export interface Branch { points: THREE.Vector3[]; from: number; to: number; level: number }
export interface Skeleton { branches: Branch[]; sprays: { at: THREE.Vector3; way: THREE.Vector3; long: number }[] }

/** Limbs reach for the leaf masses, branches fork off to both sides, and sprays of twigs end them. */
export function skeleton(form: Form, seed: number, twig = 1.9): Skeleton {
  const random = dice(seed + 200);
  const branches: Branch[] = [];
  const sprays: Skeleton["sprays"] = [];
  const any = () => new V(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
  const pull = new V(0, 0, 0.3 * Math.min(1.4, form.rise) - 1.1 * form.hang);   // twigs reach for the light or hang
  const spray = (at: THREE.Vector3, way: THREE.Vector3, long: number) =>
    sprays.push({ at: at.clone(), way: way.clone().addScaledVector(pull, 0.5).normalize(), long: long * (0.8 + 0.4 * random()) });
  const grow = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, level: number) => {
    const bend = from.clone().addScaledVector(way, long * 0.5).addScaledVector(any(), long * 0.09);
    const end = from.clone().addScaledVector(way, long).addScaledVector(pull, long * 0.28).addScaledVector(any(), long * 0.08);
    branches.push({ points: [from, bend, end], from: thick, to: thick * 0.45, level });
    const on = end.clone().sub(bend).normalize();
    spray(end, on, twig);
    if (level === 3) return;
    for (const [k, share] of [0.45, 0.8].entries()) {
      const start = share < 0.5 ? from.clone().lerp(bend, share * 2) : bend.clone().lerp(end, share * 2 - 1);
      const side = new V().crossVectors(way, any()).normalize();
      grow(start, on.clone().multiplyScalar(0.75).add(side).normalize(), long * (0.62 - 0.12 * k), thick * 0.5, 3);
    }
  };
  for (const { at, size } of masses(form, dice(seed))) {
    const reach = Math.hypot(at.x, at.y);
    const start = limbStart(form, at);
    // Real limbs change their direction at every fork
    const line = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(at, 0.5).add(new V(0, 0, 0.1 * reach * (1 - form.rise))), at);
    const points = [0, 0.25, 0.5, 0.75, 1].map((t) => line.getPoint(t).addScaledVector(any(), t > 0 ? (0.04 + 0.1 * form.wild) * size : 0));
    const thick = 0.045 + 0.011 * reach + 0.02 * size;
    branches.push({ points, from: thick, to: thick * 0.4, level: 1 });
    for (const [k, share] of [0.42, 0.62, 0.82, 1].entries()) {
      const n = Math.min(3, Math.floor(share * 4));
      const from = points[n].clone().lerp(points[n + 1], share * 4 - n);
      const along = points[n + 1].clone().sub(points[n]).normalize();
      const side = new V().crossVectors(along, any()).normalize().multiplyScalar(k === 3 ? 0.35 : 1);
      grow(from, along.multiplyScalar(0.8).add(side).normalize(), size * (1 - 0.1 * k) * (0.75 + 0.4 * random()), thick * (0.62 - 0.1 * k), 2);
    }
  }
  return { branches, sprays };
}

/** Limbs and branches as tapered tubes. */
export function branchModel({ branches }: Skeleton): THREE.BufferGeometry {
  const [position, normal, uv, tone, index]: number[][] = [[], [], [], [], []];
  for (const { points, from, to, level } of branches) {
    const sides = level === 1 ? 5 : 3;
    const shade = [0.85, 0.62, 0.5][level - 1];   // young bark is darker
    const first = position.length / 3;
    points.forEach((middle, ring) => {
      const along = points[Math.min(points.length - 1, ring + 1)].clone().sub(points[Math.max(0, ring - 1)]).normalize();
      const a = new V(-along.y, along.x, 0.001).normalize();
      const b = new V().crossVectors(along, a);
      const radius = from + ((to - from) * ring) / (points.length - 1);
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * 2 * Math.PI;
        const out = a.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle));
        normal.push(out.x, out.y, out.z);
        position.push(middle.x + out.x * radius, middle.y + out.y * radius, middle.z + out.z * radius);
        uv.push(k / sides, ring);
        tone.push(shade, shade, shade);
        if (ring < points.length - 1 && k < sides) {
          const n = first + ring * (sides + 1) + k;
          index.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1);
        }
      }
    });
  }
  return build({ position: [position, 3], normal: [normal, 3], uv: [uv, 2], color: [tone, 3] }, index);
}

/** A flat square for every spray, its twigs starting at the end of the branch. */
export function sprayModel({ sprays }: Skeleton, seed: number, share: number): THREE.BufferGeometry {
  const random = dice(seed + 300);
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  for (const { at, way, long } of sprays) {
    if (random() > share) continue;
    const right = new V().crossVectors(way, new V(random() - 0.5, random() - 0.5, random() - 0.5)).normalize().multiplyScalar(long * 0.5);
    const first = position.length / 3;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      const p = at.clone().addScaledVector(right, a).addScaledVector(way, (b - 0.03) * long);
      position.push(p.x, p.y, Math.max(0.3, p.z));
      const out = new V(p.x, p.y, (p.z - MODEL_HEIGHT * 0.5) * 0.8).normalize().add(new V(0, 0, 0.35)).normalize();
      normal.push(out.x, out.y, out.z);
      uv.push((a + 1) / 2, b);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return build({ position: [position, 3], normal: [normal, 3], uv: [uv, 2] }, index);
}

function build(attributes: Record<string, [number[], number]>, index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const [name, [values, size]] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  geometry.setIndex(index);
  return geometry;
}

const SIDE = 256;
let sprayPen: Pen | undefined;
/** A spray of twigs that grows up from the middle of the lower edge, white on nothing. */
function sprayDrawing(): HTMLCanvasElement {
  if (sprayPen) return sprayPen.canvas;
  const random = dice(5);
  const pen = sprayPen = canvas(SIDE, SIDE);
  pen.strokeStyle = "#fff";
  pen.lineCap = "round";
  const twig = (x: number, y: number, angle: number, long: number, thick: number) => {
    let [u, v, way] = [x, y, angle];
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      way += (random() - 0.5) * 0.35;
      const [p, q] = [u + (Math.sin(way) * long) / steps, v - (Math.cos(way) * long) / steps];
      pen.lineWidth = Math.max(0.9, thick * (1 - (0.6 * i) / steps));
      pen.beginPath();
      pen.moveTo(u, v);
      pen.lineTo(p, q);
      pen.stroke();
      [u, v] = [p, q];
      if (long > 26) twig(u, v, way + (i % 2 ? 1 : -1) * (0.45 + 0.4 * random()), long * (0.52 - 0.06 * i), thick * 0.55);
    }
  };
  twig(SIDE / 2, SIDE, 0, SIDE * 0.86, 4.5);
  return pen.canvas;
}

/** How much of each pixel twigs cover. One channel is enough. */
const coverage = (pen: Pen): Uint8Array => {
  const { width, height } = pen.canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[(height - 1 - y) * width + x] = data[(y * width + x) * 4 + 3];
  return out;
};
const finish = <T extends THREE.DataTexture | THREE.DataArrayTexture>(texture: T): T => {
  Object.assign(texture, { format: THREE.RedFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return texture;
};

export function sprayPicture(): THREE.DataTexture {
  return finish(new THREE.DataTexture(coverage(sprayDrawing().getContext("2d")!), SIDE, SIDE, THREE.RedFormat));
}

/** A portrait shows this much more than the crown's width and the tree's height, because twigs reach past them. */
const MARGIN = { wide: 1.3, tall: 1.06 };

/** The side view of a bare tree without its trunk. */
function portrait(form: Form, { branches, sprays }: Skeleton, width: number, height: number): Uint8Array {
  const pen = canvas(width, height);
  const [wide, tall] = [MODEL_HEIGHT * form.aspect * MARGIN.wide, MODEL_HEIGHT * MARGIN.tall];
  const [sx, sy] = [width / wide, height / tall];
  const place = ({ x, z }: THREE.Vector3): [number, number] => [width / 2 + x * sx, height - z * sy];
  pen.strokeStyle = "#fff";
  pen.lineCap = pen.lineJoin = "round";
  for (const { points, from, to } of branches) {
    for (let i = 1; i < points.length; i++) {
      const thick = from + ((to - from) * (i - 0.5)) / (points.length - 1);
      pen.lineWidth = Math.max(0.35, 2 * thick * sy);
      pen.beginPath();
      pen.moveTo(...place(points[i - 1]));
      pen.lineTo(...place(points[i]));
      pen.stroke();
    }
  }
  pen.globalAlpha = 0.8;
  const twigs = sprayDrawing();
  for (const { at, way, long } of sprays) {
    // Seen from the side, a spray that points at the viewer looks short
    const flat = Math.max(0.35, Math.hypot(way.x, way.z));
    pen.save();
    pen.translate(...place(at));
    pen.scale(sx, sy);
    pen.rotate(Math.atan2(way.x, way.z));
    pen.drawImage(twigs, -long * 0.4, -long * flat, long * 0.8, long * flat);
    pen.restore();
  }
  return coverage(pen);
}

/**
 * How far the viewer is above the trees, 0 on foot. From there one looks through many crowns at once, and their fine
 * twigs would add up to a haze that hides the ground. So twigs fade with height, and limbs and trunks stay.
 */
export const ABOVE = "smoothstep(20.0, 70.0, eye.z)";

const turned = `
  attribute vec4 spot; attribute vec3 look; attribute vec3 tint;
  uniform vec3 eye, sunWay;
  varying vec3 vSheet; varying float vStrength, vAbove;
  // The sheet stands on the trunk's foot and turns to whoever looks at it
  void stand(vec3 way, out vec3 at, out vec3 out2) {
    vec3 flat2 = normalize(vec3(way.xy, 0.0));
    float rise = clamp(way.z / length(way), 0.0, 1.0), level = sqrt(1.0 - rise * rise);
    vec3 right = vec3(-flat2.y, flat2.x, 0.0) * sign(look.z);
    vec3 up = vec3(0.0, 0.0, level) - flat2 * rise;
    float side = position.x;
    at = vec3(spot.xy, 0.0) + right * side * spot.z + up * position.y * (spot.w * level + spot.z * rise);
    out2 = normalize(right * side * 1.6 + flat2 * 0.6 + vec3(0.0, 0.0, position.y));
    vSheet = vec3(side + 0.5, position.y, look.x);
    vStrength = look.y;
    vAbove = ${ABOVE};
  }`;

/** All bare trees that are not close, drawn at once from the farthest to the nearest. */
export class BareTrees {
  readonly mesh: THREE.Mesh;
  private data: Record<"spot" | "look" | "tint", THREE.InstancedBufferAttribute>;
  private count = 0;

  constructor(forms: { form: Form; skeletons: Skeleton[] }[], most: number, phone: boolean) {
    const [width, height] = phone ? [160, 240] : [256, 384];
    const pages = forms.flatMap(({ form, skeletons }) => skeletons.map((s) => portrait(form, s, width, height)));
    const all = new Uint8Array(width * height * pages.length);
    pages.forEach((page, i) => all.set(page, i * width * height));
    const sheets = { value: finish(new THREE.DataArrayTexture(all, width, height, pages.length)) };

    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage);
    this.data = { spot: attribute(4), look: attribute(3), tint: attribute(3) };
    for (const [name, values] of Object.entries(this.data)) geometry.setAttribute(name, values);

    const uniforms = { ...surroundings, sheets };
    const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${turned}\nvarying vec3 vTint;`)
        .replace("#include <beginnormal_vertex>", "vec3 placed, objectNormal;\nstand(eye - vec3(spot.xy, spot.w * 0.5), placed, objectNormal);\nvTint = tint;")
        .replace("#include <begin_vertex>", "vec3 transformed = placed;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform highp sampler2DArray sheets; uniform vec2 snow; varying vec3 vSheet, vTint; varying float vStrength, vAbove;")
        .replace("#include <color_fragment>", `
          float held = texture(sheets, vSheet).r;
          float limbs = 0.22 * held + 0.75 * smoothstep(0.3, 0.95, held);
          // The light falls on the top of the crown, which sets one tree off from the next
          vec3 bark = vTint * mix(1.0, 0.7 + 0.9 * vSheet.y, vAbove);
          diffuseColor = vec4(mix(bark, vec3(0.85, 0.88, 0.93), 0.6 * snow.y), mix(min(1.0, held * 1.15), limbs, vAbove) * vStrength);
          if (diffuseColor.a < 0.02) discard;`)
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
    };
    this.mesh = new THREE.Mesh(geometry, material);
    const shadow = new THREE.MeshDepthMaterial();
    shadow.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${turned}`)
        .replace("#include <begin_vertex>", "vec3 transformed, unused;\nstand(vec3(sunWay.xy, 0.0), transformed, unused);");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform highp sampler2DArray sheets; varying vec3 vSheet; varying float vStrength;")
        .replace("#include <map_fragment>", "if (texture(sheets, vSheet).r * vStrength < 0.42) discard;");
    };
    this.mesh.customDepthMaterial = shadow;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  clear(): void { this.count = 0; }

  /** `page` counts the models of all forms, in the order given to the constructor. */
  put(tree: { x: number; y: number; height: number; width: number }, page: number, share: number, mirrored: boolean, tint: THREE.Color): void {
    const n = this.count++;
    this.data.spot.setXYZW(n, tree.x, tree.y, tree.width * MARGIN.wide, tree.height * MARGIN.tall);
    this.data.look.setXYZ(n, page, 1 - 0.6 * share, mirrored ? -1 : 1);
    this.data.tint.setXYZ(n, tint.r, tint.g, tint.b);
  }

  done(): void {
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const data of Object.values(this.data)) {
      data.clearUpdateRanges();
      data.addUpdateRange(0, this.count * data.itemSize);
      data.needsUpdate = true;
    }
  }
}
