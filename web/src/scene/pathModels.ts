/** Paths and roads for walking: bands along the ways with a soft edge, and the look of each surface. */
import * as THREE from "three";
import { boxOf, closest, type Spot } from "../walk/walk.ts";
import { underBridge } from "./bridges.ts";
import { grainPicture, ink, LYING, surroundings } from "./cover.ts";

interface Band { line: Spot[]; width: number }
interface Boxed extends Band { box: [number, number, number, number] }

const EDGE = 0.45;   // metres the band reaches into the grass, so that its edge can fray there

/** Whether a way ends in the open, meets the end of another way, or runs into the side of one. */
function ending(at: Spot, own: Band, others: Boxed[]): "open" | "end" | "side" {
  let found: "open" | "end" = "open";
  for (const other of others) {
    const [w, s, e, n] = other.box;
    const reach = Math.max(0.6, other.width / 2);
    if (other.line === own.line || at[0] < w - reach || at[0] > e + reach || at[1] < s - reach || at[1] > n + reach) continue;
    const { line } = other;
    if ([line[0], line[line.length - 1]].some(([x, y]) => Math.hypot(x - at[0], y - at[1]) < 0.6)) { found = "end"; continue; }
    for (let i = 1; i < line.length; i++) {
      const [x, y] = closest(at, line[i - 1], line[i]);
      if (Math.hypot(x - at[0], y - at[1]) < Math.max(0.5, other.width / 2 - 0.5)) return "side";
    }
  }
  return found;
}

