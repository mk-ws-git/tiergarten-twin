/**
 * Lawns, woodland floor and water, painted by the graphics chip. The mapped outlines say what grows
 * where. Colours, blades, ripples and the ragged edges (about 1 m) are illustrative.
 */
import * as THREE from "three";
import { edgeDistance, soften, tileNoise } from "../data/raster.ts";
import type { Area } from "../walk/walk.ts";

/** Light and viewpoint for everything that needs them. The scene keeps the values up to date. */
export const surroundings = {
  eye: { value: new THREE.Vector3(0, 0, 500) },
  sunWay: { value: new THREE.Vector3(0, 0, 1) },
  shine: { value: 0 },
  /** 1 by day, close to 0 at night. */
  daylight: { value: 1 },
  /** Fallen leaves and resting grass, each 0 to 1. */
  season: { value: new THREE.Vector2(0, 0) },
  /** Snow on the ground and snow in the crowns, each 0 to 1. */
  snow: { value: new THREE.Vector2(0, 0) },
  /** The colour of the crowns on the banks, and how closed they are, for their mirror image. */
  crowns: { value: new THREE.Vector4(0.02, 0.05, 0.015, 1) },
  skyTop: { value: new THREE.Color() },
  skyHorizon: { value: new THREE.Color() },
};

let grain: THREE.DataTexture | undefined;
/** Noise in four channels: two for slopes, one with broad patches, one with fine dapples. */
export function grainPicture(): THREE.DataTexture {
  if (grain) return grain;
  const size = 256;
  const channels = [tileNoise(size, 8, 4, 1), tileNoise(size, 8, 4, 20), tileNoise(size, 4, 5, 40), tileNoise(size, 32, 3, 60)];
  const data = new Uint8Array(size * size * 4);
  channels.forEach((channel, c) => channel.forEach((v, i) => { data[i * 4 + c] = Math.round(v * 255); }));
  grain = new THREE.DataTexture(data, size, size);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;   // fine grain fades out before it could flicker
  grain.generateMipmaps = true;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return grain;
}

const REACH = 16;   // metres on both sides of an edge that the picture knows about

/** The park seen from above as a picture: red is the way to the shore, green lawn, blue woodland, alpha the way to the park's edge. */
export class Cover {
  readonly picture: THREE.DataTexture;
  readonly corner = new THREE.Vector2(Infinity, Infinity);
  readonly size = new THREE.Vector2(-Infinity, -Infinity);

