/** Draws the planted beds: earth, plants around the viewer and clipped yews. All pictures are made here, nothing is downloaded. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groundOn } from "../live/seasons.ts";
import { LYING, grainPicture, surroundings } from "./cover.ts";
import { type Bed, type FlowerFile, type FlowerForm, type Place, bedHolds, plantOn, planted, readBeds, setPlants } from "./flowers.ts";
import { leafMaterial } from "./forest.ts";

type Pen = CanvasRenderingContext2D;
type Random = () => number;
const TAU = 2 * Math.PI;

/** Leaves on one canvas, petals on another: red is the shade, green says that something is there. */
interface Pens { leaf: Pen; petal: Pen; random: Random }
const LEAF = (shade: number) => `rgb(${Math.round(255 * shade)},255,0)`;
const EYE = "rgb(20,255,0)";   // petals this dark are the yellow middle of a flower

/** A pointed leaf or petal from (x, y), `angle` measured from straight up. */
function blade(pen: Pen, x: number, y: number, angle: number, length: number, width: number, shade: number, widest = 0.5) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.fillStyle = LEAF(shade);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(width, -length * widest * 0.6, width, -length * (widest + 0.3), 0, -length);
  pen.bezierCurveTo(-width, -length * (widest + 0.3), -width, -length * widest * 0.6, 0, 0);
  pen.fill();
  pen.restore();
}
function dot(pen: Pen, x: number, y: number, r: number, shade: number, flat = 1) {
  pen.fillStyle = shade < 0.1 ? EYE : LEAF(shade);
  pen.beginPath();
  pen.ellipse(x, y, r, r * flat, 0, 0, TAU);
  pen.fill();
}
function stem(pen: Pen, x: number, y: number, tipX: number, tipY: number, width: number) {
  pen.strokeStyle = LEAF(0.3);   // dark, so that stems stay when a shrub drops its leaves
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(x, y);
  pen.quadraticCurveTo(x, (y + tipY) / 2, tipX, tipY);
  pen.stroke();
}

/** One flower or flower head of radius r. `top` is the view from above. */
type Head = (pens: Pens, x: number, y: number, r: number, top: boolean) => void;
const star = (petals: number, width: number, eye: number): Head => ({ petal, random }, x, y, r, top) => {
  petal.save();
  petal.translate(x, y);
  petal.scale(1, top ? 1 : 0.72);
  const turn = random() * TAU;
  for (let i = 0; i < petals; i++) blade(petal, 0, 0, turn + (i / petals) * TAU, r, r * width, 0.62 + 0.36 * random(), 0.7);
  dot(petal, 0, 0, r * eye, 0.05);
  petal.restore();
};
const cluster = (dots: number, size: number, flat: number): Head => ({ petal, random }, x, y, r, top) => {
  for (let i = 0; i < dots; i++) {
    const [turn, out] = [random() * TAU, Math.sqrt(random()) * r];
    dot(petal, x + Math.cos(turn) * out, y + Math.sin(turn) * out * (top ? 1 : flat), r * size, 0.5 + 0.5 * random());
  }
};
/** Small flowers along the upper part of a stalk. */
const candle = (thick: number, long: number): Head => (pens, x, y, r, top) => {
  if (top) { cluster(9, 0.35, 1)(pens, x, y, r * thick * 1.6, true); return; }
  for (let t = 0; t < 1; t += 0.09) {
    const wide = r * thick * (1 - 0.75 * t);
    for (let k = 0; k < 3; k++) dot(pens.petal, x + (pens.random() * 2 - 1) * wide, y + r * long * (0.9 - t), r * thick * 0.42 * (1.1 - 0.6 * t), 0.5 + 0.5 * pens.random());
  }
};
const rose: Head = ({ petal, random }, x, y, r) => {
  for (const [out, count, shade] of [[0.55, 6, 0.95], [0.32, 5, 0.8], [0.12, 3, 0.62]]) {
    const turn = random() * TAU;
    for (let i = 0; i < count; i++) dot(petal, x + Math.cos(turn + (i / count) * TAU) * out * r, y + Math.sin(turn + (i / count) * TAU) * out * r * 0.9, r * (0.5 - 0.15 * (1 - out)), shade - 0.12 * random());
  }
  dot(petal, x, y, r * 0.14, 0.45);
};
const HEADS: Record<string, Head> = {
  rose, daisy: star(13, 0.16, 0.26), simple: star(5, 0.42, 0.13), six: star(6, 0.32, 0.34),
  umbel: cluster(80, 0.085, 0.3), ball: cluster(60, 0.13, 0.95), truss: cluster(26, 0.26, 0.8),
  spike: candle(0.42, 2.4), candle: candle(0.7, 3),
  tulip: ({ petal }, x, y, r, top) => {
    if (top) for (let i = 0; i < 6; i++) blade(petal, x, y, (i / 6) * TAU, r, r * 0.45, i % 2 ? 0.95 : 0.7, 0.6);
    else for (const [turn, shade] of [[-0.35, 0.72], [0.35, 0.78], [0, 0.96]]) blade(petal, x, y + r, turn, r * 2.1, r * 0.75, shade, 0.4);
  },
  iris: ({ petal }, x, y, r) => {
    for (const [turn, shade] of [[-0.4, 0.98], [0.4, 0.9], [0, 1]]) blade(petal, x, y, turn, r * 1.2, r * 0.55, shade, 0.6);
    for (const [turn, shade] of [[-2.2, 0.66], [2.2, 0.7], [3.1, 0.6]]) blade(petal, x, y, turn, r * 1.15, r * 0.55, shade, 0.7);
    dot(petal, x, y, r * 0.16, 0.05);
  },
};

