/** The ground: lawns, woodland floor and water for both 3D views, with paths, roads and blades of grass for walking. */
import type { Feature, FeatureCollection, LineString, MultiPolygon, Polygon } from "geojson";
import * as THREE from "three";
import { smoothLines } from "../data/curve.ts";
import { type Area, type Ground, boxOf, inside, type Spot } from "../walk/walk.ts";
import { besideBridges } from "./bridges.ts";
import { Cover, coverMaterial, grainPicture, HEAD, LYING, PLANTS, SNOWFALL, surroundings } from "./cover.ts";
import { GroundMap } from "./groundMap.ts";
import { bandShape, dashShape, kerbMaterial, paintMaterial, pathMaterial, roadMaterial } from "./pathModels.ts";
import { laneMarks } from "./roadMarks.ts";
import { buildShore } from "./shore.ts";
import { grassModel } from "./treeModels.ts";
import { Undergrowth } from "./undergrowth.ts";

export type Shapes = FeatureCollection<Polygon | MultiPolygon | LineString, Record<string, string | number>>;
export interface CoverFiles { boundary: Shapes; vegetation: Shapes; water: Shapes; streams: Shapes }
export interface GroundFiles extends CoverFiles { paths: Shapes; roads: Shapes; buildings: Shapes; green: Shapes }
type Local = (lonLat: number[]) => THREE.Vector3;

/** Typical widths in metres. The map data has no widths, so these are illustrative. */
const PATH_WIDTH: Record<string, number> = { footway: 3, path: 1.8, steps: 2.5, service: 4, track: 3, cycleway: 2.5 };
const ROAD_WIDTH: Record<string, number> = { trunk: 13, primary: 13, secondary: 11, tertiary: 9, residential: 7, unclassified: 7, living_street: 6 };

const KERB = 0.3;   // width of the kerb strip beside a road, a usual size

const flat = (at: THREE.Vector3): Spot => [at.x, at.y];
export function areas(features: Feature<Polygon | MultiPolygon | LineString>[], local: Local): Area[] {
  return features.flatMap(({ geometry }) => {
    if (geometry.type === "LineString") return [];
    return (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates)
      .map((area) => area.map((ring) => ring.map((p) => flat(local(p)))));
  });
}
const lines = (features: Shapes["features"], local: Local, width: Record<string, number>, usual: number) =>
  features.filter((f): f is Feature<LineString, Record<string, string | number>> => f.geometry.type === "LineString")
    .map((f) => ({ line: f.geometry.coordinates.map((p) => flat(local(p))), width: width[f.properties.class] ?? usual, surface: String(f.properties.surface ?? ""), name: String(f.properties.name ?? "") }));

/** Both the drawing and the walker need the bends, so they are worked out once. */
const bent = new WeakMap<object, (ReturnType<typeof lines>)>();

/** The paths with their corners rounded. Over water they stay straight, as the bridges are. */
function bentPaths(files: GroundFiles, local: Local, water: Area[]) {
  const known = bent.get(files.paths);
  if (known) return known;
  const boxed = water.map((area) => ({ area, box: boxOf(area[0]) }));
  const wet = (spot: Spot) => boxed.some(({ area, box: [w, s, e, n] }) => spot[0] >= w && spot[0] <= e && spot[1] >= s && spot[1] <= n && inside(spot, area));
  const paths = smoothLines(lines(files.paths.features, local, PATH_WIDTH, 2), (a, b) =>
    [0.05, 0.35, 0.65, 0.95].some((t) => wet([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])));
  bent.set(files.paths, paths);
  return paths;
}

/** What the walker bumps into. */
export function walkable(files: GroundFiles, local: Local, trunks: Ground["trunks"]): Ground {
  const water = areas([...files.water.features, ...files.streams.features], local);
  return {
    buildings: areas(files.buildings.features, local),
    water,
    paths: bentPaths(files, local, water),
    trunks,
  };
}

function areaShape(all: Area[]): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(all.map(([outer, ...holes]) => {
    const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
    shape.holes = holes.map((ring) => new THREE.Path(ring.map(([x, y]) => new THREE.Vector2(x, y))));
    return shape;
  }));
}

const REACH = 24;    // metres around the walker that have blades of grass
const GAP = 0.36;    // metres between tufts
const dice = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Blades of grass around the walker. They are decoration: no data says how tall the grass is. */
class Grass {
  readonly mesh: THREE.InstancedMesh;
  private ground: GroundMap;

