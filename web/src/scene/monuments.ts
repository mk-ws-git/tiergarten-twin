/**
 * Monuments shaped by hand, because the city's 3D model shows them as plain blocks or leaves them out.
 * Position and outline come from the city model or its aerial photo, main sizes from published figures.
 * Everything in between, such as mouldings and figures, was read from photographs and is an illustration.
 * docs/monuments.md lists which is which.
 */
import * as THREE from "three";
import type { Area, Spot } from "../walk/walk.ts";
import { bellevue, BELLEVUE_OBSTACLES } from "./bellevue.ts";
import { BRIDGES } from "./bridges.ts";
import { LYING, surroundings } from "./cover.ts";
import { bismarck, composers, gate, gateObstacles, goethe, lessing, moltke, roon, sovietMemorial, stoaObstacles, victoryColumn, wagner } from "./monumentShapes.ts";
import { reichstag, REICHSTAG_OBSTACLES } from "./reichstag.ts";
import { Sculptor } from "./sculpt.ts";

/** What stops a walker, in the monument's own frame: a block (middle and half sizes) or a round thing. */
export type Obstacle = { x: number; y: number; rx: number; ry: number } | { x: number; y: number; radius: number };

export interface Monument {
  name: string;
  /** Metres east and north of the scene's origin (EPSG:25833, 388300 / 5819400). */
  at: Spot;
  /** The front looks south at 0 and turns anticlockwise, seen from above: 90 looks east. */
  turn: number;
  height_m: number;
  /** How far flagpoles and the like rise above that height. */
  above?: number;
  /** Where the height comes from, for the info panel. */
  basis: string;
  source: string;
  /** Records of the city model that this shape stands in for. */
  replaces: string[];
  /** Mapped building outlines this close to the middle are left out while walking. */
  clear: number;
  /** Shown with floodlights at night. */
  floodlit: boolean;
  shape: (s: Sculptor) => void;
  obstacles: Obstacle[];
  /** Further sizes for the info panel. */
  facts?: Record<string, number>;
}

const block = (rx: number, ry = rx, x = 0, y = 0): Obstacle => ({ x, y, rx, ry });
const wiki = (page: string) => `https://de.wikipedia.org/wiki/${page}`;

