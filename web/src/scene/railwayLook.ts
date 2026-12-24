/** Draws the Stadtbahn: brickwork, shop fronts, tracks and glass as patterns on the shapes of railway.ts. */
import * as THREE from "three";
import type { Spot } from "../walk/walk.ts";
import { LYING, surroundings } from "./cover.ts";
import { Railway, type RailwayFile, ROOM, type Sign, STUFF, type TrackFile } from "./railway.ts";

const HEAD = `
  uniform float night; uniform vec2 snow; uniform vec2 chosen;${LYING}
  varying vec2 vSpot; varying vec3 vUp; varying vec3 vAt; varying float vPlace;
  flat varying vec3 vInk; flat varying int vStuff; flat varying vec4 vCell;
  float dice(vec2 p) { return fract(sin(dot(mod(p, 97.0), vec2(12.9898, 78.233))) * 43758.5453); }
  float cloud(vec2 p) {
    vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
    return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
  }
  float span(float x, float a, float b, float soft) { return smoothstep(a - soft, a + soft, x) * (1.0 - smoothstep(b - soft, b + soft, x)); }
  // 1 on a bar of width w that comes back every step metres; far away, its share of the surface
  float bars(float x, float step_, float w, float soft) {
    float d = abs(fract(x / step_ + 0.5) - 0.5) * step_;
    return mix(1.0 - smoothstep(0.5 * w - soft, 0.5 * w + soft, d), w / step_, smoothstep(0.3 * step_, 0.8 * step_, soft));
  }
  vec3 bricks(vec3 ink, vec2 p, vec2 soft) {
    float course = floor(p.y / 0.077);
    vec2 stone = vec2(p.x / 0.25 + 0.5 * mod(course, 2.0), course);
    float near = 1.0 - smoothstep(0.02, 0.07, max(soft.x, soft.y));
    float joint = max(bars(p.y, 0.077, 0.011, soft.y), bars(p.x + 0.125 * mod(course, 2.0), 0.25, 0.011, soft.x));
    vec3 c = ink * (0.78 + 0.34 * cloud(p * vec2(0.4, 0.7)) + near * 0.3 * (dice(floor(stone)) - 0.5));
    c *= 0.72 + 0.28 * smoothstep(0.0, 1.6, p.y);              // splashes and soot near the ground
    return mix(c, vec3(0.42, 0.38, 0.33), 0.55 * near * joint);
  }`;