  constructor(ground: GroundMap, cover: Cover) {
    this.ground = ground;
    const { geometry, picture: blades } = grassModel();
    const material = new THREE.MeshLambertMaterial({ alphaMap: blades, alphaTest: 0.4, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, surroundings, cover.uniforms, { grainMap: { value: grainPicture() }, shown: { value: new THREE.Vector3(1, 1, 1) } });
      // Tufts grow as they come closer, so none pops up
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 snow;\nvarying vec3 vSpot;").replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.z *= 1.0 - 0.75 * snow.x;   // only the tips look out of the snow
        transformed.z *= 1.0 - smoothstep(${REACH * 0.4}, ${REACH - 5}.0, distance(instanceMatrix[3].xy, cameraPosition.xy));
        vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      // Each blade starts in the colour of the ground below it and gets its own towards the tip
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}${LYING}`)
        .replace("#include <alphamap_fragment>", `
          vec4 spray = texture2D(alphaMap, vAlphaMapUv);
          vec3 own = diffuseColor.rgb * (0.45 + 0.9 * spray.r);
          { ${PLANTS}${SNOWFALL} }
          diffuseColor.rgb = mix(diffuseColor.rgb, own, (0.6 - 0.35 * snow.x) * smoothstep(0.05, 0.8, vAlphaMapUv.y));
          diffuseColor.a *= spray.g;`)
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
    };
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.ceil((2 * REACH) / GAP + 1) ** 2);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  plant(x: number, y: number): void {
    const [matrix, turn, colour, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Color(), new THREE.Vector3(0, 0, 1)];
    const [rest, resting] = [new THREE.Color(), surroundings.season.value.y];
    let n = 0;
    for (let i = Math.ceil((x - REACH) / GAP); i * GAP < x + REACH; i++) {
      for (let j = Math.ceil((y - REACH) / GAP); j * GAP < y + REACH; j++) {
        const at = new THREE.Vector3((i + dice(i, j)) * GAP, (j + dice(j, i + 5)) * GAP, 0);
        if ((at.x - x) ** 2 + (at.y - y) ** 2 > REACH ** 2) continue;
        const kind = this.ground.kindAt(at.x, at.y);
        const lawn = kind === "lawn";
        const chance = dice(i + 9, j + 3);
        if (kind === "none" || kind === "path") continue;
        if (!lawn) {
          // On woodland floors tufts stand in loose groups, with litter between them
          const group = dice(Math.floor(at.x / 3.7), Math.floor(at.y / 3.7));
          if (group < 0.62 || chance > 0.34) continue;
        }
        turn.setFromAxisAngle(up, chance * 20);
        const tall = lawn ? 0.07 + 0.1 * dice(j, i) : 0.1 + 0.2 * dice(j, i);
        const wide = 0.32 + 0.24 * dice(j + 2, i);
        this.mesh.setMatrixAt(n, matrix.compose(at, turn, new THREE.Vector3(wide, wide, tall)));
        this.mesh.setColorAt(n++, colour.set(lawn ? "#86a04c" : "#5f7d3a").lerp(rest.set(lawn ? "#7f8650" : "#7a7146"), 0.75 * resting).offsetHSL(0.03 * (chance - 0.5), 0, 0.08 * (dice(i, j + 7) - 0.5)));
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }
}

const covered = (files: CoverFiles, local: Local, ...kinds: string[]) =>
  areas(files.vegetation.features.filter((f) => kinds.includes(String(f.properties.cover))), local);

/** Reads the mapped outlines into the picture that paints the ground. `cell` is the size of a pixel in metres. */
export function buildCover(files: CoverFiles, local: Local, cell: number): { cover: Cover; rivers: THREE.BufferGeometry } {
  const [streams, water] = [areas(files.streams.features, local), areas(files.water.features, local)];
  const cover = new Cover(areas(files.boundary.features, local), covered(files, local, "grass"), covered(files, local, "woodland"),
    covered(files, local, "shrubs"), [...streams, ...water], cell);
  return { cover, rivers: areaShape(streams) };
}

export interface GroundScene { group: THREE.Group; map: GroundMap; paths: ReturnType<typeof bentPaths>; plant: (x: number, y: number, day: number, clear?: number) => void }

export function buildGround(files: GroundFiles, local: Local, { cover, rivers }: ReturnType<typeof buildCover>, small: boolean, planted: (x: number, y: number) => boolean): GroundScene {
  const group = new THREE.Group();
  // Later layers cover earlier ones. Nothing is below the ground, so depth is not needed.
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = -50 + group.children.length;
    group.add(mesh);
  };
  /** Plain ground outside the park. */
  const grit = (colour: string) => {
    const material = new THREE.MeshLambertMaterial({ color: colour, depthTest: false, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { grainMap: { value: grainPicture() }, snow: surroundings.snow });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D grainMap; uniform vec2 snow; varying vec3 vSpot;${LYING}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb *= 0.62 + 0.36 * texture2D(grainMap, vSpot.xy / 14.0).b + 0.24 * texture2D(grainMap, vSpot.yx / 3.1).a + 0.24 * texture2D(grainMap, vSpot.xy / 0.9).a;
          diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, lying(snow.x, 0.6 * texture2D(grainMap, vSpot.xy / 14.0).b + 0.4 * texture2D(grainMap, vSpot.yx / 3.1).a));`);
    };
    material.customProgramCacheKey = () => "grit";
    return material;
  };
  const all = { value: new THREE.Vector3(1, 1, 1) };
  add(new THREE.PlaneGeometry(9000, 7000), grit("#a8a294"));
  add(areaShape(areas(files.green.features, local)), grit("#7f9550"));   // lawns outside the park
  add(rivers, coverMaterial(null, all, true));
  add(cover.sheet(), coverMaterial(cover, all, true));
  const water = areas([...files.water.features, ...files.streams.features], local);
  const roads = lines(files.roads.features, local, ROAD_WIDTH, 4);
  // Bridges have open spans, so no way is drawn on the water below them
  const beside = <T extends { line: Spot[] }>(ways: T[]): T[] => ways.flatMap((way) => besideBridges(way.line).map((line) => ({ ...way, line })));
  const dryRoads = beside(roads);
  // All kerbs first, then all roads on top, so that no kerb crosses a junction
  add(bandShape(dryRoads.map((road) => ({ ...road, width: road.width + 2 * KERB }))), kerbMaterial());
  add(bandShape(dryRoads), roadMaterial());
  add(dashShape(laneMarks(dryRoads)), paintMaterial());
  const paths = bentPaths(files, local, water);
  const dryPaths = beside(paths);
  for (const surface of new Set(paths.map((p) => p.surface))) add(bandShape(dryPaths.filter((p) => p.surface === surface), [...dryPaths, ...dryRoads]), pathMaterial(surface));
  const map = new GroundMap({
    park: areas(files.boundary.features, local), lawn: covered(files, local, "grass"), wood: covered(files, local, "woodland"),
    shrubs: covered(files, local, "shrubs"), bare: [...water, ...areas(files.buildings.features, local)], bands: [...paths, ...roads],
  }, planted);
  const grass = new Grass(map, cover);
  const undergrowth = new Undergrowth(map, small);
  group.add(grass.mesh, undergrowth.group, ...buildShore(water, cover, map));
  return { group, map, paths, plant: (x, y, day, clear) => { grass.plant(x, y); undergrowth.plant(x, y, day, clear); } };
}

