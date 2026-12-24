/**
 * All trees of the park. Each is drawn with leaves when it is close, with fewer and larger
 * leaves further away, and as a solid crown in the distance, so that 20,000 trees stay smooth.
 */
import * as THREE from "three";
import { grainPicture, LYING, surroundings } from "./cover.ts";
import { type Bark, FORMS, type Form, type FormId, type Leaf } from "./forms.ts";
import { BARK, barkPicture, farModel, leafModel, leafPicture, limbModel, MODEL_HEIGHT, trunkModel } from "./treeModels.ts";
import { ABOVE, BareTrees, branchModel, skeleton, sprayModel, sprayPicture } from "./winterTrees.ts";

export interface TreePlace { x: number; y: number; height: number; width: number; trunk: number; form: FormId }
export interface Detail {
  near: number; middle: number; far: number;
  /** Trees closer than this are left out. */
  clear?: number;
}

const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** Twigs are greyer than the bark of the trunk. */
const twigColour = (kind: Bark) => new THREE.Color(BARK[kind].ground).lerp(new THREE.Color("#6a6058"), kind === "red" ? 0.3 : 0.75);
const TRUNK_TOP = 0.78;   // the trunk ends inside the crown
const VARIANTS = 3;

/** How much of a tree a ray may hit: distance along the ray, or null. */
export function hitTree(tree: TreePlace, from: THREE.Vector3, along: THREE.Vector3): number | null {
  const foot = FORMS[tree.form].foot * tree.height;
  const half = new THREE.Vector3(tree.width / 2, tree.width / 2, (tree.height - foot) / 2);
  const o = from.clone().sub(new THREE.Vector3(tree.x, tree.y, foot + half.z)).divide(half);
  const d = along.clone().divide(half);
  const [a, b, c] = [d.dot(d), o.dot(d), o.dot(o) - 1];
  const root = b * b - a * c;
  if (root >= 0 && c > 0) {
    const t = (-b - Math.sqrt(root)) / a;
    if (t > 0) return t;
  }
  // The trunk, a little wider than it is so that it is easy to hit
  const [ox, oy, radius] = [from.x - tree.x, from.y - tree.y, tree.trunk + 0.15];
  const flat = along.x ** 2 + along.y ** 2;
  const side = ox * along.x + oy * along.y;
  const rest = side * side - flat * (ox * ox + oy * oy - radius * radius);
  if (rest < 0 || flat === 0) return null;
  const t = (-side - Math.sqrt(rest)) / flat;
  const z = from.z + t * along.z;
  return t > 0 && z > 0 && z < tree.height * TRUNK_TOP ? t : null;
}

/** Squares of leaves that are not out yet, or have fallen, shrink to nothing. */
const SHED = "\nif (fract(float(gl_VertexID / 4) * 0.618034) >= leafage) transformed = vec3(0.0);";
/** Screen dots let part of the light through distant crowns without leaves. */
const DOTS = "fract(vShift + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))";
/** Every tree and square moves the dots, so that crowns behind each other add up. */
const shift = (square: string) => `\nvShift = fract(instanceMatrix[3].x * 7.31 + ${square} * 0.381966);`;
const HAZE = `if (${DOTS} > vLeafage) discard;`;
const withLeafage = (vertex: string, then: string) => vertex
  .replace("#include <common>", "#include <common>\nattribute float leafage;\nvarying float vLeafage, vShift;")
  .replace("#include <begin_vertex>", `#include <begin_vertex>\nvLeafage = leafage;${shift("0.0")}${then}`);

