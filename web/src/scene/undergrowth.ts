/**
 * Shrubs, young trees and fallen leaves around the walker. Where the map records scrub they stand close together.
 * In the woods a few are spread between the trunks. No data lists them one by one, so each plant is illustrative.
 */
import * as THREE from "three";
import { leavesOn } from "../live/seasons.ts";
import { surroundings } from "./cover.ts";
import { leafMaterial, leafPictureOf, shadowOf, twigMaterial } from "./forest.ts";
import { type Bark, FORMS, type Form, type FormId } from "./forms.ts";
import type { GroundMap } from "./groundMap.ts";
import { leafModel, MODEL_HEIGHT } from "./treeModels.ts";
import { branchModel, skeleton, sprayModel } from "./winterTrees.ts";

const GAP = 2.3;   // metres between places where a shrub may stand
const dice = (a: number, b: number) => { const x = Math.sin(a * 269.5 + b * 183.3) * 43758.5453; return x - Math.floor(x); };

interface Plant {
  form: Form;
  /** Which leaves it follows through the year. */
  year: FormId;
  bark: Bark;
  leaves: number;
  side: number;
  /** Length of the sprays of twigs, at the size of the model. */
  twig: number;
  /** Metres, from the smallest to the tallest. */
  tall: [number, number];
  colours: string[];
}
const bush: Form = { ...FORMS.unknown, outline: [[0, 0.5], [0.3, 0.9], [0.6, 1], [0.85, 0.8], [1, 0.4]], foot: 0.02, aspect: 1.15, masses: 11, mass: 0.3, dense: 1, rise: 1.9, wild: 0.6, leaf: "small" };
const PLANTS: Record<"shrub" | "evergreen" | "sapling", Plant> = {
  shrub: { form: bush, year: "unknown", bark: "smooth", leaves: 90, side: 6.5, twig: 7, tall: [1, 2.3], colours: ["#5f7f38", "#6f8b45", "#4f7038"] },
  evergreen: { form: { ...bush, dense: 1.2, wild: 0.7, mass: 0.24, masses: 16, leaf: "oval" }, year: "evergreen", bark: "smooth", leaves: 110, side: 5.5, twig: 6, tall: [0.8, 1.9], colours: ["#2f4a2b", "#38532f", "#2b4430"] },
  // Young beeches and hornbeams keep some brown leaves through the winter
  sapling: { form: { ...FORMS.beech, masses: 16, mass: 0.22, foot: 0.12, wild: 0.4 }, year: "beech", bark: "smooth", leaves: 150, side: 2.9, twig: 4, tall: [1.8, 3.8], colours: ["#4f7a3c", "#5f8541"] },
};
type PlantId = keyof typeof PLANTS;

/** A fallen leaf, folded along its middle, about 1 unit long. */
function leafShape(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, -0.5, 0, 0.3, -0.12, 0.13, 0.22, 0.25, 0.1, 0, 0.5, 0.02, -0.22, 0.25, 0.1, -0.3, -0.12, 0.13], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, -0.3, 0, 0.95, -0.3, 0, 0.95, 0, 0, 1, 0.3, 0, 0.95, 0.3, 0, 0.95], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  return geometry;
}

export class Undergrowth {
  readonly group = new THREE.Group();
  private readonly reach: number;
  private readonly litterReach: number;
  private plants = {} as Record<PlantId, { leaves: THREE.InstancedMesh; branches: THREE.InstancedMesh; twigs: THREE.InstancedMesh }>;
  private litter: THREE.InstancedMesh;
  private ground: GroundMap;