/** Bands along the lines. Each corner knows how far it is inside the path, and where it lies across and along it. */
export function bandShape(all: Band[], others: Band[] = all): THREE.BufferGeometry {
  const position: number[] = [];
  const band: number[] = [];
  const index: number[] = [];
  // `rim` is how far the disc's edge lies inside the path: only an open end shows its frayed edge
  const disc = ([x, y]: Spot, [dx, dy]: Spot, half: number, run: number, rim: number) => {
    const n = position.length / 3;
    const round = 14;
    position.push(x, y, 0);
    band.push(half, 0, run);
    for (let k = 0; k < round; k++) {
      const [across, along] = [Math.cos((k / round) * 2 * Math.PI), Math.sin((k / round) * 2 * Math.PI)].map((v) => v * (half - rim));
      position.push(x + dx * along - dy * across, y + dy * along + dx * across, 0);
      band.push(rim, across, run + along);
      index.push(n, n + 1 + ((k + 1) % round), n + 1 + k);
    }
  };
  // The ways by squares of the ground, so that each end looks only at its neighbours
  const nearby = new Map<string, Boxed[]>();
  const square = (v: number) => Math.floor(v / 40);
  for (const other of others) {
    const boxed = { ...other, box: boxOf(other.line) };
    const [w, s, e, n] = boxed.box;
    const reach = Math.max(0.6, other.width / 2);
    for (let i = square(w - reach); i <= square(e + reach); i++) for (let j = square(s - reach); j <= square(n + reach); j++) {
      const list = nearby.get(`${i} ${j}`);
      if (list) list.push(boxed); else nearby.set(`${i} ${j}`, [boxed]);
    }
  }
  for (const own of all) {
    const { line, width } = own;
    const half = width / 2;
    let run = 0;
    const way = (i: number): Spot => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    };
    const discs: [Spot, Spot, number, number][] = [];
    line.forEach((at, i) => {
      const [before, after] = [way(Math.max(1, i)), way(Math.min(line.length - 1, i + 1))];
      if (i > 0) run += Math.hypot(at[0] - line[i - 1][0], at[1] - line[i - 1][1]);
      const turn = before[0] * after[0] + before[1] * after[1];
      if (i === 0 || i === line.length - 1) {
        const end = ending(at, own, nearby.get(`${square(at[0])} ${square(at[1])}`) ?? []);
        const out: Spot = i ? after : [-after[0], -after[1]];
        // A way that was cut at a bridge ends straight, at the edge of the span
        if (end !== "side" && !underBridge([at[0] + out[0], at[1] + out[1]])) discs.push([at, after, run, end === "open" ? -EDGE : 0.3 * half]);
      } else if (turn < 0.9) discs.push([at, after, run, 0.3 * half]);
      const sum: Spot = [before[0] + after[0], before[1] + after[1]];
      const long = Math.hypot(...sum) || 1;
      // The two sides meet on the line that halves the corner
      const reach = (half + EDGE) * Math.min(1.4, 1 / Math.max(0.3, Math.sqrt((1 + turn) / 2)));
      const [sx, sy] = [(-sum[1] / long) * reach, (sum[0] / long) * reach];
      const n = position.length / 3;
      position.push(at[0] + sx, at[1] + sy, 0, at[0], at[1], 0, at[0] - sx, at[1] - sy, 0);
      band.push(-EDGE, half + EDGE, run, half, 0, run, -EDGE, -half - EDGE, run);
      if (i < line.length - 1) index.push(n, n + 4, n + 3, n, n + 1, n + 4, n + 1, n + 5, n + 4, n + 1, n + 2, n + 5);
    });
    for (const [at, along, where, rim] of discs) disc(at, along, half, where, rim);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("band", new THREE.Float32BufferAttribute(band, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  geometry.setIndex(index);
  return geometry;
}

/** Painted dashes, 12 cm wide. */
export function dashShape(dashes: [Spot, Spot][]): THREE.BufferGeometry {
  const [position, band, normal, index]: number[][] = [[], [], [], []];
  dashes.forEach(([a, b], i) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [x, y] = [(-(b[1] - a[1]) / long) * 0.06, ((b[0] - a[0]) / long) * 0.06];
    position.push(a[0] + x, a[1] + y, 0, a[0] - x, a[1] - y, 0, b[0] - x, b[1] - y, 0, b[0] + x, b[1] + y, 0);
    for (let k = 0; k < 4; k++) { band.push(1, 0, 0); normal.push(0, 0, 1); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("band", new THREE.Float32BufferAttribute(band, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

type Look = "loose" | "slabs" | "smooth";
/** Colour and look of each recorded surface. The size of slabs and the grain are illustrative. */
const SURFACES: Record<string, [string, Look]> = {
  paving_stones: ["#a7a196", "slabs"], paved: ["#94918a", "smooth"], gravel: ["#bfae8c", "loose"], unpaved: ["#b3a07c", "loose"], dirt: ["#8a7454", "loose"],
};

const GRAIN: Record<Look, string> = {
  // Little stones, trodden smooth in the middle, with damp hollows in winter
  loose: `
    vec4 stones = texture2D(grainMap, p / 1.3), sand = texture2D(grainMap, p.yx / 0.42);
    float trodden = smoothstep(0.15, 1.1, band.x + (rough.r - 0.5) * 0.8);
    tone *= (0.8 + 0.4 * stones.a) * (0.74 + 0.52 * sand.a);
    tone *= mix(0.86, 1.06, trodden);
    tone = mix(tone, tone * vec3(0.66, 0.63, 0.6), 0.75 * season.y * smoothstep(0.52, 0.66, 0.5 * patchy.b + 0.5 * rough.b));`,
  slabs: `
    vec2 slab = band.yz / 0.3, wide = fwidth(slab); slab.x += 0.5 * mod(floor(slab.y), 2.0);
    vec2 rim = abs(fract(slab) - 0.5);
    float joint = smoothstep(0.5 - 0.035 - max(wide.x, wide.y), 0.5, max(rim.x, rim.y)) * (1.0 - smoothstep(0.15, 0.5, max(wide.x, wide.y)));
    vec2 id = floor(slab);
    tone *= 0.9 + 0.16 * fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453) * (1.0 - smoothstep(0.3, 1.0, wide.x));
    tone *= (1.0 - 0.45 * joint) * (0.86 + 0.28 * texture2D(grainMap, p / 0.9).a);`,
  smooth: `
    tone *= (0.88 + 0.24 * texture2D(grainMap, p / 0.5).a) * (0.92 + 0.16 * rough.a);
    tone = mix(tone, tone * 0.72, 0.6 * season.y * smoothstep(0.55, 0.66, 0.6 * patchy.b + 0.4 * rough.b));`,
};

/**
 * `held` is the share of the snow that stays: feet and wheels clear the rest. `fray` is how far the edge wanders, in metres.
 * Leaves gather along the edges, unless the band is `swept`. All of this is illustrative.
 */
function bandMaterial(colour: string, look: Look, held: number, fray: number, swept = false): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ color: colour, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { grainMap: { value: grainPicture() }, snow: surroundings.snow, season: surroundings.season });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 band; varying vec3 vBand; varying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBand = band;\nvSpot = position.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D grainMap; uniform vec2 snow, season; varying vec3 vBand; varying vec2 vSpot;${LYING}`)
      .replace("#include <color_fragment>", `
        vec2 p = vSpot;
        vec3 band = vBand;
        vec4 patchy = texture2D(grainMap, p.yx / 47.0), rough = texture2D(grainMap, p / 9.0), fine = texture2D(grainMap, p.yx / 2.3), dust = texture2D(grainMap, p / 0.7);
        vec3 tone = diffuseColor.rgb * (0.82 + 0.36 * rough.b);
        ${GRAIN[look]}
        float inner = band.x + ((rough.r - 0.5) * 0.9 + (fine.r - 0.5) * 0.8 + (dust.a - 0.5) * 0.35) * ${fray.toFixed(2)};
        ${swept ? "" : `// Earth and moss creep in from the side
        tone = mix(tone, mix(${ink("#5b5236")}, ${ink("#66703c")}, fine.b) * (0.55 + 0.6 * dust.a), ${fray > 0.1 ? "0.75" : "0.2"} * (1.0 - smoothstep(0.0, 0.45, inner)));
        vec3 leaf = mix(${ink("#7a4f27")}, ${ink("#a8813f")}, fine.b) * (0.4 + 0.9 * dust.a);
        float drift = 0.62 - 0.3 * (1.0 - smoothstep(0.0, 1.0, inner));
        tone = mix(tone, leaf, 0.85 * season.x * (1.0 - 0.85 * min(1.0, snow.x)) * smoothstep(drift, drift + 0.08, 0.45 * fine.a + 0.35 * dust.a + 0.2 * rough.b));`}
        diffuseColor.rgb = mix(tone, SNOW * (0.84 + 0.16 * ${held.toFixed(2)}), lying(snow.x * ${held.toFixed(2)}, 0.6 * rough.b + 0.4 * fine.a));
        float blur = max(0.05, fwidth(band.x));
        diffuseColor.a = smoothstep(-blur, blur, inner);`);
  };
  material.customProgramCacheKey = () => `band ${look} ${held} ${fray} ${swept}`;
  return material;
}

export const pathMaterial = (surface: string): THREE.Material => {
  const [colour, look] = SURFACES[surface] ?? ["#aaa08a", "loose"];
  return bandMaterial(colour, look, 0.6, look === "loose" ? 0.42 : 0.16);
};
/** Swept, because roads overlap: leaves along the edge of one would lie in the middle of the next. */
export const roadMaterial = (): THREE.Material => bandMaterial("#77777a", "smooth", 0.2, 0.04, true);
export const kerbMaterial = (): THREE.Material => bandMaterial("#a5a29a", "smooth", 0.5, 0.05);
export const paintMaterial = (): THREE.Material => bandMaterial("#d6d5cd", "smooth", 0.2, 0, true);