/** A sky that is brighter at the horizon, with the sun in its real place. */
export function buildSky() {
  const uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 0, 1) }, shine: { value: 0 }, cloud: { value: 0 }, grainMap: { value: grainPicture() } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 top, horizon, sun; uniform float shine, cloud; uniform sampler2D grainMap; varying vec3 vWay;
      void main() {
        vec3 way = normalize(vWay);
        float near = max(0.0, dot(way, sun));
        vec3 colour = mix(horizon, top, pow(clamp(way.z, 0.0, 1.0), 0.55));
        // Clouds on a layer overhead, closer together towards the horizon. Their shapes are illustrative
        vec2 above = way.xy / (max(way.z, 0.0) + 0.14);
        float billow = 0.55 * texture2D(grainMap, above * 0.045).b + 0.3 * texture2D(grainMap, above.yx * 0.11 + 0.3).b + 0.15 * texture2D(grainMap, above * 0.31).b;
        float veil = smoothstep(0.62 - 0.35 * cloud, 0.8 - 0.1 * cloud, billow) * smoothstep(0.0, 0.25, way.z);
        vec3 white = mix(horizon * 1.12, vec3(1.0), 0.25 * shine);
        colour = mix(colour, mix(white, top * 0.92, 0.55 * cloud * smoothstep(0.45, 0.65, billow)), veil * (0.55 + 0.25 * cloud));
        colour += shine * (vec3(1.0, 0.9, 0.7) * (smoothstep(0.9997, 0.9999, near) + 0.25 * pow(near, 200.0) + 0.1 * pow(near, 12.0)));
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
