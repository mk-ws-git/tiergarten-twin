/** Builds the leaf and bark pictures and the 3D models for every tree form. Nothing is downloaded. */
import * as THREE from "three";
import { type Bark, type Form, type Leaf, outlineAt } from "./forms.ts";

/** Models are built in metres at this height, then stretched to each tree's own size. */
export const MODEL_HEIGHT = 20;

/** Repeatable random numbers, so the park looks the same on every visit. */
export function dice(seed: number) {
  let a = seed * 7919 + 17;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Pen = CanvasRenderingContext2D;
export function canvas(width: number, height: number): Pen {
  const element = document.createElement("canvas");
  Object.assign(element, { width, height });
  return element.getContext("2d")!;
}

/** Outline of a simple leaf from its stalk at (0, 0) to its tip at (0, -length). */
function blade(pen: Pen, length: number, half: (t: number) => number) {
  pen.beginPath();
  pen.moveTo(0, 0);
  for (let i = 1; i <= 16; i++) pen.lineTo(half(i / 16) * length, (-i / 16) * length);
  for (let i = 15; i >= 0; i--) pen.lineTo(-half(i / 16) * length, (-i / 16) * length);
  pen.fill();
}
const lens = (width: number, widest: number) => (t: number) => width * Math.pow(Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(widest))), 0.8);

/** One leaf of each kind, about `size` pixels long. Compound leaves are drawn whole. */
const LEAVES: Record<Leaf, { size: number; count: number; draw: (pen: Pen, size: number) => void }> = {
  oak: { size: 40, count: 105, draw: (pen, s) => blade(pen, s, (t) => lens(0.33, 0.62)(t) * (0.76 + 0.24 * Math.cos(t * 26))) },
  redoak: { size: 46, count: 85, draw: (pen, s) => blade(pen, s, (t) => lens(0.4, 0.55)(t) * (0.62 + 0.38 * Math.cos(t * 21))) },
  oval: { size: 30, count: 150, draw: (pen, s) => blade(pen, s, lens(0.3, 0.45)) },
  heart: { size: 31, count: 135, draw: (pen, s) => blade(pen, s, lens(0.43, 0.32)) },
  round: { size: 28, count: 130, draw: (pen, s) => blade(pen, s, lens(0.42, 0.55)) },
  small: { size: 21, count: 190, draw: (pen, s) => blade(pen, s, lens(0.38, 0.35)) },
  lance: { size: 44, count: 130, draw: (pen, s) => blade(pen, s, lens(0.085, 0.45)) },
  fan: { size: 27, count: 130, draw: (pen, s) => blade(pen, s, (t) => (t < 0.35 ? 0.03 : 0.75 * (t - 0.3)) * (t > 0.99 ? 0.8 : 1)) },
  maple: { size: 44, count: 85, draw: (pen, s) => {
    pen.beginPath();
    for (let i = 0; i <= 60; i++) {
      const angle = (i / 60) * 2 * Math.PI;   // 0 is the tip
      const lobe = Math.pow(Math.abs(Math.cos(angle * 2.5)), 1.4);
      const reach = s * (0.24 + 0.32 * lobe * (0.72 + 0.28 * Math.cos(angle)));
      pen.lineTo(Math.sin(angle) * reach, -s * 0.42 - Math.cos(angle) * reach);
    }
    pen.fill();
  } },
  hand: { size: 62, count: 60, draw: (pen, s) => {
    for (const angle of [-1.75, 1.75, -1.15, 1.15, -0.55, 0.55, 0]) {
      pen.save();
      pen.rotate(angle);
      blade(pen, s * (0.95 - 0.2 * Math.abs(angle)), lens(0.17, 0.66));
      pen.restore();
    }
  } },
  pinnate: { size: 66, count: 62, draw: (pen, s) => {
    pen.fillRect(-0.7, -s * 0.9, 1.4, s * 0.9);
    for (let i = 1; i <= 6; i++) {
      for (const side of [-1, 1]) {
        pen.save();
        pen.translate(0, -s * 0.14 * i);
        pen.rotate(side * 1.1);
        blade(pen, s * 0.27, lens(0.2, 0.45));
        pen.restore();
      }
    }
    pen.translate(0, -s * 0.88);
    blade(pen, s * 0.24, lens(0.2, 0.45));
  } },
  needle: { size: 44, count: 90, draw: (pen, s) => {
    for (let i = 0; i < 15; i++) {
      pen.save();
      pen.rotate((i - 7) * 0.2);
      pen.fillRect(-0.9, -s * (0.8 + 0.2 * Math.cos(i)), 1.8, s * 0.9);
      pen.restore();
    }
  } },
  feather: { size: 54, count: 90, draw: (pen, s) => {
    pen.fillRect(-1, -s, 2, s);
    for (let i = 1; i < 15; i++) {
      for (const side of [-1, 1]) {
        pen.save();
        pen.translate(0, (-s * i) / 15);
        pen.rotate(side * 0.95);
        pen.fillRect(-1, -s * 0.32 * (1 - (i / 15) ** 2 * 0.7), 2, s * 0.32 * (1 - (i / 15) ** 2 * 0.7));
        pen.restore();
      }
    }
  } },
};