  constructor(park: Area[], lawn: Area[], wood: Area[], shrubs: Area[], water: Area[], cell: number) {
    for (const [ring] of park) {
      for (const [x, y] of ring) { this.corner.min(new THREE.Vector2(x, y)); this.size.max(new THREE.Vector2(x, y)); }
    }
    this.corner.subScalar(REACH);
    this.size.addScalar(REACH).sub(this.corner);
    const [width, height] = [Math.ceil(this.size.x / cell), Math.ceil(this.size.y / cell)];
    this.size.set(width * cell, height * cell);
    const pen = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true })!;
    pen.setTransform(1 / cell, 0, 0, 1 / cell, -this.corner.x / cell, -this.corner.y / cell);
    const read = (layers: [Area[], string][]) => {
      pen.clearRect(this.corner.x, this.corner.y, this.size.x, this.size.y);
      for (const [areas, colour] of layers) {
        pen.fillStyle = colour;
        for (const area of areas) {
          pen.beginPath();
          for (const ring of area) ring.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
          pen.fill("evenodd");
        }
      }
      return pen.getImageData(0, 0, width, height).data;
    };
    const channel = (from: Uint8ClampedArray, c: number) => {
      const out = new Uint8Array(width * height);
      for (let i = 0; i < out.length; i++) out[i] = from[i * 4 + c] > 127 ? 1 : 0;
      return out;
    };
    const shapes = read([[park, "#f00"]]);
    const parkEdge = edgeDistance(channel(shapes, 0), width, height, cell, REACH);
    const wet = read([[water, "#f00"]]);
    const shore = soften(edgeDistance(channel(wet, 0), width, height, cell, REACH), width, height, 1);
    // Later areas cover earlier ones, as on the map
    const plants = read([[lawn, "#0f0"], [shrubs, "#008"], [wood, "#00f"]]);
    const [grass, trees] = [1, 2].map((c) => {
      const values = new Float32Array(width * height);
      for (let i = 0; i < values.length; i++) values[i] = plants[i * 4 + c];
      return soften(values, width, height, 1);
    });
    const data = new Uint8Array(width * height * 4);
    const signed = (metres: number) => Math.round(127.5 + (metres / REACH) * 127.5);
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = signed(shore[i]);
      data[i * 4 + 1] = grass[i];
      data[i * 4 + 2] = trees[i];
      data[i * 4 + 3] = signed(parkEdge[i]);
    }
    this.picture = new THREE.DataTexture(data, width, height);
    this.picture.magFilter = THREE.LinearFilter;
    this.picture.minFilter = THREE.LinearMipmapLinearFilter;
    this.picture.generateMipmaps = true;
    this.picture.needsUpdate = true;
  }

  get uniforms() {
    return { coverMap: { value: this.picture }, coverCorner: { value: this.corner }, coverSize: { value: this.size } };
  }

  /** Metres from this spot to the shore: positive on the water, negative on land. */
  inland(x: number, y: number): number {
    const { data, width, height } = this.picture.image;
    const [column, row] = [Math.floor(((x - this.corner.x) / this.size.x) * width), Math.floor(((y - this.corner.y) / this.size.y) * height)];
    if (column < 0 || row < 0 || column >= width || row >= height) return -REACH;
    return (data![(row * width + column) * 4] / 127.5 - 1) * REACH;
  }

  /** A flat sheet over the whole picture. */
  sheet(): THREE.BufferGeometry {
    return new THREE.PlaneGeometry(this.size.x, this.size.y).translate(this.corner.x + this.size.x / 2, this.corner.y + this.size.y / 2, 0);
  }
}