interface Drawing {
  /** Shape of the leaves, how many there are, and how high they reach. */
  leaves: "bush" | "blades" | "straps" | "broad"; count: number; high: number;
  head: keyof typeof HEADS; heads: number; size: number; from: number; to: number; spread: number;
  /** Width of the whole plant against its height. */
  wide: number;
}
const DRAWINGS: Record<FlowerForm, Drawing> = {
  rose: { leaves: "bush", count: 150, high: 0.86, head: "rose", heads: 13, size: 15, from: 0.45, to: 0.93, spread: 0.36, wide: 0.75 },
  iris: { leaves: "straps", count: 13, high: 0.68, head: "iris", heads: 4, size: 20, from: 0.7, to: 0.88, spread: 0.24, wide: 0.6 },
  spike: { leaves: "bush", count: 90, high: 0.55, head: "spike", heads: 14, size: 15, from: 0.62, to: 0.88, spread: 0.38, wide: 0.95 },
  daisy: { leaves: "bush", count: 110, high: 0.78, head: "daisy", heads: 14, size: 14, from: 0.6, to: 0.94, spread: 0.38, wide: 0.7 },
  umbel: { leaves: "bush", count: 100, high: 0.78, head: "umbel", heads: 8, size: 24, from: 0.8, to: 0.95, spread: 0.34, wide: 0.75 },
  grass: { leaves: "blades", count: 85, high: 0.82, head: "spike", heads: 11, size: 11, from: 0.8, to: 0.9, spread: 0.36, wide: 0.95 },
  tulip: { leaves: "straps", count: 9, high: 0.55, head: "tulip", heads: 5, size: 15, from: 0.72, to: 0.88, spread: 0.32, wide: 0.9 },
  daffodil: { leaves: "straps", count: 14, high: 0.72, head: "six", heads: 6, size: 20, from: 0.74, to: 0.9, spread: 0.34, wide: 1 },
  low: { leaves: "blades", count: 34, high: 0.6, head: "tulip", heads: 8, size: 14, from: 0.55, to: 0.86, spread: 0.4, wide: 2.2 },
  mound: { leaves: "bush", count: 170, high: 0.82, head: "simple", heads: 26, size: 14, from: 0.3, to: 0.92, spread: 0.42, wide: 1.5 },
  pelargonium: { leaves: "bush", count: 130, high: 0.72, head: "truss", heads: 9, size: 20, from: 0.6, to: 0.9, spread: 0.36, wide: 1.1 },
  poppy: { leaves: "bush", count: 55, high: 0.48, head: "simple", heads: 9, size: 16, from: 0.62, to: 0.92, spread: 0.38, wide: 0.75 },
  allium: { leaves: "straps", count: 8, high: 0.36, head: "ball", heads: 3, size: 25, from: 0.78, to: 0.88, spread: 0.28, wide: 0.6 },
  candle: { leaves: "bush", count: 75, high: 0.5, head: "candle", heads: 6, size: 17, from: 0.7, to: 0.8, spread: 0.32, wide: 0.55 },
  leafy: { leaves: "broad", count: 24, high: 0.72, head: "spike", heads: 4, size: 11, from: 0.8, to: 0.88, spread: 0.26, wide: 1.2 },
  shrub: { leaves: "bush", count: 330, high: 0.95, head: "truss", heads: 34, size: 13, from: 0.25, to: 0.94, spread: 0.42, wide: 1 },
};
const FORMS = Object.keys(DRAWINGS) as FlowerForm[];
const [COLUMNS, ROWS] = [8, 4];   // 16 forms from the side, then from above

