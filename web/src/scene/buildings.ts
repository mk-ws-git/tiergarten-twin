/**
 * Draws the city's buildings in one call. Shape and height are the official model, roof colours come
 * from the aerial photo. The model knows no facades: windows, plaster and stone are illustrations,
 * chosen by what the building is used for.
 */
import * as THREE from "three";
import { LYING, surroundings } from "./cover.ts";
import { type BuildingFile, KINDS, layOutWalls } from "./walls.ts";

interface Uniforms { night: { value: number }; chosen: { value: number } }

function bytes(text: string): ArrayBuffer {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

/** Wall colours by kind. Each building takes one by chance. */
const WALLS: Record<string, string[]> = {
  h: ["#ddd5c4", "#cfc5b0", "#d8d4cb", "#c9bda8", "#e4dfd4", "#c6b4a2", "#c0bbb1", "#d6c8a8", "#cbb09c"],
  o: ["#c9c3b6", "#b3b1aa", "#d2ccc0", "#a09f9a", "#bdb2a2", "#c6c8c6"],
  p: ["#cdc4b2", "#d8d2c5", "#c0b49e", "#c8c3b8", "#bba793"],
  l: ["#a9a69d", "#b9b2a3", "#93705c", "#c3bfb4"],
  k: ["#8c5a45", "#a08a72", "#9a6a52"],
  c: ["#b5b2a8"], m: ["#77787a"], b: ["#a49a88"], s: ["#b0a998", "#a29d90", "#b7ab97"],
};
const NO_PHOTO = "#8f8a82";

export function buildingsMesh(file: BuildingFile, gone: Set<number>, uniforms: Uniforms): THREE.Mesh {
  const { corners, walls, index } = layOutWalls(new Int16Array(bytes(file.vertices)), new Uint32Array(bytes(file.triangles)), gone);
  const packed = new THREE.InterleavedBuffer(corners, 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(packed, 3, 0));
  geometry.setAttribute("number", new THREE.InterleavedBufferAttribute(packed, 1, 3));
  geometry.setAttribute("wall", new THREE.BufferAttribute(walls, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));

  // One pixel per building and row: wall colour with kind, roof colour with a chance value
  const count = file.buildings.length;
  const looks = new Uint8Array(count * 2 * 4);
  file.buildings.forEach(([, , , , , look], i) => {
    const [, , , kind, roof] = file.buildings[look];
    const chance = (look * 0.6180339) % 1;
    const wall = new THREE.Color(WALLS[kind][Math.floor(chance * WALLS[kind].length)]).getHex(THREE.SRGBColorSpace);
    const top = parseInt(file.buildings[i][4] || roof || NO_PHOTO.slice(1), 16);
    looks.set([wall >> 16, (wall >> 8) & 255, wall & 255, KINDS.indexOf(kind)], i * 4);
    looks.set([top >> 16, (top >> 8) & 255, top & 255, ((look * 0.7548777) % 1) * 255], (count + i) * 4);
  });
  const width = 1024;   // phones limit the width of a texture
  const rows = Math.ceil(count / width);
  const sheet = new Uint8Array(width * rows * 2 * 4);
  sheet.set(looks.subarray(0, count * 4), 0);
  sheet.set(looks.subarray(count * 4), width * rows * 4);
  const texture = new THREE.DataTexture(sheet, width, rows * 2);
  texture.needsUpdate = true;

  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { looks: { value: texture }, snow: surroundings.snow });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float number; attribute vec4 wall;
        uniform sampler2D looks;
        varying vec3 vPlace; varying float vAlong;
        flat varying float vNumber; flat varying vec3 vWall; flat varying vec4 vFacade; flat varying vec4 vRoof;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float metre = length(modelMatrix[0].xyz);
        vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
        vNumber = number;
        vAlong = wall.x * metre;
        vWall = wall.yzw * metre;
        ivec2 pixel = ivec2(int(number) % ${width}, int(number) / ${width});
        vFacade = texelFetch(looks, pixel, 0);
        vRoof = texelFetch(looks, pixel + ivec2(0, ${rows}), 0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float night; uniform float chosen; uniform vec2 snow;${LYING}
        varying vec3 vPlace; varying float vAlong;
        flat varying float vNumber; flat varying vec3 vWall; flat varying vec4 vFacade; flat varying vec4 vRoof;
        float random(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float patches(vec2 p) {
          vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
          return mix(mix(random(i), random(i + vec2(1, 0)), f.x), mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
        }
        // 1 between a and b, with edges as soft as one pixel
        float span(float x, float a, float b, float soft) { return smoothstep(a - soft, a + soft, x) * (1.0 - smoothstep(b - soft, b + soft, x)); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float lamp = 0.0;
        vec3 lampColour = vec3(1.0, 0.66, 0.30);
        vec2 at = vec2(vAlong, vPlace.z);
        vec2 soft = max(fwidth(at), vec2(1e-4)) * 0.7;
        float blur = max(soft.x, soft.y);
        if (vWall.x > 0.0) {
          int kind = int(vFacade.a * 255.0 + 0.5);
          float chance = vRoof.a;
          float wide = vWall.x, top = vWall.y, foot = vWall.z;
          vec3 plaster = pow(vFacade.rgb, vec3(2.2));
          // Rain and dust: broad patches, a little darker near the ground
          float near = 1.0 - smoothstep(0.1, 0.6, blur);
          plaster *= 0.93 + 0.12 * patches(at * vec2(0.35, 0.22) + vNumber) + 0.05 * near * (patches(at * vec2(5.0, 1.3)) - 0.5);
          plaster *= 0.86 + 0.14 * smoothstep(0.0, 2.5, at.y);
          // Bay width, storey, window width and height, sill above the floor
          float bay = 0.0, storey = 3.3, w = 1.15, h = 1.75, sill = 0.85;
          bool strip = false, glass = false, tall = false;
          if (kind == 0) { bay = 2.5 + 0.7 * chance; storey = 3.1 + 0.5 * fract(chance * 7.0); h = 1.35 + 0.5 * fract(chance * 7.0); w = 1.05 + 0.5 * step(0.7, chance); }
          else if (kind == 1) { bay = 2.7; storey = 3.5; w = 1.7; h = 2.0; sill = 0.8; strip = chance < 0.3; glass = chance > 0.72; if (glass) { bay = 1.5; w = 1.38; h = 3.0; sill = 0.35; } }
          else if (kind == 2) { bay = 3.3; storey = 4.1; w = 1.5; h = 2.35; sill = 0.95; glass = chance > 0.88; if (glass) { bay = 1.8; w = 1.66; h = 3.5; sill = 0.4; } }
          else if (kind == 3) { bay = 4.2; storey = 5.0; w = 3.0; h = 1.0; sill = 3.0; }
          else if (kind == 4) { bay = 5.0; storey = max(top, 6.0); w = 1.3; h = 0.62 * storey; sill = 0.18 * storey; tall = true; }
          vec3 colour = plaster;
          if (bay > 0.0 && wide > 1.3 && wide < bay + 0.7) { bay = wide - 0.02; w = min(w, bay - 0.4); }   // round towers are many narrow walls
          float bays = bay > 0.0 ? floor((wide - min(0.7, wide - bay)) / bay + 0.001) : 0.0;
          float course = 0.0;
          if (kind < 3 && !glass) {   // plinth, a course above the ground floor, and a cornice
            course = span(at.y, storey + 0.02, storey + 0.24, soft.y) * step(0.45, fract(chance * 3.0));
            course = max(course, step(4.0, top - foot) * span(at.y, top - 0.45, top + 0.1, soft.y));
            colour = mix(colour, plaster * 1.13, course);
            colour *= 1.0 - 0.3 * step(4.0, top - foot) * span(at.y, top - 0.62, top - 0.45, soft.y);
            colour *= 1.0 - 0.22 * (1.0 - smoothstep(0.55 - soft.y, 0.55 + soft.y, at.y));
          }
          if (kind == 6 || kind == 7) {   // cut stone
            vec2 stone = at / vec2(1.6, 0.8);
            stone.x += 0.5 * mod(floor(stone.y), 2.0);
            if (kind == 7) colour *= 0.92 + 0.13 * random(floor(stone) + vNumber) * near + 0.06 * (1.0 - near);
          }
          if (bays >= 1.0) {
            float margin = 0.5 * (wide - bays * bay);
            vec2 cell = vec2((at.x - margin) / bay, at.y / storey);
            vec2 which = floor(cell);
            vec2 part = (cell - which) * vec2(bay, storey);
            float rows = which.y * storey;
            float fits = step(0.0, cell.x) * step(cell.x, bays) * step(foot - 0.1, rows) * step(rows + sill + h + 0.3, top);
            if (kind == 3) fits *= step(top, rows + sill + h + 5.3);   // halls: only one row, under the roof
            float left = 0.5 * (bay - w);
            float across = strip ? 1.0 : span(part.x, left, left + w, soft.x);
            float pane = across * span(part.y, sill, sill + h, soft.y);
            float frames = strip ? 1.0 : span(part.x, left - 0.16, left + w + 0.16, soft.x);
            float trim = (frames * span(part.y, sill - 0.16, sill + h + 0.18, soft.y) - pane) * (kind == 1 ? 0.25 : 1.0);
            // Sash bars, and the shadow that the wall throws on the glass
            float middle = strip ? abs(fract(part.x / 1.35) - 0.5) * 1.35 : abs(part.x - 0.5 * bay);
            float bar = strip ? 1.0 - smoothstep(0.03, 0.03 + soft.x, middle) : 1.0 - smoothstep(0.035, 0.035 + soft.x, middle);
            bar = max(bar, span(part.y, sill + 0.68 * h - 0.035, sill + 0.68 * h + 0.035, soft.y));
            bar = max(bar, across - span(part.x, left + 0.07, left + w - 0.07, soft.x) * across) * (strip ? 0.6 : 1.0);
            float hidden = smoothstep(sill + h - 0.32, sill + h - 0.12, part.y) + (strip ? 0.0 : 1.0 - smoothstep(left + 0.1, left + 0.22, part.x));
            float own = random(which + vNumber * 0.37 + floor(vWall.x));
            vec3 see = normalize(vViewPosition);
            float flatView = 1.0 - abs(dot(see, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)))));
            vec3 mirror = mix(vec3(0.045, 0.06, 0.075), vec3(0.30, 0.38, 0.46), (glass ? 0.45 : 0.14) + 0.55 * flatView * flatView);
            mirror = mix(mirror, vec3(0.42, 0.40, 0.36), 0.55 * step(0.72, own) * (glass ? 0.3 : 1.0));   // curtains
            mirror *= 0.8 + 0.4 * own;
            mirror *= 1.0 - 0.55 * min(1.0, hidden);
            vec3 sash = tall || glass ? vec3(0.13) : kind == 1 ? vec3(0.22) : vec3(0.72, 0.70, 0.65);
            vec3 shown = mix(mirror, sash, bar * 0.85);
            vec3 sharpWall = mix(mix(colour, plaster * (glass ? 0.8 : 1.16), trim * fits), shown, pane * fits);
            // Far away the pattern melts into its average, or it would flicker
            float share = (strip ? 1.0 : w / bay) * h / storey;
            float inside = step(0.0, cell.x) * step(cell.x, bays) * step(foot, at.y) * step(at.y, top - 0.4) * (kind == 3 ? 0.3 : 1.0);
            float melt = smoothstep(0.22, 0.75, blur / min(1.4, w));
            colour = mix(sharpWall, mix(colour, vec3(0.10, 0.12, 0.14), share * 0.85 * inside), melt);
            float lit = step(kind == 0 ? 0.62 : 0.8, random(which * 1.7 + vNumber));
            lamp = mix(pane * (1.0 - 0.8 * bar) * fits * lit * (0.55 + 0.6 * own), share * inside * 0.09, melt);
            if (kind != 0) lampColour = vec3(1.0, 0.80, 0.52);
          }
          diffuseColor.rgb = colour;
        } else {
          vec3 face = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
          float near = 1.0 - smoothstep(0.05, 0.35, blur);
          vec3 cover = pow(vRoof.rgb, vec3(2.2)) * 1.15;
          cover *= 0.88 + 0.2 * patches(vPlace.xy * 0.3 + vNumber) + 0.12 * near * (random(floor(vPlace.xy * 6.0)) - 0.5) * step(0.97, abs(face.z));
          // Rows of tiles on slopes
          float slope = step(abs(face.z), 0.95);
          cover *= 1.0 - 0.22 * slope * near * smoothstep(0.7, 0.95, fract(vPlace.z / 0.24));
          // Steep roofs shed their snow
          diffuseColor.rgb = mix(cover, SNOW * (0.9 + 0.1 * patches(vPlace.xy * 0.8)), lying(snow.x * smoothstep(0.3, 0.75, abs(face.z)), patches(vPlace.xy * 0.5 + vNumber)));
        }
        if (abs(vNumber - chosen) < 0.5) diffuseColor.rgb = vec3(0.10, 0.36, 0.86);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += lampColour * lamp * night * 0.95;`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(file.step_m);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