export const MONUMENTS: Monument[] = [
  { name: "Brandenburg Gate", at: [1617.85, 298.7], turn: 95, height_m: 26, basis: "Published height with the Quadriga; about 20 m without it",
    source: wiki("Brandenburger_Tor"), replaces: ["DEBE01YYK0001xqy", "DEBE01YYK0001yVz", "DEBE01YYK0001xjG", "DEBE01YYK0000APP", "DEBE01YYK00008CG"],
    clear: 36, floodlit: true, shape: gate, obstacles: gateObstacles },
  { name: "Siegessäule", at: [-259.7, 145.2], turn: -85, height_m: 67, basis: "Published height with the figure",
    source: wiki("Siegess%C3%A4ule_(Berlin)"), replaces: ["DEBE01YYK0002POy"], clear: 14, floodlit: true, shape: victoryColumn,
    obstacles: [block(11.7), block(13.3, 8.4), block(8.4, 13.3)] },
  { name: "Soviet War Memorial", at: [1226.6, 347.4], turn: 4.5, height_m: 20, basis: "Published height with the soldier",
    source: "https://www.berlin.de/landesdenkmalamt/denkmale/denkmale-der-alliierten/udssr/mitte/sowjetisches-ehrenmal-im-tiergarten-648088.php",
    replaces: ["DEBE01YYK0002Kle", "DEBE00YYWJ00005h", "DEBE00YYWJ00005g", "DEBE00YYWA00004T", "DEBE00YYWA00004U", "DEBE01YYK0003Trf"], clear: 14, floodlit: true, shape: sovietMemorial,
    obstacles: [...stoaObstacles, block(3.3, 4.2), block(4, 3.3, -22.3, -31.5), block(4, 3.3, 21.6, -31.5), block(2.4, 4.1, -38.8, -51.2), block(2.4, 4.1, 38.9, -51), block(0.75, 1.35, -7.1, -32.8), block(0.75, 1.35, 7, -32.8)] },
  { name: "Bismarck Memorial", at: [-280.1, 300.2], turn: 0, height_m: 15, basis: "Published height",
    source: wiki("Bismarck-Nationaldenkmal_(Berlin)"), replaces: ["DEBE00YY2iy0007y", "DEBE00YYMo00007F"], clear: 8, floodlit: false, shape: bismarck, obstacles: [block(7.6, 4.7)] },
  { name: "Moltke Memorial", at: [-220.5, 247.8], turn: -21, height_m: 11, basis: "Published heights of pedestal and figure, added",
    source: wiki("Moltke-Denkmal_(Berlin)"), replaces: ["DEBE00YYMo00007J"], clear: 4, floodlit: false, shape: moltke, obstacles: [block(2.5)] },
  { name: "Roon Memorial", at: [-321, 236.4], turn: 34, height_m: 10.9, basis: "Pedestal published at 6 m; the figure was estimated from a photo",
    source: wiki("Roon-Denkmal_(Berlin)"), replaces: ["DEBE00YYMo00007L"], clear: 4, floodlit: false, shape: roon, obstacles: [block(2.5)] },
  { name: "Beethoven, Haydn and Mozart Memorial", at: [1111.6, 29.4], turn: 0, height_m: 10, basis: "Published height",
    source: wiki("Beethoven-Haydn-Mozart-Denkmal"), replaces: [], clear: 0, floodlit: false, shape: composers, obstacles: [{ x: 0, y: 0, radius: 4.6 }] },
  { name: "Goethe Memorial", at: [1521.2, 25.7], turn: 112, height_m: 6, basis: "Published height",
    source: wiki("Goethe-Denkmal_(Berlin)"), replaces: [], clear: 0, floodlit: false, shape: goethe, obstacles: [{ x: 0, y: 0, radius: 4.1 }] },
  { name: "Lessing Memorial", at: [1420.2, -167.6], turn: 28, height_m: 7, basis: "Published heights of pedestal and figure, added",
    source: wiki("Lessing-Denkmal_(Berlin)"), replaces: [], clear: 0, floodlit: false, shape: lessing, obstacles: [{ x: 0, y: 0, radius: 4.1 }] },
  { name: "Richard Wagner Memorial", at: [527.6, -366.1], turn: 4, height_m: 9.3, basis: "Height of the shelter in the city's 3D model; the seated figure is published at 2.7 m",
    source: wiki("Richard-Wagner-Denkmal_(Berlin)"), replaces: ["DEBE00YYSR00009n"], clear: 7, floodlit: false, shape: wagner,
    obstacles: [block(3.6), ...[-4.75, 4.75].flatMap((x) => [-4.6, 0, 4.6].map((y) => ({ x, y, radius: 0.12 })))] },
  { name: "Schloss Bellevue", at: [-71.3, 479], turn: 51.5, height_m: 21.9, above: 8.18, basis: "Height of the ridge in the city's 3D model, which also gives outline and roofs",
    source: wiki("Schloss_Bellevue"), replaces: ["DEBE01YYK0002NGR"], clear: 40, floodlit: true, shape: bellevue, obstacles: BELLEVUE_OBSTACLES },
  { name: "Reichstag", at: [1517.71, 559.53], turn: -91.672, height_m: 53.4, basis: "Top of the dome in the city's surface model of 2025; the outline is the city's 3D model",
    source: wiki("Reichstagsgeb%C3%A4ude"), replaces: ["DEBE01YYK0002MCN", "DEBE01YYK0003VDt", "DEBE01YYK0003VDk", "DEBE01YYK0003Ty1"], clear: 60, floodlit: true, shape: reichstag, obstacles: REICHSTAG_OBSTACLES },
];

/** Everything shaped by hand. */
export const SHAPED: Monument[] = [...MONUMENTS, ...BRIDGES];