  constructor(ground: GroundMap, phone: boolean) {
    this.ground = ground;
    this.reach = phone ? 32 : 52;
    this.litterReach = phone ? 9 : 14;
    const most = Math.ceil((Math.PI * this.reach ** 2) / GAP ** 2);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, tinted: boolean) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      if (tinted) mesh.setColorAt(0, new THREE.Color());
      mesh.count = 0;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    let seed = 40;
    for (const [id, { form, bark, leaves, side, twig }] of Object.entries(PLANTS) as [PlantId, Plant][]) {
      const bones = skeleton(form, ++seed, twig);
      const foliage = add(leafModel(form, seed, phone ? leaves * 0.6 : leaves, side), leafMaterial(form.leaf), true);
      foliage.geometry.setAttribute("leafage", new THREE.InstancedBufferAttribute(new Float32Array(most).fill(1), 1));
      foliage.castShadow = true;
      foliage.customDepthMaterial = shadowOf(leafPictureOf(form.leaf));
      const wood = add(branchModel({ ...bones, branches: bones.branches.filter((b) => b.level < 3) }),
        new THREE.MeshLambertMaterial({ color: 0x6d6254, vertexColors: true }), false);
      const twigs = add(sprayModel(bones, seed, 0.6), twigMaterial(bark), false);
      twigs.receiveShadow = false;
      twigs.renderOrder = 2;
      this.plants[id] = { leaves: foliage, branches: wood, twigs };
    }
    this.litter = new THREE.InstancedMesh(leafShape(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), Math.ceil(Math.PI * (this.litterReach / 0.26) ** 2));
    this.litter.setColorAt(0, new THREE.Color());
    this.litter.receiveShadow = true;
    this.litter.frustumCulled = false;
    this.group.add(this.litter);
  }

  /** `day` is the day of the year. */
  plant(x: number, y: number, day: number, clear = 0): void {
    const [matrix, turn, colour, other, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Color(), new THREE.Color(), new THREE.Vector3(0, 0, 1)];
    const meshes = Object.values(this.plants);
    for (const { leaves, branches, twigs } of meshes) leaves.count = branches.count = twigs.count = 0;
    for (let i = Math.ceil((x - this.reach) / GAP); i * GAP < x + this.reach; i++) {
      for (let j = Math.ceil((y - this.reach) / GAP); j * GAP < y + this.reach; j++) {
        const at = new THREE.Vector3((i + 0.9 * dice(i, j)) * GAP, (j + 0.9 * dice(j, i + 5)) * GAP, 0);
        const away = Math.hypot(at.x - x, at.y - y);
        if (away > this.reach || away < clear) continue;
        const kind = this.ground.kindAt(at.x, at.y);
        if (kind !== "wood" && kind !== "shrubs") continue;
        // Shrubs of a wood gather in thickets
        const thicket = dice(Math.floor(at.x / 13), Math.floor(at.y / 13));
        if (dice(i + 9, j + 3) > (kind === "shrubs" ? 0.72 : thicket > 0.6 ? 0.34 : 0.07)) continue;
        if (this.ground.near("path", at.x, at.y, 1.7) || this.ground.near("none", at.x, at.y, 1.2)) continue;
        const choice = dice(i + 2, j + 11);
        const id: PlantId = choice < 0.62 ? "shrub" : choice < 0.84 ? "evergreen" : "sapling";
        const { year, tall: [least, most], colours } = PLANTS[id];
        const chance = dice(j + 4, i + 1);
        // Plants grow while the walker comes closer, so none pops up
        const height = (least + (most - least) * chance) * Math.min(1, (this.reach - away) / 9 + 0.05);
        const wide = (height / MODEL_HEIGHT) * (0.85 + 0.4 * dice(i, j + 21));
        const leaves = leavesOn(day, year, undefined, chance);
        const share = id === "sapling" ? Math.max(leaves.share, day > 200 || day < 100 ? 0.28 : 0) : leaves.share;
        matrix.compose(at, turn.setFromAxisAngle(up, chance * 20), new THREE.Vector3(wide, wide, height / MODEL_HEIGHT));
        const plant = this.plants[id];
        const autumn = share > leaves.share ? 1 : leaves.turned;
        colour.set(colours[Math.floor(3 * dice(i + 7, j)) % colours.length]).lerp(other.set(share > leaves.share ? "#a3805a" : leaves.autumn), 0.9 * autumn).offsetHSL(0, 0, 0.07 * (chance - 0.5));
        if (share > 0.02) {
          plant.leaves.setMatrixAt(plant.leaves.count, matrix);
          plant.leaves.setColorAt(plant.leaves.count, colour);
          plant.leaves.geometry.getAttribute("leafage").setX(plant.leaves.count++, share);
        }
        plant.branches.setMatrixAt(plant.branches.count++, matrix);
        if (share < 0.95) plant.twigs.setMatrixAt(plant.twigs.count++, matrix);
      }
    }
    for (const { leaves, branches, twigs } of meshes) {
      leaves.instanceMatrix.needsUpdate = leaves.instanceColor!.needsUpdate = leaves.geometry.getAttribute("leafage").needsUpdate = true;
      branches.instanceMatrix.needsUpdate = twigs.instanceMatrix.needsUpdate = true;
    }
    this.scatter(x, y, matrix, turn, colour);
  }

  /** Single fallen leaves close to the walker. Snow covers them. */
  private scatter(x: number, y: number, matrix: THREE.Matrix4, turn: THREE.Quaternion, colour: THREE.Color): void {
    const [fallen, snow, gap] = [surroundings.season.value.x, surroundings.snow.value.x, 0.26];
    const tilt = new THREE.Euler();
    let n = 0;
    if (fallen > 0.05 && snow < 0.3) {
      for (let i = Math.ceil((x - this.litterReach) / gap); i * gap < x + this.litterReach; i++) {
        for (let j = Math.ceil((y - this.litterReach) / gap); j * gap < y + this.litterReach; j++) {
          const at = new THREE.Vector3((i + dice(i, j)) * gap, (j + dice(j, i + 5)) * gap, 0.012);
          const away = Math.hypot(at.x - x, at.y - y);
          if (away > this.litterReach) continue;
          const kind = this.ground.kindAt(at.x, at.y);
          const drift = dice(Math.floor(at.x / 1.9), Math.floor(at.y / 1.9));
          const usual = { none: 0, path: 0.12, wood: 0.85, shrubs: 0.85, lawn: 0.25 }[kind] * (0.4 + 1.1 * drift);
          const chance = dice(i + 3, j + 8);
          if (chance > fallen * usual) continue;
          const size = (0.07 + 0.07 * dice(j, i)) * Math.min(1, (this.litterReach - away) / 3);
          turn.setFromEuler(tilt.set(0.5 * (dice(i, j + 1) - 0.5), 0.5 * (dice(i + 1, j) - 0.5), 6.3 * dice(i + 6, j)));
          this.litter.setMatrixAt(n, matrix.compose(at, turn, new THREE.Vector3(size, size, size)));
          this.litter.setColorAt(n++, colour.set(["#8a5a2e", "#a57a3c", "#6e4a2b", "#b5924e"][Math.floor(4 * dice(j + 9, i))]));
        }
      }
    }
    this.litter.count = n;
    this.litter.instanceMatrix.needsUpdate = this.litter.instanceColor!.needsUpdate = true;
  }
}