const SIDE = 256;
/** A spray of leaves. Green holds the cut-out (Three.js reads it there), red the light and dark. */
export function leafPicture(kind: Leaf): THREE.Texture {
  const { size, count, draw } = LEAVES[kind];
  const random = dice(kind.length * 31 + kind.charCodeAt(0));
  const pen = canvas(SIDE, SIDE);
  pen.fillStyle = "rgb(150,0,0)";
  pen.fillRect(0, 0, SIDE, SIDE);
  for (let i = 0; i < count; i++) {
    // Leaves spread around the middle and point away from it, like twigs seen from outside
    const angle = random() * 2 * Math.PI;
    const reach = Math.sqrt(random()) * (SIDE / 2 - size * 0.95);
    pen.save();
    pen.translate(SIDE / 2 + Math.cos(angle) * reach, SIDE / 2 + Math.sin(angle) * reach);
    pen.rotate(angle + Math.PI / 2 + (random() - 0.5) * 1.9);
    pen.fillStyle = `rgb(${Math.round(105 + 80 * (i / count) + 65 * random())},255,0)`;
    draw(pen, size * (0.75 + 0.35 * random()));
    pen.restore();
  }
  const texture = new THREE.CanvasTexture(pen.canvas);
  texture.anisotropy = 4;
  return texture;
}