/** A colour as the shader needs it. */
export const ink = (hex: string) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4)).join(",")})`;

export const HEAD = `
  uniform sampler2D grainMap, coverMap; uniform vec2 coverCorner, coverSize; uniform vec3 shown;
  uniform vec3 eye, sunWay, skyTop, skyHorizon; uniform float shine, daylight; uniform vec2 season, snow; uniform vec4 crowns;
  varying vec3 vSpot;
  vec4 grainAt(vec2 p, float metres) { return texture2D(grainMap, p / metres); }`;

export const PLANTS = `
  vec2 p = vSpot.xy;
  vec4 broad = grainAt(p, 310.0), patchy = grainAt(p.yx + 31.0, 83.0), rough = grainAt(p, 19.0), fine = grainAt(p.yx, 4.7), blade = grainAt(p, 0.9);
  vec4 near = texture2D(coverMap, (p + (rough.rg - 0.5) * 3.0 + (fine.rg - 0.5) * 1.6 - coverCorner) / coverSize);
  float lawn = near.g * shown.x, wood = near.b * shown.x;
  vec3 turf = mix(${ink("#57772f")}, ${ink("#83964a")}, smoothstep(0.25, 0.8, 0.6 * broad.b + 0.5 * patchy.b));
  turf = mix(turf, ${ink("#a49a60")}, 0.55 * smoothstep(0.6, 0.85, patchy.a * 0.4 + rough.b * 0.65));   // dry patches
  turf = mix(turf, ${ink("#476a2b")}, 0.5 * smoothstep(0.58, 0.8, rough.r));                               // lush patches
  turf = mix(turf, mix(${ink("#6d6c3f")}, ${ink("#857d54")}, patchy.b), 0.6 * season.y);
  turf *= (0.72 + 0.56 * rough.a) * (0.7 + 0.6 * fine.a) * (0.62 + 0.76 * blade.a);
  vec3 litter = mix(${ink("#54492f")}, ${ink("#77653f")}, fine.b) * (0.6 + 0.8 * rough.a) * (0.5 + blade.a);
  vec3 herbs = mix(${ink("#35502a")}, ${ink("#56703a")}, fine.a) * (0.65 + 0.7 * rough.b) * (0.6 + 0.8 * blade.a);
  herbs = mix(herbs, ${ink("#4d4730")}, 0.7 * season.y);
  vec3 drop = mix(${ink("#8a5c2c")}, ${ink("#b08a3c")}, fine.b) * (0.45 + 0.6 * fine.a) * (0.5 + blade.a);
  vec3 floor2 = mix(litter, herbs, smoothstep(0.34, 0.6, patchy.b * 0.5 + rough.g * 0.5));
  vec3 bare = mix(turf, ${ink("#a39a74")}, 0.35);
  diffuseColor.rgb = mix(mix(bare, turf, smoothstep(0.35, 0.65, lawn)), floor2, smoothstep(0.35, 0.65, wood));
  // Leaves lie thickest in the woods and in drifts on the lawns
  diffuseColor.rgb = mix(diffuseColor.rgb, drop, season.x * (0.25 + 0.6 * smoothstep(0.35, 0.65, wood)) * smoothstep(0.35, 0.65, 0.5 * rough.b + 0.5 * fine.r));`;

/** White that covers little hollows first, then everything. `cover` and `grain` are 0 to 1. */
export const LYING = `
  float lying(float cover, float grain) { return smoothstep(grain - 0.15, grain + 0.15, cover * 1.3 - 0.15); }
  const vec3 SNOW = ${ink("#eef2f7")};`;

/** Snow on lawns and woodland floors. Under the trees a little less gets through. */
export const SNOWFALL = `
  diffuseColor.rgb = mix(diffuseColor.rgb, SNOW * (0.86 + 0.16 * fine.b + 0.06 * blade.a),
    lying(snow.x * (1.0 - 0.25 * smoothstep(0.35, 0.65, wood)), 0.4 * rough.b + 0.35 * fine.a + 0.25 * patchy.b));`;

const SHORE = `
  vec4 plan = texture2D(coverMap, (p - coverCorner) / coverSize);
  float inland = (plan.r - 0.498) * ${2 * REACH}.0 + (fine.r - 0.5) * 0.6 + (rough.g - 0.5) * 0.4;
  float soft = max(0.12, fwidth(inland));
  float wet = shown.y * smoothstep(-soft, soft, inland);
  // A strip of damp earth and reeds along the bank
  float bank = shown.y * (1.0 - wet) * smoothstep(-1.4, -0.1, inland);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(${ink("#4c4429")}, ${ink("#6d7a3a")}, smoothstep(0.3, 0.8, fine.b)) * (0.45 + 0.6 * fine.a) * (0.6 + 0.8 * blade.a), 0.85 * bank);
  diffuseColor.a *= smoothstep(-0.5, 0.5, (plan.a - 0.498) * ${2 * REACH}.0);`;

/** Follows the mirrored line of sight over the water to the far bank and looks up what stands there. */
const FAR_BANK = `
    vec2 course = normalize(mirrored.xy + 1e-5);
    course = normalize(course + vec2(-course.y, course.x) * (slope.y * 0.09 + 0.1 * (rough.r - 0.5)));   // ripples also tear the image sideways
    float away = max(0.5, inland), found = 0.0;
    for (int i = 0; i < 16; i++) {
      float open2 = (textureLod(coverMap, (p + course * away - coverCorner) / coverSize, 1.0).r - 0.498) * ${2 * REACH}.0;
      if (open2 < 0.3) { found = 1.0; break; }
      away += max(open2, 2.0);
    }
    if (found < 0.5) away = max(away, 60.0);
    vec2 bankSpot = p + course * (away + 7.0);
    vec4 beyond = textureLod(coverMap, (bankSpot - coverCorner) / coverSize, 3.5);
    float tall = 4.0 + 15.0 * max(beyond.b, 0.4) + 8.0 * (textureLod(grainMap, bankSpot / 90.0, 2.0).b - 0.5) + 3.0 * (textureLod(grainMap, bankSpot.yx / 45.0, 2.0).a - 0.5);
    float up2 = (away + 7.0) * mirrored.z / max(0.02, length(mirrored.xy));
    float crown = smoothstep(tall, tall * 0.6, up2);
    // Between the trunks some light comes through, and bare crowns let more of the sky show
    float held = mix(0.6 + 0.4 * smoothstep(0.35, 0.65, textureLod(grainMap, bankSpot / 60.0, 1.0).a), crowns.a, smoothstep(1.0, 6.0, up2));
    vec3 trees = crowns.rgb * (0.75 + 0.5 * textureLod(grainMap, bankSpot / 50.0, 1.0).b);
    trees = mix(trees, ${ink("#4c4a2c")}, 1.0 - smoothstep(0.2, 0.9, up2));
    leaves = max(leaves, crown * max(held, 1.0 - smoothstep(0.2, 0.9, up2)) * mix(0.8, 1.0, found));`;

/** Colour below the surface, then the mirrored sky, the trees on the banks and glints of the sun. */
const WATER = (level: string, banks: boolean) => `
  if (wet > 0.0) {
    // Three sizes of ripples, each turned another way, so that no pattern repeats
    vec2 slope = grainAt(mat2(0.8, 0.6, -0.6, 0.8) * p, 61.0).rg * 0.5 + grainAt(mat2(0.35, 0.94, -0.94, 0.35) * p, 17.3).rg * 0.8
      + grainAt(mat2(0.95, -0.31, 0.31, 0.95) * p, 4.9).gr * 0.8 + grainAt(p.yx, 1.4).rg * 0.6 - 1.35;
    vec3 gaze = normalize(vSpot - eye);
    // Ponds lie still. Seen at a low angle, small slopes already tear the mirror image apart
    float calm = ${banks ? "mix(0.012, 0.07, smoothstep(0.02, 0.5, -gaze.z))" : "0.09"};
    vec3 surface = normalize(vec3(slope * calm, 1.0));
    vec3 mirrored = reflect(gaze, surface);
    mirrored.z = abs(mirrored.z);
    float facing = max(0.0, dot(-gaze, surface));
    vec3 below = mix(${ink("#5d5a34")}, mix(${ink("#2c4a3c")}, ${ink("#1d3a38")}, smoothstep(3.0, 14.0, inland)), smoothstep(-0.2, 3.5, inland));
    below *= 0.85 + 0.3 * grainAt(p, 41.0).b;
    vec3 sky = mix(skyHorizon, skyTop, pow(mirrored.z, 0.6)) * 0.94;
    vec3 trees = ${ink("#2b4023")};
    // Trees on the bank darken the mirror image near the shore
    float leaves = (1.0 - smoothstep(1.0, 9.0, inland + slope.x * 7.0)) * (0.75 - 0.35 * facing) * ${banks ? "0.0" : "1.0"};
    { ${banks ? FAR_BANK.replace("vec3 trees =", "trees =") : ""} }
    sky = mix(sky, trees * ${level}, leaves);
    float mirror = 0.13 + 0.87 * pow(1.0 - facing, 4.0);
    vec3 pool = mix(below * ${level}, sky, clamp(mirror * (1.0 + 0.35 * slope.y), 0.0, 0.92));
    pool += shine * vec3(1.0, 0.93, 0.78) * (1.6 * pow(max(0.0, dot(mirrored, sunWay)), 420.0) + 0.1 * pow(max(0.0, dot(mirrored, sunWay)), 24.0));
    outgoingLight = mix(outgoingLight, pool, wet);
  }`;

export interface Shown { green: boolean; water: boolean }

/**
 * The material of the ground. `lit` is for walking, with sun and shadows on it. Without, the map's own
 * shadow and dusk layers darken it. Without a cover picture it is open water all over, for rivers and canals.
 */
export function coverMaterial(cover: Cover | null, shown: { value: THREE.Vector3 }, lit: boolean): THREE.Material {
  // Custom blending gives the park a soft edge, yet keeps the ground among the solid things that trees are drawn over
  const settings = { color: 0xffffff, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };   // or the page shines through the soft edge
  const material = lit ? new THREE.MeshLambertMaterial(settings) : new THREE.MeshBasicMaterial(settings);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surroundings, { shown, grainMap: { value: grainPicture() } }, cover?.uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}${LYING}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${cover ? PLANTS + SHORE + SNOWFALL : "vec2 p = vSpot.xy; float inland = 9.0, wet = 1.0;"}`)
      .replace("#include <opaque_fragment>", `${WATER(lit ? "daylight" : "1.0", !!cover)}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `cover ${!!cover} ${lit}`;
  return material;
}