/** Snow on the upper side of leaves, twigs and limbs. `upper` and `grain` are GLSL, 0 to 1. */
function snowOn(shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }, after: string, upper: string, grain: string): void {
  shader.uniforms.snow = surroundings.snow;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vUp;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nmat3 placed = mat3(instanceMatrix);\nvUp = normalize(placed * (normal / vec3(dot(placed[0], placed[0]), dot(placed[1], placed[1]), dot(placed[2], placed[2])))).z;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec2 snow; varying float vUp;${LYING}`)
    .replace(after, `${after}\ndiffuseColor.rgb = mix(diffuseColor.rgb, SNOW, lying(snow.y * ${upper}, ${grain}));`);
}

const pictures = new Map<Leaf, THREE.Texture>();
export function leafPictureOf(kind: Leaf): THREE.Texture {
  if (!pictures.has(kind)) pictures.set(kind, leafPicture(kind));
  return pictures.get(kind)!;
}

/** Sprays of leaves. The mesh needs a `leafage` for every plant. */
export function leafMaterial(kind: Leaf): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ alphaMap: leafPictureOf(kind), alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = withLeafage(shader.vertexShader, SHED);
    shader.fragmentShader = shader.fragmentShader
      // Small pictures of leaves lose their thin parts, so raise the cut-out with distance
      .replace("#include <alphamap_fragment>", `vec4 spray = texture2D(alphaMap, vAlphaMapUv);
        vec2 step2 = fwidth(vAlphaMapUv) * ${256}.0;
        float level = max(0.0, log2(max(step2.x, step2.y)));
        diffuseColor.a *= min(1.0, spray.g * (1.0 + level * 0.3));
        diffuseColor.rgb *= 0.5 + 1.0 * spray.r;`)
      // Both sides of a square are lit as the crown's surface
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
    snowOn(shader, "diffuseColor.rgb *= 0.5 + 1.0 * spray.r;", "smoothstep(-0.2, 0.8, vUp)", "spray.r");
  };
  return material;
}

// Twigs are blended with what is behind them. All have about the same colour, so their order hardly shows
const twigs = new Map<Bark, THREE.Material>();
let twigsOf: THREE.Texture | undefined;
export function twigMaterial(kind: Bark): THREE.Material {
  if (!twigs.has(kind)) {
    const material = new THREE.MeshLambertMaterial({ color: twigColour(kind), alphaMap: twigsOf ??= sprayPicture(), alphaTest: 0.03, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.eye = surroundings.eye;
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 eye;")
        .replace("#include <alphamap_fragment>", `diffuseColor.a *= min(1.0, 1.3 * texture2D(alphaMap, vAlphaMapUv).r) * (1.0 - 0.55 * ${ABOVE});`)
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
      snowOn(shader, "texture2D(alphaMap, vAlphaMapUv).r);", "(0.5 + 0.32 * vUp)", "0.45");
    };
    twigs.set(kind, material);
  }
  return twigs.get(kind)!;
}

/** Shadows have to lose the same leaves. */
export function shadowOf(picture: THREE.Texture | null): THREE.Material {
  const material = new THREE.MeshDepthMaterial(picture ? { alphaMap: picture, alphaTest: 0.5 } : {});
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = withLeafage(shader.vertexShader, picture ? SHED : "");
    if (!picture) shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLeafage, vShift;").replace("#include <map_fragment>", HAZE);
  };
  material.customProgramCacheKey = () => `shed ${!!picture}`;
  return material;
}

/** Discs that darken the ground. The matrix holds place, width of the shade and radius of the trunk. */
function rootShade(): THREE.InstancedMesh {
  const material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 stem; varying vec3 vDisc; varying vec2 vStem;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDisc = vec3(position.xy * instanceMatrix[0][0], 1.0 - smoothstep(70.0, 120.0, distance(instanceMatrix[3].xy, cameraPosition.xy)));\nvStem = stem;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vDisc; varying vec2 vStem;")
      .replace("#include <opaque_fragment>", `
        float out2 = length(vDisc.xy), wide = vStem.y;
        float foot = 0.42 * (1.0 - smoothstep(vStem.x * 1.1, vStem.x * 1.6 + 1.1, out2));
        float crown = 0.2 * pow(max(0.0, 1.0 - out2 / wide), 1.3);
        gl_FragColor = vec4(vec3(1.0 - (foot + crown - foot * crown) * vDisc.z), 1.0);`)
      .replace("#include <colorspace_fragment>", "").replace("#include <tonemapping_fragment>", "");
  };
  const geometry = new THREE.CircleGeometry(1, 16);
  geometry.setAttribute("stem", new THREE.InstancedBufferAttribute(new Float32Array(1500 * 2), 2));
  const mesh = new THREE.InstancedMesh(geometry, material, 1500);
  mesh.renderOrder = -10;   // over the ground, under all that stands on it
  mesh.frustumCulled = mesh.visible = false;
  return mesh;
}

export class Forest {
  readonly group = new THREE.Group();
  private matrices: Float32Array;
  private trunkMatrices: Float32Array;
  private colours: Float32Array;
  private leafage: Float32Array;
  private meshes: THREE.InstancedMesh[] = [];
  private leaves = new Map<FormId, { near: THREE.InstancedMesh[]; limbs: THREE.InstancedMesh[]; branches: THREE.InstancedMesh[]; twigs: THREE.InstancedMesh[]; middle: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] }>();
  private trunks = new Map<Bark, THREE.InstancedMesh>();
  private farTrunks!: THREE.InstancedMesh;
  /** Soft shade on the ground around the trunks and under the crowns, for walking. */
  readonly roots: THREE.InstancedMesh;
  private bare!: BareTrees;
  private pages = new Map<FormId, number>();   // the first portrait of each form
  private tints: THREE.Color[] = [];

  constructor(readonly trees: TreePlace[], phone: boolean) {
    this.matrices = new Float32Array(trees.length * 16);
    this.trunkMatrices = new Float32Array(trees.length * 16);
    this.colours = new Float32Array(trees.length * 3).fill(1);
    this.leafage = new Float32Array(trees.length).fill(1);
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    trees.forEach((tree, i) => {
      const at = new THREE.Vector3(tree.x, tree.y, 0);
      // No tree stands quite upright or is quite round
      const [side, lean] = [noise(i + 0.3) * 6.3, 0.06 * noise(i + 0.6) ** 2];
      turn.setFromAxisAngle(new THREE.Vector3(Math.cos(side), Math.sin(side), 0), lean).multiply(new THREE.Quaternion().setFromAxisAngle(up, noise(i) * 6.3));
      const oval = 1 + 0.24 * (noise(i + 0.8) - 0.5);
      const wide = tree.width / (MODEL_HEIGHT * FORMS[tree.form].aspect);
      matrix.compose(at, turn, new THREE.Vector3(wide * oval, wide / oval, tree.height / MODEL_HEIGHT)).toArray(this.matrices, i * 16);
      matrix.compose(at, turn, new THREE.Vector3(tree.trunk, tree.trunk, tree.height * TRUNK_TOP)).toArray(this.trunkMatrices, i * 16);
    });
    this.build(phone);
    this.roots = rootShade();
    this.group.add(this.roots);
    this.tints = trees.map(({ form }, i) => twigColour(FORMS[form].bark).multiplyScalar(0.85 + 0.3 * noise(i + 0.2)));
  }

  private build(phone: boolean): void {
    const counts = new Map<FormId, number>();
    for (const { form } of this.trees) counts.set(form, (counts.get(form) ?? 0) + 1);
    const barks = new Map<Bark, THREE.Material>();
    const solidShadow = shadowOf(null);
    const barkMaterial = (kind: Bark) => {
      if (!barks.has(kind)) {
        const material = new THREE.MeshLambertMaterial({ map: barkPicture(kind), vertexColors: true });
        material.onBeforeCompile = (shader) => snowOn(shader, "#include <color_fragment>", "smoothstep(0.1, 0.7, vUp)", "0.3");
        barks.set(kind, material);
      }
      return barks.get(kind)!;
    };
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    solid.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { grainMap: { value: grainPicture() }, eye: surroundings.eye });
      shader.vertexShader = withLeafage(shader.vertexShader, "").replace("#include <common>", "#include <common>\nvarying vec3 vSpot, vOut;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vSpot = (instanceMatrix * vec4(position, 1.0)).xyz;
          vOut = mat3(instanceMatrix) * normal;`);
      // Clumps of leaves tilt the light, darken the gaps between them and fray the outline
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D grainMap; uniform vec3 eye; varying vec3 vSpot, vOut; varying float vLeafage, vShift;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          ${HAZE}
          diffuseColor.rgb = mix(vec3(0.125, 0.105, 0.088), diffuseColor.rgb, smoothstep(0.0, 0.6, vLeafage));
          vec3 out2 = normalize(vOut);
          vec3 share = pow(abs(out2), vec3(3.0)); share /= share.x + share.y + share.z;
          vec4 clump = texture2D(grainMap, vSpot.yz / 10.0) * share.x + texture2D(grainMap, vSpot.xz / 10.0) * share.y + texture2D(grainMap, vSpot.xy / 10.0) * share.z;
          vec4 leaf = texture2D(grainMap, vSpot.yz / 5.0) * share.x + texture2D(grainMap, vSpot.xz / 5.0) * share.y + texture2D(grainMap, vSpot.xy / 5.0) * share.z;
          vec3 gaze = eye - vSpot;
          float rim = dot(out2, normalize(gaze));
          if (rim < 0.42 * leaf.a + 0.25 * clump.a - 0.16) discard;
          diffuseColor.rgb *= (0.26 + 0.7 * clump.a + 0.8 * leaf.a) * (0.8 + 0.4 * clump.b);
          // Bare crowns hold less than evergreen ones
          float held = mix(0.4 + 0.5 * smoothstep(-0.7, 0.7, out2.z), smoothstep(-0.3, 0.8, out2.z), vLeafage);`)
        .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
          vec3 tilt = vec3(clump.r, clump.g, 0.5) - 0.5 + 0.7 * (vec3(leaf.g, leaf.r, 0.5) - 0.5);
          normal = normalize(normal + 1.9 * (viewMatrix * vec4(tilt, 0.0)).xyz);`);
      snowOn(shader, "out2.z), vLeafage);", "held", "0.5 * leaf.a + 0.5 * clump.b");
    };
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, tinted = true, shadow?: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      if (shadow) {
        geometry.setAttribute("leafage", new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1));
        mesh.customDepthMaterial = shadow;
      }
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
      return mesh;
    };
    const bare: { form: Form; skeletons: ReturnType<typeof skeleton>[] }[] = [];
    for (const [id, count] of counts) {
      const form: Form = FORMS[id];
      const material = leafMaterial(form.leaf);
      const shadow = shadowOf(leafPictureOf(form.leaf));
      const close = Math.min(count, 600);
      const variants = Array.from({ length: VARIANTS }, (_, v) => v + 1);
      const skeletons = variants.map((v) => skeleton(form, v));
      this.pages.set(id, VARIANTS * bare.length);
      bare.push({ form, skeletons });
      this.leaves.set(id, {
        near: variants.map((v) => add(leafModel(form, v, phone ? 380 : 760, 1.7), material, close, true, shadow)),
        limbs: variants.map((v) => add(limbModel(form, v), barkMaterial(form.bark), close, false)),
        branches: skeletons.map((s) => add(branchModel(s), barkMaterial(form.bark), close, false)),
        twigs: skeletons.map((s, v) => {
          const mesh = add(sprayModel(s, v, phone ? 0.6 : 1), twigMaterial(form.bark), close, false);
          mesh.renderOrder = 2;
          mesh.castShadow = mesh.receiveShadow = false;   // the branches cast enough
          return mesh;
        }),
        middle: variants.map((v) => add(leafModel(form, v, phone ? 90 : 170, 3.1), material, Math.min(count, 2000), true, shadow)),
        far: variants.map((v) => add(farModel(form, v, phone), solid, Math.ceil(count / 2) + 50, true, solidShadow)),
      });
      if (!this.trunks.has(form.bark)) this.trunks.set(form.bark, add(trunkModel(10), barkMaterial(form.bark), 6000, false));
    }
    this.bare = new BareTrees(bare, this.trees.length, phone);
    this.group.add(this.bare.mesh);
    this.farTrunks = add(trunkModel(5), new THREE.MeshLambertMaterial({ color: 0x5a4a3a }), this.trees.length, false);
  }

  setColour(index: number, colour: THREE.Color): void {
    colour.toArray(this.colours, index * 3);
  }

  setLeafage(index: number, share: number): void {
    this.leafage[index] = share;
  }

  /** Chooses how to draw every tree for someone looking from this point. */
  arrange(eye: THREE.Vector3, { near, middle, far, clear = 0 }: Detail): void {
    for (const mesh of this.meshes) mesh.count = 0;
    const put = (mesh: THREE.InstancedMesh, i: number, from: Float32Array): boolean => {
      if (mesh.count >= mesh.instanceMatrix.count) return false;
      const n = mesh.count++;
      const [matrix, colour] = [mesh.instanceMatrix.array, mesh.instanceColor?.array];
      for (let k = 0; k < 16; k++) matrix[n * 16 + k] = from[i * 16 + k];
      if (colour) for (let k = 0; k < 3; k++) colour[n * 3 + k] = this.colours[i * 3 + k];
      return true;
    };
    const leafy = (mesh: THREE.InstancedMesh, i: number): boolean => {
      if (this.leafage[i] < 0.02) return true;
      if (!put(mesh, i, this.matrices)) return false;
      mesh.geometry.getAttribute("leafage").array[mesh.count - 1] = this.leafage[i];
      return true;
    };
    const bare: [number, number][] = [];
    let roots = 0;
    const stems = this.roots.geometry.getAttribute("stem");
    const disc = new THREE.Matrix4();
    for (let i = 0; i < this.trees.length; i++) {
      const { x, y, height, form } = this.trees[i];
      if (height < 1) continue;   // the register holds a few trees without a height
      const away = Math.hypot(x - eye.x, y - eye.y, Math.max(0, eye.z - height));
      if (away > far || away < clear) continue;
      const models = this.leaves.get(form)!;
      const v = i % VARIANTS;
      if (this.roots.visible && away < 120 && roots < stems.count) {
        const wide = Math.max(this.trees[i].width * 0.55, 1.5);
        this.roots.setMatrixAt(roots, disc.makeScale(wide, wide, 1).setPosition(x, y, 0));
        stems.setXY(roots++, this.trees[i].trunk, wide);
      }
      const open = this.leafage[i] < 0.95;   // branches show
      let close = false;
      if (away < near && leafy(models.near[v], i) && put((open ? models.branches : models.limbs)[v], i, this.matrices)) {
        if (open) put(models.twigs[v], i, this.matrices);
        close = true;
      } else {
        if (open) bare.push([away, i]);
        if (away < middle) close = leafy(models.middle[v], i);
        if (!close) leafy(models.far[v], i);
      }
      if (!(close && put(this.trunks.get(FORMS[form].bark)!, i, this.trunkMatrices))) put(this.farTrunks, i, this.trunkMatrices);
    }
    this.roots.count = roots;
    this.roots.instanceMatrix.needsUpdate = stems.needsUpdate = true;
    this.bare.clear();
    for (const [, i] of bare.sort((a, b) => b[0] - a[0])) {
      const { form } = this.trees[i];
      this.bare.put(this.trees[i], this.pages.get(form)! + (i % VARIANTS), this.leafage[i], noise(i + 0.9) > 0.5, this.tints[i]);
    }
    this.bare.done();
    for (const mesh of this.meshes) {
      for (const data of [mesh.instanceMatrix, mesh.instanceColor, mesh.geometry.getAttribute("leafage") as THREE.InstancedBufferAttribute | undefined]) {
        if (!data) continue;
        data.clearUpdateRanges();
        if (mesh.count) data.addUpdateRange(0, mesh.count * data.itemSize);
        data.needsUpdate = true;
      }
      mesh.visible = mesh.count > 0;
    }
  }
}