const PAINT = `
  vec2 soft = max(fwidth(vSpot), vec2(1e-4)) * 0.7;
  float lamp = 0.0, shine = 0.0;
  vec3 c = vInk;
  float grain = cloud(vAt.xy * 0.7 + vAt.z) * 0.6 + cloud(vAt.xy * 3.1 + vAt.zz * 2.3) * 0.4;
  if (vStuff == ${STUFF.brick}) c = bricks(vInk, vSpot, soft);
  else if (vStuff == ${STUFF.ring}) {
    c = vInk * (0.85 + 0.3 * dice(vec2(floor(vSpot.x / 0.075), 3.0)) * (1.0 - smoothstep(0.02, 0.07, soft.x)));
    c = mix(c, vec3(0.42, 0.38, 0.33), 0.5 * bars(vSpot.x, 0.075, 0.011, soft.x) * (1.0 - smoothstep(0.02, 0.07, soft.x)));
  }
  else if (vStuff == ${STUFF.room}) {
    float half_ = vCell.x / 20.0, spring = vCell.y / 20.0, crown = vCell.z / 20.0;
    int room = int(vCell.w) / 64;
    float own = fract(float(int(vCell.w) % 64) * 0.618), own2 = fract(own * 7.31);
    float rise = crown - spring, radius = (half_ * half_ + rise * rise) / (2.0 * rise);
    vec2 p = vSpot;
    float inner = p.y > spring ? radius - length(vec2(p.x, p.y - crown + radius)) : half_ - abs(p.x);   // metres from the arch
    inner = min(inner, half_ - abs(p.x));
    float s = max(soft.x, soft.y);
    vec3 frame = own < 0.6 ? vec3(0.035, 0.04, 0.045) : own < 0.8 ? vec3(0.03, 0.07, 0.05) : vec3(0.10, 0.035, 0.03);
    vec3 pane = mix(vec3(0.035, 0.045, 0.05), vec3(0.16, 0.19, 0.21), 0.35 + 0.4 * cloud(p * vec2(0.5, 0.35) + own * 40.0));
    if (room == ${ROOM.shop}) {
      float bar = max(bars(p.x, half_ / 2.5, 0.09, s), span(p.y, 2.42, 2.56, s));
      bar = max(bar, span(p.y, -1.0, 0.18, s));
      bar = max(bar, 1.0 - smoothstep(0.12 - s, 0.12 + s, inner));
      float sign_ = own2 < 0.6 ? span(p.y, 2.56, 3.1, s) * step(abs(p.x), 0.72 * half_) : 0.0;
      vec3 board = own2 < 0.15 ? vec3(0.45, 0.06, 0.04) : own2 < 0.3 ? vec3(0.05, 0.18, 0.11) : own2 < 0.45 ? vec3(0.62, 0.55, 0.42) : vec3(0.05, 0.09, 0.19);
      c = mix(pane, frame, bar);
      c = mix(c, board, sign_);
      lamp = (1.0 - bar) * (own > 0.3 ? 0.55 + 0.45 * cloud(p * vec2(1.3, 0.9) + own * 9.0) : 0.03) * (1.0 - sign_) + 0.35 * sign_;
      shine = 1.0 - max(bar, sign_);
    } else {
      c = bricks(vInk * (own2 < 0.5 ? vec3(1.0) : vec3(1.35, 1.45, 1.5)), p, soft);
      float opening, bar;
      if (room == ${ROOM.gate}) {
        opening = step(abs(p.x), 1.7 + s) * span(p.y, -1.0, min(3.1, spring + 0.6), s);
        vec3 leaf = own < 0.25 ? vec3(0.07, 0.13, 0.10) : own < 0.5 ? vec3(0.20, 0.22, 0.23) : own < 0.75 ? vec3(0.17, 0.05, 0.04) : vec3(0.08, 0.12, 0.17);
        c = mix(c, leaf * (1.0 - 0.45 * max(bars(p.x, 0.2, 0.018, s), bars(p.x, 3.4, 0.05, s))), opening);
        float light = span(p.y, 3.3, crown, s) * smoothstep(0.3 - s, 0.3 + s, inner);
        bar = max(bars(p.x, 0.8, 0.07, s), bars(p.y, 0.7, 0.07, s));
        c = mix(c, mix(pane, frame, bar), light);
        lamp = light * (1.0 - bar) * step(0.7, own2) * 0.5; shine = light * (1.0 - bar);
      } else {
        float x = abs(p.x) - 0.45 * half_;
        opening = step(abs(x), 0.65 + s) * span(p.y, 1.1, min(2.9, crown - 0.7), s);
        bar = max(bars(x, 0.65, 0.07, s), bars(p.y - 0.2, 0.6, 0.06, s));
        c = mix(c, mix(pane, vec3(0.5), bar), opening);
        lamp = opening * (1.0 - bar) * step(0.6, own2) * 0.5; shine = opening * (1.0 - bar);
      }
    }
    c *= 0.55 + 0.45 * smoothstep(0.0, 0.9, inner);           // the arch throws a shadow on the front
  }
  else if (vStuff == ${STUFF.track}) {
    float u = vSpot.y, tie = bars(vSpot.x, 0.6, 0.26, soft.x) * step(abs(u), 1.25);
    c = vInk * (0.62 + 0.6 * mix(0.5, dice(floor(vSpot * 14.0)), 1.0 - smoothstep(0.03, 0.12, max(soft.x, soft.y))));
    c = mix(c, vec3(0.36, 0.34, 0.31), 0.8 * tie);
    float rail = span(abs(u), 0.68, 0.755, soft.y);
    c = mix(c, vec3(0.13, 0.07, 0.045), span(abs(u), 0.62, 0.815, soft.y));
    c = mix(c, vec3(0.62, 0.63, 0.64), rail);
    shine = rail;
  }
  else if (vStuff == ${STUFF.railing}) {
// Far away the bars are finer than a pixel, so only posts and the handrail stay
    float fine = bars(vSpot.x, 0.14, 0.018, soft.x) * (1.0 - smoothstep(0.012, 0.03, soft.x));
    float bar = max(max(1.0 - smoothstep(0.03, 0.05 + soft.x, abs(fract(vSpot.x / 2.5 + 0.5) - 0.5) * 2.5), fine), span(vSpot.y, 1.03 - 1.5 * soft.y, 1.1, 0.5 * soft.y));
    if (bar < 0.4) discard;
  }
  else if (vStuff == ${STUFF.below}) c = vInk * (0.35 + 0.5 * bars(vSpot.x, 2.0, 0.35, soft.x) + 0.25 * bars(vSpot.y, 1.5, 0.2, soft.y));
  else if (vStuff == ${STUFF.ballast}) c = vInk * (0.62 + 0.6 * mix(0.5, dice(floor(vAt.xy * 14.0)), 1.0 - smoothstep(0.03, 0.12, max(soft.x, soft.y)))) * (0.85 + 0.3 * grain);
  else if (vStuff == ${STUFF.platform}) {
    float wide = vCell.x / 10.0, edge = min(vSpot.y, wide - vSpot.y);
    c = vInk * (0.88 + 0.2 * grain) * (1.0 - 0.2 * max(bars(vSpot.x, 0.6, 0.012, soft.x), bars(vSpot.y, 0.6, 0.012, soft.y)));
    c = mix(c, vec3(0.86), span(edge, 0.75, 1.05, soft.y));    // the white strip that one stays behind
  }
  else if (vStuff == ${STUFF.windows}) {
    c = bricks(vInk, vSpot, soft);
    vec2 p = vec2(mod(vSpot.x, 2.5) - 1.25, vSpot.y);
    float s = max(soft.x, soft.y);
    float top = 4.2 + sqrt(max(0.0, 0.64 - p.x * p.x));
    float hole = step(abs(p.x), 0.8 + s) * span(p.y, 1.9, top, s);
    float bar = max(bars(p.x, 0.53, 0.06, s), bars(p.y, 0.7, 0.06, s));
    c = mix(c, mix(vec3(0.10, 0.13, 0.15), vec3(0.03), bar), hole);
    c = mix(c, vInk * 0.6, span(p.y, 5.6, 5.85, s));
    lamp = hole * (1.0 - bar) * 0.8; shine = hole * (1.0 - bar);
  }
  else if (vStuff == ${STUFF.steel}) c = vInk * (0.8 + 0.25 * grain) * (1.0 + 0.28 * bars(vSpot.x, 1.25, 0.12, soft.x) - 0.25 * bars(vSpot.x + 0.1, 1.25, 0.08, soft.x));
  else c = vInk * (0.84 + 0.28 * grain);
  float up = normalize(vUp).z;
  c = mix(c, SNOW, lying(snow.x * smoothstep(0.45, 0.85, up) * (vStuff == ${STUFF.track} ? 0.75 : 1.0), grain));
  if (vStuff == ${STUFF.track}) c = mix(c, vec3(0.4), 0.8 * span(abs(vSpot.y), 0.68, 0.755, soft.y));
  float mark = step(chosen.x, vPlace) * step(vPlace, chosen.y);
  diffuseColor.rgb = mix(c, vec3(0.10, 0.36, 0.86), 0.55 * mark);`;