function randomFrom(seed: number): Random {
  let a = seed;
  return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
}

/** Draws one plant into a square of 256 points: from the side standing on the lower edge, or from above. */
function drawPlant(pens: Pens, form: Drawing, top: boolean) {
  const { leaf, random } = pens;
  const { count, high, heads, size, spread } = form;
  const heads3 = Array.from({ length: heads }, (_, i) => {
    const [turn, out] = [i * 2.4, Math.sqrt((i + 0.5) / heads) * spread];
    const up = form.from + (form.to - form.from) * (1 - out / spread) * 0.6 + (form.to - form.from) * 0.4 * random();
    return top ? [128 + Math.cos(turn) * out * 256, 128 + Math.sin(turn) * out * 256]
      : [128 + (random() * 2 - 1) * spread * 256, 252 - up * 250];
  });
  if (!top) for (const [x, y] of heads3) stem(leaf, 128 + (x - 128) * 0.3, 256, x, y, 2.4);
  for (let i = 0; i < count; i++) {
    const shade = 0.42 + 0.56 * random();
    if (form.leaves === "bush") {
      const [turn, out] = [random() * TAU, Math.sqrt(random())];
      const length = 17 + 13 * random();
      if (top) blade(leaf, 128 + Math.cos(turn) * out * 100, 128 + Math.sin(turn) * out * 100, random() * TAU, length, 6.5, shade);
      else {
        // A rounded bush, darker towards the ground
        const up = random();
        const half = 108 * Math.sqrt(Math.max(0, 1 - (up * 1.7 - 0.6) ** 2 * 0.75));
        blade(leaf, 128 + (random() * 2 - 1) * half, 252 - up * high * 232, (random() - 0.5) * 2.6, length, 6.5, shade * (0.62 + 0.4 * up));
      }
    } else {
      const [width, reach] = { blades: [2.6, 1], straps: [7, 1], broad: [25, 0.62] }[form.leaves];
      const lean = random() * 2 - 1;
      if (top) blade(leaf, 128, 128, (i / count) * TAU + random(), 118 * (0.5 + 0.5 * random()), width, shade, 0.6);
      else blade(leaf, 128 + lean * (form.leaves === "blades" ? 40 : 34), 256, lean * (form.leaves === "broad" ? 1.05 : 0.55), high * 250 * reach * (0.62 + 0.38 * random()) * (1 - 0.2 * Math.abs(lean)), width, shade, 0.6);
    }
  }
  for (const [x, y] of heads3) HEADS[form.head](pens, x, y, size * (0.85 + 0.3 * random()), top);
}