/** The finished shape in the scene's metres. */
export function sculpt({ at, turn, shape }: Monument): THREE.BufferGeometry {
  const s = new Sculptor();
  s.within([at[0], at[1], 0], turn, 1, () => shape(s));
  return s.finishSmall();
}

/** Stone with slight stains, gilding and bronze that catch the sun, and floodlights from below at night. */
export function monumentMaterial(night: { value: number }, floodlit: boolean) {
  const chosen = { value: 0 };
  const material = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 38, specular: 0xfff0cf });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { snow: surroundings.snow, night, chosen, flood: { value: floodlit ? 1 : 0 } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 paint;\nvarying vec4 vPaint;\nvarying vec3 vPlace;\nvarying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position;\nvFace = normal;\nvPaint = paint * paint;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float night, chosen, flood; uniform vec2 snow;${LYING} varying vec4 vPaint; varying vec3 vPlace, vFace;
        float dice(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float cloud(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(dice(i), dice(i + vec3(1,0,0)), f.x), mix(dice(i + vec3(0,1,0)), dice(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(dice(i + vec3(0,0,1)), dice(i + vec3(1,0,1)), f.x), mix(dice(i + vec3(0,1,1)), dice(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = vPaint.rgb * (0.8 + 0.26 * cloud(vPlace * vec3(1.6, 1.6, 0.5)) + 0.1 * cloud(vPlace * 7.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, lying(snow.x * smoothstep(0.45, 0.85, normalize(vFace).z), cloud(vPlace * 2.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.36, 0.86), 0.75 * chosen);`)
      .replace("#include <specularmap_fragment>", "float specularStrength = vPaint.a;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // Lamps on the ground light walls and undersides, and leave the tops dark
        float up = normalize(vFace).z;
        float lamp = (0.62 - 0.5 * up) * (0.8 + 0.2 * abs(normalize(vFace).x)) * mix(1.0, 0.62, clamp(vPlace.z / 45.0, 0.0, 1.0));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.25, 0.92, 0.58) * lamp * night * flood;
        totalEmissiveRadiance += diffuseColor.rgb * 0.22 * vPaint.a * (1.0 - night);   // gilding mirrors the bright sky`);
  };
  material.customProgramCacheKey = () => "monument";
  return { material, chosen };
}

function placed({ at, turn }: Monument, x: number, y: number): Spot {
  const [c, d] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return [at[0] + x * c - y * d, at[1] + x * d + y * c];
}

/** Walls and round things that stop a walker, in the scene's metres. */
export function monumentObstacles(): { walls: Area[]; posts: { x: number; y: number; radius: number }[] } {
  const walls: Area[] = [];
  const posts: { x: number; y: number; radius: number }[] = [];
  for (const m of SHAPED) for (const o of m.obstacles) {
    if ("radius" in o) {
      const [x, y] = placed(m, o.x, o.y);
      posts.push({ x, y, radius: o.radius });
    } else walls.push([[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => placed(m, o.x + i * o.rx, o.y + j * o.ry))]);
  }
  return { walls, posts };
}

/** Is this spot inside a monument's walls or closer than `margin` metres to them? */
export function touchesMonument([x, y]: Spot, margin: number): boolean {
  return SHAPED.some(({ at, turn, obstacles }) => {
    const [c, d] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    const [u, v] = [(x - at[0]) * c + (y - at[1]) * d, (y - at[1]) * c - (x - at[0]) * d];
    return obstacles.some((o) => ("radius" in o ? Math.hypot(u - o.x, v - o.y) < o.radius + margin
      : Math.abs(u - o.x) < o.rx + margin && Math.abs(v - o.y) < o.ry + margin));
  });
}

/** Does this mapped outline belong to a monument that is drawn by hand? */
export function isMonument(outline: Spot[]): boolean {
  const middle = [0, 1].map((k) => outline.reduce((sum, p) => sum + p[k], 0) / outline.length);
  return MONUMENTS.some(({ at, clear }) => Math.hypot(middle[0] - at[0], middle[1] - at[1]) < clear);
}