export const BARK: Record<Bark, { ground: string; marks: string[]; draw: "ridges" | "bands" | "patches" }> = {
  rough: { ground: "#6b5c4b", marks: ["#3d3329", "#54473a", "#857664"], draw: "ridges" },
  red: { ground: "#7d5540", marks: ["#4c3125", "#98694c", "#653f2e"], draw: "ridges" },
  smooth: { ground: "#7e7c72", marks: ["#77766d", "#86847a", "#74776a"], draw: "patches" },
  plane: { ground: "#9b9478", marks: ["#c9c3a0", "#777258", "#b3ab86"], draw: "patches" },
  birch: { ground: "#dedcd2", marks: ["#3a3733", "#55504a", "#bdb9ad"], draw: "bands" },
};
export function barkPicture(kind: Bark): THREE.Texture {
  const { ground, marks, draw } = BARK[kind];
  const random = dice(kind.length * 13);
  const pen = canvas(128, 256);
  pen.fillStyle = ground;
  pen.fillRect(0, 0, 128, 256);
  for (let i = 0; i < { ridges: 420, bands: 70, patches: 150 }[draw]; i++) {
    const [x, y, a, b, lean] = [random() * 128, random() * 256, random(), random(), random()];
    pen.fillStyle = marks[Math.floor(random() * 3)];
    pen.globalAlpha = 0.3 + 0.5 * random();
    // Marks that cross an edge continue on the other side, so the picture repeats without a seam
    for (const [left, top] of [[x, y], [x - 128, y], [x, y - 256], [x - 128, y - 256]]) {
      if (draw === "ridges") pen.fillRect(left, top, 1 + 2.5 * a, 12 + 40 * b);
      else if (draw === "bands") pen.fillRect(left, top, 6 + 26 * a, 1 + 3 * b);
      else {
        pen.beginPath();
        pen.ellipse(left, top, 4 + 12 * a, 6 + 20 * b, lean, 0, 7);
        pen.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(pen.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** The leaf masses of a crown, in metres. Both levels of detail use the same ones, so a tree keeps its shape. */
export function masses(form: Form, random: () => number) {
  const width = MODEL_HEIGHT * form.aspect;
  const foot = MODEL_HEIGHT * form.foot;
  const size = form.mass * width;
  const tall = MODEL_HEIGHT - foot - 1.4 * size;
  // No crown is even: each model has a heavier side, some long limbs and some gaps
  const [heavy, waves] = [random() * 6.3, random() * 6.3];
  return Array.from({ length: form.masses }, (_, i) => {
    const t = Math.pow((i + 0.5) / form.masses, 0.9);
    const edge = Math.max(0, (outlineAt(form, t) * width) / 2 - size * 0.9);
    const angle = i * 2.39996 + random() * 0.9;
    const uneven = 1 + form.wild * (0.55 * Math.cos(angle - heavy) + 0.45 * Math.sin(3 * angle + waves + 5 * t) + 0.5 * (random() - 0.5));
    const reach = edge * uneven * (i % 4 === 3 ? 0.3 : 0.8 + 0.2 * random());
    const z = foot + 0.7 * size + t * tall * (1 + form.wild * 0.3 * (random() - 0.5));
    return { at: new THREE.Vector3(Math.cos(angle) * reach, Math.sin(angle) * reach, z), size: size * (1 + (0.35 + form.wild) * (random() - 0.4)) };
  });
}

/** The crown as many small leafy squares. They are lit like a rounded surface, which hides the squares. */
export function leafModel(form: Form, seed: number, squares: number, side: number): THREE.BufferGeometry {
  const all = masses(form, dice(seed));
  const random = dice(seed + 50);
  const width = MODEL_HEIGHT * form.aspect;
  const foot = MODEL_HEIGHT * form.foot;
  const heart = new THREE.Vector3(0, 0, foot + (MODEL_HEIGHT - foot) * 0.45);
  const count = Math.round(squares * form.dense);
  const [position, normal, uv, colour] = [3, 3, 2, 3].map((n) => new Float32Array(count * 4 * n));
  const index: number[] = [];
  const any = () => new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
  for (let i = 0; i < count; i++) {
    const { at, size } = all[i % all.length];
    const out = any();
    const middle = out.clone().multiplyScalar(size * (0.55 + 0.45 * random())).multiply(new THREE.Vector3(1, 1, 0.8)).add(at);
    const away = middle.clone().sub(heart).divide(new THREE.Vector3(width / 2, width / 2, (MODEL_HEIGHT - foot) / 2));
    const depth = Math.min(1, away.length());
    const lit = away.normalize().multiplyScalar(0.9).add(out.multiplyScalar(0.7)).add(new THREE.Vector3(0, 0, 0.25)).normalize();
    const face = lit.clone().multiplyScalar(0.7).add(any());
    const hanging = random() < form.hang;
    const long = side * (0.75 + 0.5 * random());
    const up = hanging ? new THREE.Vector3(0, 0, 1) : any();
    const right = new THREE.Vector3().crossVectors(up, face).normalize().multiplyScalar((long / 2) * (hanging ? 0.6 : 1));
    up.crossVectors(hanging ? face.setZ(0) : face, right).normalize().multiplyScalar((long / 2) * (hanging ? 1.7 : 1));
    if (hanging) middle.z = Math.max(foot * 0.5 + long, middle.z - long * 0.5);
    // Leaves inside and low in the crown get less light
    const shade = (0.6 + 0.4 * depth ** 1.5) * (0.86 + 0.14 * ((middle.z - foot) / (MODEL_HEIGHT - foot)));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
      const n = i * 4 + k;
      position.set([middle.x + a * right.x + b * up.x, middle.y + a * right.y + b * up.y, Math.max(0.3, middle.z + a * right.z + b * up.z)], n * 3);
      normal.set([lit.x, lit.y, lit.z], n * 3);
      uv.set([(a + 1) / 2, (b + 1) / 2], n * 2);
      colour.set([shade, shade, shade], n * 3);
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Where the limb to a leaf mass leaves the trunk. */
export function limbStart(form: Form, at: THREE.Vector3): THREE.Vector3 {
  const reach = Math.hypot(at.x, at.y);
  return new THREE.Vector3(0, 0, Math.min(MODEL_HEIGHT * 0.74, Math.max(MODEL_HEIGHT * form.foot * 0.85, at.z - reach * (0.25 + form.rise * 0.6))));
}

/** Limbs from the trunk to the leaf masses. */
export function limbModel(form: Form, seed: number): THREE.BufferGeometry {
  const sides = 5;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const { at, size } of masses(form, dice(seed))) {
    const reach = Math.hypot(at.x, at.y);
    if (reach < 0.6) continue;
    const start = limbStart(form, at);
    const bend = start.clone().lerp(at, 0.5).add(new THREE.Vector3(0, 0, 0.1 * reach * (1 - form.rise)));
    const line = new THREE.QuadraticBezierCurve3(start, bend, at);
    const thick = 0.05 + 0.012 * reach + 0.02 * size;
    const first = position.length / 3;
    for (let ring = 0; ring <= 4; ring++) {
      const middle = line.getPoint(ring / 4);
      const along = line.getTangent(ring / 4);
      const a = new THREE.Vector3(-along.y, along.x, 0).normalize();
      const b = new THREE.Vector3().crossVectors(along, a);
      const radius = thick * (1 - 0.2 * ring);
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * 2 * Math.PI;
        const p = middle.clone().addScaledVector(a, Math.cos(angle) * radius).addScaledVector(b, Math.sin(angle) * radius);
        position.push(p.x, p.y, p.z);
        uv.push(k / sides, ring);
        if (ring < 4 && k < sides) {
          const n = first + ring * (sides + 1) + k;
          index.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(position.map(() => 0.55), 3));   // in the crown's shade
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A trunk 1 unit tall with radius 1 a little above the ground, wider at the roots and thin at the top. */
export function trunkModel(sides: number): THREE.BufferGeometry {
  const profile = [[1.55, 0], [1.12, 0.03], [1, 0.08], [0.9, 0.28], [0.8, 0.45], [0.2, 1]].map(([r, z]) => new THREE.Vector2(r, z));
  const geometry = new THREE.LatheGeometry(sides > 6 ? profile : [profile[1], profile[5]].map((p, i) => p.setY(i)), sides).rotateX(Math.PI / 2);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, geometry.getAttribute("position").getZ(i) * 5);
  const shade = Array.from({ length: uv.count }, (_, i) => 1 - 0.42 * Math.min(1, Math.max(0, (geometry.getAttribute("position").getZ(i) - 0.08) / 0.3)));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(shade.flatMap((s) => [s, s, s]), 3));   // the crown shades its top
  return geometry;
}

/** A tuft of grass, a little under 1 unit tall. The same blades are drawn on three crossed squares. */
export function grassModel(): { geometry: THREE.BufferGeometry; picture: THREE.Texture } {
  const random = dice(77);
  const pen = canvas(128, 128);
  pen.fillStyle = "rgb(150,0,0)";
  pen.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    // Blades fan out from the middle, so no tuft ends in a straight edge
    const side = random() + random() - 1;
    const [x, lean, tall] = [64 + side * 34, side * 34 + (random() - 0.5) * 26, (50 + random() * 74) * (1 - 0.45 * Math.abs(side))];
    pen.fillStyle = `rgb(${Math.round(110 + 140 * random())},255,0)`;
    pen.beginPath();
    pen.moveTo(x - 2.4, 128);
    pen.quadraticCurveTo(x - 1.5, 128 - tall * 0.6, x + lean, 128 - tall);
    pen.quadraticCurveTo(x + 2.5, 128 - tall * 0.5, x + 2.4, 128);
    pen.fill();
  }
  const quads = [0, 1, 2].map((k) => new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5).rotateZ((k * Math.PI) / 3));
  const joined = new THREE.BufferGeometry();
  for (const name of ["position", "uv"]) {
    joined.setAttribute(name, new THREE.Float32BufferAttribute(quads.flatMap((q) => [...q.getAttribute(name).array]), name === "uv" ? 2 : 3));
  }
  // Lit from above like the lawn around it
  joined.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: 36 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  joined.setIndex(quads.flatMap((q, k) => [...q.getIndex()!.array].map((n) => n + k * 4)));
  return { geometry: joined, picture: new THREE.CanvasTexture(pen.canvas) };
}

/** A light, solid crown for trees too far away to show leaves, wrapped around the same leaf masses. */
export function farModel(form: Form, seed: number, phone: boolean): THREE.BufferGeometry {
  const all = masses(form, dice(seed));
  const geometry = new THREE.SphereGeometry(1, phone ? 9 : 12, phone ? 6 : 8).rotateX(Math.PI / 2);
  const position = geometry.getAttribute("position");
  const tones = new Float32Array(position.count * 3);
  const foot = MODEL_HEIGHT * form.foot;
  const half = (MODEL_HEIGHT - foot) / 2;
  const heart = new THREE.Vector3(0, 0, foot + half);
  const way = new THREE.Vector3();
  const to = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    way.fromBufferAttribute(position, i).multiply(new THREE.Vector3(MODEL_HEIGHT * form.aspect * 0.5, MODEL_HEIGHT * form.aspect * 0.5, half));
    const usual = way.length();
    way.normalize();
    // Follow the line from the heart of the crown to where it leaves the last mass
    let reach = usual * 0.62;
    for (const { at, size } of all) {
      to.copy(at).sub(heart);
      const along = to.dot(way);
      const rest = (size * 1.05) ** 2 - (to.lengthSq() - along * along);
      if (rest > 0) reach = Math.max(reach, along + Math.sqrt(rest));
    }
    reach = Math.min(reach, usual * 1.25);
    position.setXYZ(i, way.x * reach, way.y * reach, heart.z + way.z * reach);
    // Hollows between the masses and the underside are darker
    tones.fill((0.5 + 0.5 * Math.min(1, reach / usual)) * (0.74 + 0.26 * ((way.z + 1) / 2)), i * 3, i * 3 + 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(tones, 3));
  geometry.computeVertexNormals();
  return geometry;
}