const PANES = `
  vec2 soft = max(fwidth(vSpot), vec2(1e-4)) * 0.7;
  float bar = max(max(bars(vSpot.x, 2.5, 0.12, soft.x), bars(vSpot.x, 1.25, 0.05, soft.x)), bars(vSpot.y, 1.6, 0.07, soft.y));
  vec3 glass = mix(vec3(0.20, 0.27, 0.29), vec3(0.42, 0.50, 0.52), cloud(vAt.xy * 0.13 + vAt.z * 0.1));
  diffuseColor = vec4(mix(glass, vInk * 1.4, bar), mix(0.42, 0.95, bar));
  float white = lying(snow.x * smoothstep(0.5, 0.9, normalize(vUp).z), cloud(vAt.xy));
  diffuseColor = mix(diffuseColor, vec4(SNOW, 0.95), white);
  float mark = step(chosen.x, vPlace) * step(vPlace, chosen.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.36, 0.86), 0.55 * mark);
  float lamp = 0.42 * (1.0 - bar) * (1.0 - white), shine = 1.0 - bar;`;

function material(night: { value: number }, chosen: { value: THREE.Vector2 }, glass: boolean): THREE.Material {
  const out = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 60, specular: 0x9aa6ad, transparent: glass, depthWrite: !glass });
  out.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { night, chosen, snow: surroundings.snow });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 look; attribute vec2 spot; attribute vec4 cell; attribute float place;
        varying vec2 vSpot; varying vec3 vUp; varying vec3 vAt; varying float vPlace;
        flat varying vec3 vInk; flat varying int vStuff; flat varying vec4 vCell;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vSpot = spot / 100.0; vUp = normal; vAt = position; vPlace = place / 10.0; vCell = cell;
        vInk = pow(look.rgb / 255.0, vec3(2.2)); vStuff = int(look.a + 0.5);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${glass ? PANES : PAINT}`)
      .replace("#include <specularmap_fragment>", "float specularStrength = shine;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.70, 0.36) * lamp * night * 0.85;`);
  };
  out.customProgramCacheKey = () => `railway ${glass}`;
  return out;
}