/** All plants in one picture: shade and place of the leaves in red and green, of the petals in blue and alpha. */
function plantPicture(cell: number): THREE.DataTexture {
  const [width, height] = [COLUMNS * cell, ROWS * cell];
  const [leaf, petal] = [0, 1].map(() => {
    const pen = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true })!;
    pen.fillStyle = "rgb(150,0,0)";
    pen.fillRect(0, 0, width, height);
    return pen;
  });
  [false, true].forEach((top, half) => FORMS.forEach((form, i) => {
    const pens = { leaf, petal, random: randomFrom(97 + i * 31 + half * 7) };
    for (const pen of [leaf, petal]) {
      pen.save();
      pen.setTransform(cell / 256, 0, 0, cell / 256, (i % COLUMNS) * cell, (half * 2 + Math.floor(i / COLUMNS)) * cell);
      pen.beginPath();
      pen.rect(2, 2, 252, 254);   // plants must not grow into the next square
      pen.clip();
    }
    drawPlant(pens, DRAWINGS[form], top);
    leaf.restore();
    petal.restore();
  }));
  const [a, b] = [leaf, petal].map((pen) => pen.getImageData(0, 0, width, height).data);
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = a[i]; data[i + 1] = a[i + 1]; data[i + 2] = b[i]; data[i + 3] = b[i + 1]; }
  const picture = new THREE.DataTexture(data, width, height);
  Object.assign(picture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return picture;
}

/** Three upright squares that cross, and a lying one with the view from above. `aTop` tells them apart. */
function plantModel(): THREE.InstancedBufferGeometry {
  const quads = [0, 1, 2].map((k) => new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5).rotateZ((k * Math.PI) / 3));
  quads.push(new THREE.PlaneGeometry(1, 1).translate(0, 0, 0.72));
  const model = new THREE.InstancedBufferGeometry();
  const joined = (name: string) => new Float32Array(quads.flatMap((q) => [...q.getAttribute(name).array]));
  model.setAttribute("position", new THREE.BufferAttribute(joined("position"), 3));
  model.setAttribute("uv", new THREE.BufferAttribute(joined("uv"), 2));
  model.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from({ length: 48 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));   // lit like the ground
  model.setAttribute("aTop", new THREE.BufferAttribute(Float32Array.from({ length: 16 }, (_, i) => (i < 12 ? 0 : 1)), 1));
  model.setIndex(quads.flatMap((q, k) => [...q.getIndex()!.array].map((n) => n + k * 4)));
  return model;
}

const vec = (hex: string) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4)).join(",")})`;

function plantMaterial(cell: number, reach: { value: number }): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { plants: { value: plantPicture(cell) }, snow: surroundings.snow, eye: surroundings.eye, reach });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        attribute float aTop; attribute vec3 aFlower; attribute vec3 aLook; uniform vec3 eye; uniform float reach;
        varying vec2 vPlant; varying vec3 vFlower; varying vec3 vLook; varying float vUp;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        // Plants grow out of the painted bed as they come closer, so none pops up
        transformed *= 1.0 - smoothstep(0.75, 1.0, distance(instanceMatrix[3].xyz, eye) / reach);
        vUp = position.z; vFlower = aFlower; vLook = aLook;
        float square = aLook.x + 16.0 * aTop;
        vPlant = (vec2(mod(square, ${COLUMNS}.0), floor(square / ${COLUMNS}.0)) + vec2(0.01 + 0.98 * uv.x, 0.995 - 0.985 * uv.y)) / vec2(${COLUMNS}.0, ${ROWS}.0);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        uniform sampler2D plants; uniform vec2 snow; varying vec2 vPlant; varying vec3 vFlower; varying vec3 vLook; varying float vUp;${LYING}`)
      .replace("#include <color_fragment>", `
        vec4 seen = texture2D(plants, vPlant);
        // Small pictures lose thin stems, so far away less is enough to count
        vec2 step2 = fwidth(vPlant) * vec2(${COLUMNS * cell}.0, ${ROWS * cell}.0);
        float least = mix(0.45, 0.22, clamp(0.4 * log2(max(step2.x, step2.y)), 0.0, 1.0));
        bool petal = vLook.y > 0.5 && seen.a > least;
        // Bare shrubs lose the lighter leaves and keep their dark stems
        if (!petal && (seen.g < least || seen.r > 1.0 - 0.52 * vLook.z)) discard;
        diffuseColor.rgb = vColor.rgb * (0.35 + 0.95 * seen.r);
        if (petal) diffuseColor.rgb = mix(${vec("#c98a1c")}, vFlower * (0.42 + 0.62 * seen.b), smoothstep(0.12, 0.3, seen.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, lying(snow.x * smoothstep(0.1, 0.8, vUp), 0.4 + 0.5 * seen.r));`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
  };
  return material;
}