/** Station names in white on dark enamel, with the green S of the S-Bahn. */
function signs(list: Sign[]): THREE.Mesh {
  const [wide, tall] = [768, 96];
  const names = [...new Set(list.map((s) => s.text))];
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = tall * names.length;
  const pen = canvas.getContext("2d")!;
  names.forEach((name, i) => {
    const y = i * tall;
    pen.fillStyle = "#1c2f66";
    pen.fillRect(0, y, wide, tall);
    pen.fillStyle = "#2f8a3c";
    pen.beginPath();
    pen.arc(52, y + tall / 2, 38, 0, 2 * Math.PI);
    pen.fill();
    pen.fillStyle = "#fff";
    pen.textBaseline = "middle";
    pen.textAlign = "center";
    pen.font = "bold 62px Helvetica, Arial, sans-serif";
    pen.fillText("S", 52, y + tall / 2 + 4);
    pen.textAlign = "left";
    pen.font = "600 56px Helvetica, Arial, sans-serif";
    pen.fillText(name, 112, y + tall / 2 + 4, wide - 130);
  });
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const [corners, places, index]: number[][] = [[], [], []];
  for (const { at: [x, y, z], heading: [dx, dy], text } of list) {
    const first = corners.length / 3;
    const row = names.indexOf(text);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      corners.push(x + (u - 0.5) * 6.4 * dx, y + (u - 0.5) * 6.4 * dy, z + (v - 0.5) * 0.8);
      places.push(u, 1 - (row + 1 - v) / names.length);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(places, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ map: picture, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: picture, emissiveIntensity: 0.25 }));
}

export class RailwayModel {
  readonly group = new THREE.Group();
  readonly railway: Railway;
  readonly solids: THREE.Mesh[];
  private chosen = { value: new THREE.Vector2(-1, -1) };

  constructor(file: RailwayFile, tracks: TrackFile, local: (lonLat: number[]) => { x: number; y: number }, night: { value: number }) {
    this.railway = new Railway(file, tracks.tracks.map(({ use, line }) => ({ use, line: line.map((p): Spot => { const { x, y } = local(p); return [x, y]; }) })));
    const solid = new THREE.Mesh(this.railway.solid.finish(), material(night, this.chosen, false));
    solid.castShadow = solid.receiveShadow = true;
    const glass = new THREE.Mesh(this.railway.glass.finish(), material(night, this.chosen, true));
    glass.renderOrder = 1;
    const wires = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(this.railway.wires.map((p) => new THREE.Vector3(...p))),
      new THREE.LineBasicMaterial({ color: 0x2c3033, transparent: true, opacity: 0.45 }));
    this.solids = [solid, glass];
    this.group.add(solid, glass, wires, signs(this.railway.signs));
  }

  /** Which part of the railway did this ray meet? */
  partOf(hit: THREE.Intersection): number {
    const mesh = hit.object as THREE.Mesh;
    return this.railway.partAt(mesh.geometry.getAttribute("place").getX(hit.face!.a) / 10, hit.point.z);
  }

  choose(part: number): void {
    const found = this.railway.parts[part];
    this.chosen.value.set(found?.from ?? -1, found?.to ?? -1);
  }
}