/** Earth, leaves and flowers as they look from far away, painted on the ground. */
function patchMaterial(reach: { value: number }): THREE.Material {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { grainMap: { value: grainPicture() }, snow: surroundings.snow, eye: surroundings.eye, reach });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aLeaf, aBloom; varying vec4 vLeaf, vBloom; varying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position; vLeaf = aLeaf; vBloom = aBloom;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D grainMap; uniform vec2 snow; uniform vec3 eye; uniform float reach; varying vec4 vLeaf, vBloom; varying vec3 vSpot;${LYING}`)
      .replace("#include <color_fragment>", `
        float broad = texture2D(grainMap, vSpot.xy / 9.0).b, fine = texture2D(grainMap, vSpot.yx / 2.3).a, speck = texture2D(grainMap, vSpot.xy / 2.9).a;
        // Where the plants themselves stand, only earth and shade are left below them
        float away = smoothstep(0.4, 0.95, distance(vSpot, eye) / reach);
        vec3 earth = mix(${vec("#4a3a2a")}, ${vec("#6b5640")}, fine) * (0.6 + 0.7 * speck);
        vec3 green = vLeaf.rgb * (0.45 + 0.5 * fine + 0.5 * speck);
        diffuseColor.rgb = mix(earth, green, smoothstep(0.0, 0.25, vLeaf.a * (vLeaf.a > 1.2 ? 1.25 : mix(0.75, 1.25, away)) - 0.45 * fine - 0.2 * speck));
        diffuseColor.rgb = mix(diffuseColor.rgb, vBloom.rgb * (0.7 + 0.45 * speck), 0.62 * smoothstep(-0.16, 0.16, vBloom.a * away - 0.3 - 0.2 * broad - 0.5 * speck));
        diffuseColor.rgb = mix(diffuseColor.rgb, SNOW * 0.96, lying(snow.x, 0.5 * fine + 0.5 * speck));`);
  };
  return material;
}

const LIFT = 0.03;   // above the lawn that is painted at height 0
const STRAW = new THREE.Color("#a3916a");
const TWIG = new THREE.Color("#6b5647");

/** Squares of needles spread evenly over a ball of radius 1, each tilted a little out of its surface. */
function yewSprays(count: number): THREE.BufferGeometry {
  const [position, normal, uv, colour, index]: number[][] = [[], [], [], [], []];
  const chance = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < count; i++) {
    const z = 1 - (2 * (i + 0.5)) / count;
    const [round, flat] = [i * 2.39996, Math.sqrt(1 - z * z)];
    const out = new THREE.Vector3(flat * Math.cos(round), flat * Math.sin(round), z);
    const face = out.clone().add(new THREE.Vector3(chance(i) - 0.5, chance(i + 0.3) - 0.5, chance(i + 0.6) - 0.5).multiplyScalar(1.1)).normalize();
    const right = new THREE.Vector3(chance(i + 0.1) - 0.5, chance(i + 0.2) - 0.5, chance(i + 0.4) - 0.5).cross(face).normalize();
    const up = new THREE.Vector3().crossVectors(face, right);
    const [half, shade] = [0.13 + 0.05 * chance(i + 0.7), 0.7 + 0.45 * chance(i + 0.9)];
    const middle = out.clone().multiplyScalar(0.94 + 0.05 * chance(i + 0.5));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
      position.push(...middle.clone().addScaledVector(right, a * half).addScaledVector(up, b * half).toArray());
      normal.push(...out.toArray());
      uv.push((a + 1) / 2, (b + 1) / 2);
      colour.push(shade, shade, shade);
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", colour, 3]] as const) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  }
  geometry.setIndex(index);
  return geometry;
}

export class FlowerBeds {
  readonly group = new THREE.Group();
  readonly beds: Bed[];
  private places: (Place[] | undefined)[];
  private patches: THREE.Mesh;
  private plants: THREE.InstancedMesh;
  private flower: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private starts: number[] = [];
  private most: number;
  private reach = { value: 60 };
  private day = -1;

  constructor(readonly file: FlowerFile, local: (lonLat: number[]) => THREE.Vector3, private phone: boolean) {
    this.beds = readBeds(file, local);
    this.places = this.beds.map(() => undefined);
    this.most = phone ? 10000 : 26000;
    this.patches = new THREE.Mesh(this.patchShapes(local), patchMaterial(this.reach));
    this.patches.receiveShadow = true;
    const model = plantModel();
    this.flower = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 3), 3);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 3), 3);
    model.setAttribute("aFlower", this.flower);
    model.setAttribute("aLook", this.look);
    this.plants = new THREE.InstancedMesh(model, plantMaterial(phone ? 128 : 256, this.reach), this.most);
    this.plants.setColorAt(0, new THREE.Color());
    this.plants.receiveShadow = true;
    this.plants.frustumCulled = false;
    this.plants.count = 0;
    this.group.add(this.patches, this.plants, this.yews(local));
  }

  private patchShapes(local: (lonLat: number[]) => THREE.Vector3): THREE.BufferGeometry {
    // One stretch of corners for each bed, so that each can have colours of its own
    const parts = this.beds.map(({ areas }) => new THREE.ShapeGeometry(areas.map(([outline, ...holes]) => {
      const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
      shape.holes = holes.map((ring) => new THREE.Path(ring.map(([x, y]) => new THREE.Vector2(x, y))));
      return shape;
    })));
    this.starts = [0];
    for (const part of parts) this.starts.push(this.starts.at(-1)! + part.getAttribute("position").count);
    // Lawns lie below the beds, with the colour that the beds' leaves would have
    const lawns = this.file.lawns.map((area) => {
      const [outline, ...holes] = area.map((ring) => ring.map((p) => { const { x, y } = local(p); return new THREE.Vector2(x, y); }));
      const shape = new THREE.Shape(outline);
      shape.holes = holes.map((ring) => new THREE.Path(ring));
      return new THREE.ShapeGeometry(shape).translate(0, 0, -LIFT / 2);
    });
    const geometry = mergeGeometries([...parts, ...lawns]).translate(0, 0, LIFT);
    const corner = geometry.getAttribute("position").count;
    for (const name of ["aLeaf", "aBloom"]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(corner * 4), 4));
    return geometry;
  }

  /** Clipped balls of yew: a dark heart, and sprays of needles all around it. Slightly uneven, as hand-cut plants are. */
  private yews(local: (lonLat: number[]) => THREE.Vector3): THREE.Group {
    const { places, width_m, height_m } = this.file.yews;
    const ball = new THREE.IcosahedronGeometry(1, this.phone ? 3 : 5);
    const at = ball.getAttribute("position");
    const [way, tones] = [new THREE.Vector3(), new Float32Array(at.count * 3)];
    for (let i = 0; i < at.count; i++) {
      way.fromBufferAttribute(at, i);
      const rough = Math.sin(way.x * 23 + way.y * 17) * Math.sin(way.y * 29 - way.z * 19) * Math.sin(way.z * 31 + way.x * 11);
      tones.fill(0.78 + 0.45 * rough, i * 3, i * 3 + 3);
      way.multiplyScalar(0.93 + 0.03 * rough);
      at.setXYZ(i, way.x, way.y, way.z);
    }
    ball.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    const material = new THREE.MeshLambertMaterial({ color: "#22331d", vertexColors: true });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.snow = surroundings.snow;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWay;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWay = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec2 snow; varying vec3 vWay;${LYING}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, lying(snow.y * smoothstep(-0.1, 0.8, vWay.z), 0.5 + 0.3 * sin(vWay.x * 21.0) * sin(vWay.y * 19.0)));`);
    };
    const [needles, green] = [leafMaterial("feather"), new THREE.Color("#3a5a30")];
    const sprays = yewSprays(this.phone ? 420 : 1100);
    sprays.setAttribute("leafage", new THREE.InstancedBufferAttribute(new Float32Array(places.length).fill(1), 1));
    const group = new THREE.Group();
    for (const mesh of [new THREE.InstancedMesh(ball, material, places.length), new THREE.InstancedMesh(sprays, needles, places.length)]) {
      places.forEach((place, i) => {
        const { x, y } = local(place);
        mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationZ(i).scale(new THREE.Vector3(width_m / 2, width_m / 2, height_m / 2)).setPosition(x, y, height_m * 0.44));
      });
      if (mesh.geometry === sprays) places.forEach((_, i) => mesh.setColorAt(i, green));
      mesh.castShadow = mesh.geometry === ball;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    return group;
  }

  /** The yews stop a walker, like trunks do. */
  posts(local: (lonLat: number[]) => THREE.Vector3): { x: number; y: number; radius: number }[] {
    const { places, width_m } = this.file.yews;
    return places.map((place) => { const { x, y } = local(place); return { x, y, radius: width_m / 2 }; });
  }

  /** Which bed is at this spot? -1 for none. */
  at(x: number, y: number): number {
    return this.beds.findIndex((bed) => bedHolds(bed, [x, y]));
  }

  /** Paints the beds for a day of the year. The plants follow with the next `arrange`. */
  setDay(day: number): void {
    if (day === this.day) return;
    this.day = day;
    const [leaf, bloom] = ["aLeaf", "aBloom"].map((name) => this.patches.geometry.getAttribute(name) as THREE.BufferAttribute);
    const [green, petals, one] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
    this.beds.forEach((bed, i) => {
      green.setRGB(0, 0, 0);
      petals.setRGB(0, 0, 0);
      let [grown, open, all] = [0, 0, 0];
      for (const planting of bed.plantings) {
        const plant = this.file.plants[planting.plant];
        if (!planted(planting, day)) continue;
        const look = plantOn(plant, planting, day);
        const share = planting.share * (planting.at ? 0.3 : 1) * (plant.habit === "bulb" ? 0.6 : 1);
        if (plant.habit !== "bulb" || look.grown > 0) all += share;
        const cover = share * look.grown;
        grown += cover;
        open += share * look.bloom;
        green.add(one.set(plant.leaf).lerp(this.faded(plant.habit), look.dry).multiplyScalar(cover));
        for (const hex of plant.flowers) petals.add(one.set(hex).multiplyScalar((share * look.bloom) / plant.flowers.length));
      }
      if (grown > 0) green.multiplyScalar(1 / grown);
      if (open > 0) petals.multiplyScalar(1 / open);
      for (let k = this.starts[i]; k < this.starts[i + 1]; k++) {
        leaf.setXYZW(k, green.r, green.g, green.b, all ? grown / all : 0);
        bloom.setXYZW(k, petals.r, petals.g, petals.b, all ? 0.75 * (open / all) : 0);
      }
    });
    green.set("#6f7d40").lerp(one.set("#79744a"), 0.6 * groundOn(day).resting);
    for (let k = this.starts.at(-1)!; k < leaf.count; k++) leaf.setXYZW(k, green.r, green.g, green.b, 1.5);
    leaf.needsUpdate = bloom.needsUpdate = true;
  }

  private faded = (habit: string) => (habit === "rose" || habit === "shrub" ? TWIG : STRAW);

  /** Sets the plants around the viewer. Farther beds are only painted. */
  arrange(eye: THREE.Vector3, walking: boolean): void {
    // From above, the map lays its own shadows over the ground
    if (this.patches.receiveShadow !== walking) {
      this.patches.receiveShadow = this.plants.receiveShadow = walking;
      (this.patches.material as THREE.Material).needsUpdate = (this.plants.material as THREE.Material).needsUpdate = true;
    }
    let reach = walking ? (this.phone ? 45 : 90) : (this.phone ? 170 : 330);
    const [matrix, turn, up, colour, size, at] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 0, 1), new THREE.Color(), new THREE.Vector3(), new THREE.Vector3()];
    const near = this.beds.map(({ box: [west, south, east, north] }, i) => ({ i, away: Math.hypot(Math.max(west - eye.x, 0, eye.x - east), Math.max(south - eye.y, 0, eye.y - north), eye.z) }))
      .filter(({ away }) => away < reach).sort((a, b) => a.away - b.away);
    // Too many for this device? Then the circle shrinks, so that no bed ends in a hard line
    const away: number[] = [];
    for (const { i } of near) {
      const places = this.places[i] ??= setPlants(this.beds[i], i, this.file.plants);
      for (const { x, y, planting } of places) if (planted(planting, this.day)) away.push(Math.hypot(x - eye.x, y - eye.y, eye.z));
    }
    if (away.length > this.most) reach = Math.min(reach, away.sort((a, b) => a - b)[this.most]);
    this.reach.value = reach;
    let n = 0;
    for (const { i } of near) {
      const places = this.places[i]!;
      const looks = new Map(this.beds[i].plantings.map((p) => [p, plantOn(this.file.plants[p.plant], p, this.day)]));
      for (const { x, y, planting, plant, flower, chance } of places) {
        if (n === this.most) break;
        const { grown, bloom, dry } = looks.get(planting)!;
        if (grown < 0.05 || (x - eye.x) ** 2 + (y - eye.y) ** 2 + eye.z ** 2 > reach ** 2) continue;
        const form = DRAWINGS[plant.form];
        const own = 0.8 + 0.4 * ((chance * 7.3) % 1);
        const tall = plant.height * grown * own;
        const wide = Math.max(plant.form === "low" ? 0.26 : 0.4, Math.min(plant.height * form.wide, 2.4)) * (0.45 + 0.55 * grown) * own;
        turn.setFromAxisAngle(up, chance * 40);
        this.plants.setMatrixAt(n, matrix.compose(at.set(x, y, LIFT), turn, size.set(wide, wide, tall)));
        const autumn = plant.autumn && this.day > 270 ? Math.min(1, (this.day - 270) / 25) : 0;
        colour.set(plant.leaf);
        if (plant.autumn) colour.lerp(STAIN.set(plant.autumn), autumn);
        colour.lerp(this.faded(plant.habit), 0.9 * dry).multiplyScalar(0.88 + 0.24 * ((chance * 13.7) % 1));
        this.plants.setColorAt(n, colour);
        colour.set(flower);
        this.flower.setXYZ(n, colour.r, colour.g, colour.b);
        const bare = plant.habit === "rose" || plant.habit === "shrub" ? dry : 0;
        this.look.setXYZ(n, FORMS.indexOf(plant.form), (chance * 5.1) % 1 < bloom ? 1 : 0, bare);
        n++;
      }
    }
    this.plants.count = n;
    this.plants.instanceMatrix.needsUpdate = this.plants.instanceColor!.needsUpdate = this.flower.needsUpdate = this.look.needsUpdate = true;
  }
}
const STAIN = new THREE.Color();
