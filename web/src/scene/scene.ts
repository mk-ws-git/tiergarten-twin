/**
 * The 3D scene: official buildings, trees and sunlight, drawn by Three.js inside the
 * MapLibre map. Positions are metres east, north and up from one origin in the park,
 * so sizes and shadows are true to scale.
 */
import type { FeatureCollection, Point } from "geojson";
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre } from "maplibre-gl";
import * as THREE from "three";
import { load, read } from "../data/data.ts";
import { aimLikePhoto, type PhotoView } from "../history/photos.ts";
import type { Moving } from "../live/liveLayer.ts";
import { groundOn, leavesOn } from "../live/seasons.ts";
import { type TreeColour, treeSwatch } from "../map/layers.ts";
import { PLACES } from "../places/places.ts";
import { areaPath, type Chart, linePath } from "../walk/chart.ts";
import { boxOf, type Spot, WalkWorld } from "../walk/walk.ts";
import { bridgeHeight, standOn } from "./bridges.ts";
import { buildingsMesh } from "./buildings.ts";
import { buildBusStops, type BusStops } from "./busStops.ts";
import { coverMaterial, surroundings } from "./cover.ts";
import { FlowerBeds } from "./flowerModels.ts";
import type { FlowerFile } from "./flowers.ts";
import { Forest, hitTree, type TreePlace } from "./forest.ts";
import { crownRatios, formOf, leafColour, shaded } from "./forms.ts";
import { buildFurniture } from "./furniture.ts";
import { areas, buildCover, buildGround, buildSky, type CoverFiles, type GroundFiles, type GroundScene, type Shapes, walkable } from "./ground.ts";
import { LampPosts, type Lamps } from "./lampPosts.ts";
import { isMonument, monumentMaterial, monumentObstacles, sculpt, SHAPED, touchesMonument } from "./monuments.ts";
import { describe, type RailwayFile, type TrackFile } from "./railway.ts";
import { RailwayModel } from "./railwayLook.ts";
import { css, skyColours } from "./sky.ts";
import { VehicleModels } from "./vehicleModels.ts";
import type { BuildingFile } from "./walls.ts";

interface SceneFile {
  placement: { origin: number[]; east: number[]; north: number[]; up: number };
  crown_per_height: number;
  estimated_trees: number[];
}
type Collection = FeatureCollection<Point, Record<string, string | number>>;

export type TreeSwatch = (tree: Record<string, string | number>) => string;

export type Hit =
  | { kind: "tree"; index: number; properties: Record<string, string | number> }
  | { kind: "building" | "monument" | "bed" | "railway"; index: number; properties: Record<string, string | number> };

/** A walker: metres from the scene's origin, compass direction and tilt of the head in degrees. */
export interface Pose { x: number; y: number; heading: number; tilt: number; /** The camera of an old photo instead of a walker's eyes. */ photo?: PhotoView }

// Haze that grows quickly over the first hundred metres but never swallows a landmark at the end of an avenue
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.68 * (1.0 - exp(-fogDensity * vFogDepth)));
#endif`;

const EYE = 1.7;
/** Metres around the camera of an old photo without trees and shrubs: its place is not known well enough to say which of them would hide the view. */
const CLEAR = 8;
const RAD = Math.PI / 180;

export interface Light { elevation: number; azimuth: number; cloud: number }

/** Files that the scene, the walk and the map share, so they are kept. */
const OUTLINES = ["boundary", "vegetation", "water", "context_water"];
/** Lets the page answer taps between two long pieces of work. */
const breath = () => new Promise<void>((resolve) => { setTimeout(resolve); });
const phone = () => Math.min(window.innerWidth, window.innerHeight) < 600;
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const ramp = (x: number, from: number, to: number) => Math.min(1, Math.max(0, (x - from) / (to - from)));

export class ParkScene implements CustomLayerInterface {
  id = "scene";
  type = "custom" as const;
  renderingMode = "3d" as const;

  private map!: MapLibre;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private place = new THREE.Matrix4();
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private sky = new THREE.HemisphereLight(0xffffff, 0x8a8f70, 1);
  private shade = new THREE.ShadowMaterial({ depthWrite: false });
  private uniforms = { night: { value: 0 }, chosen: { value: -1 } };
  private buildings?: THREE.Mesh;
  private railway!: RailwayModel;
  private monuments: { mesh: THREE.Mesh; chosen: { value: number } }[] = [];
  private forest!: Forest;
  private flowers!: FlowerBeds;
  private busStops!: THREE.Group;
  private vehicles = new VehicleModels();
  private lamps!: LampPosts;
  private walkCamera = new THREE.PerspectiveCamera(62, 1, 0.15, 6000);
  private pose: Pose | null = null;
  private standing = 0;   // height of the bridge below the walker
  private walkGround?: GroundScene;
  private cover!: ReturnType<typeof buildCover>;
  private shown = { value: new THREE.Vector3(1, 1, 1) };   // plants, water
  /** Ground for the view from above. The map draws these below its paths, labels and overlays. */
  readonly grounds: { layer: CustomLayerInterface; before: string }[] = [];
  /** Off while a photo is the background. */
  painted = true;
  private furniture: Collection["features"] = [];
  /** The park for the key map, once a walk has begun. */
  chart: Chart | null = null;
  /** Ponds and sights that tell a walker where they are. */
  landmarks: { name: string; at: Spot[]; reach: number }[] = [];
  private heaven = buildSky();
  private haze = new THREE.FogExp2(0xffffff, 0.004);
  private flat!: THREE.Mesh;
  private arranged = new THREE.Vector3(Infinity, 0, 0);
  private inverse = new THREE.Matrix4();
  private sunWay = new THREE.Vector3(0, 0, 1);
  private trees: Collection["features"] = [];
  private vehiclesShown = false;
  private records: BuildingFile["buildings"] = [];
  private chosenTree = -1;
  private colouring: TreeColour = "plain";
  private swatch: TreeSwatch | null = null;
  private day = 190;
  private snow: [number, number] = [0, 0];
  private light: Light = { elevation: 30, azimuth: 180, cloud: 0 };

  /** Downloads and builds everything. Call once, before adding the layer. */
  async prepare(): Promise<void> {
    // The buildings are the largest file by far, so everything else is built while they are on their way
    const model = read<BuildingFile>("city_model.json");
    model.catch(() => {});   // a failure counts where it is awaited below
    const others = Promise.all([
      read<SceneFile>("scene.json"), load<Collection>("trees.json"), load<Collection>("furniture.json"), load<Lamps>("lamps.json"),
      load<FlowerFile>("flower_beds.json"), read<RailwayFile>("railway.json"), load<TrackFile>("rail_tracks.json"), load<BusStops>("bus_stops.json"),
      ...OUTLINES.map((name) => load<Shapes>(`${name}.json`)),
    ]);
    others.catch(() => {});
    this.addLights();
    this.addMonuments();
    const [scene, trees, furniture, lamps, flowers, railway, tracks, busStops, ...covers] = await others;
    const { origin, east, north, up } = scene.placement;
    this.place.set(east[0], north[0], 0, origin[0], east[1], north[1], 0, origin[1], 0, 0, up, 0, 0, 0, 0, 1);
    this.inverse.copy(this.place).invert();
    const local = this.local;
    this.trees = trees.features;
    this.furniture = furniture.features;
    this.railway = new RailwayModel(railway, tracks, local, this.uniforms.night);
    this.scene.add(this.railway.group);
    await breath();
    this.addTrees(scene, local);
    await breath();
    this.busStops = buildBusStops(busStops, local);
    this.scene.add(this.vehicles.group, this.busStops);
    this.flowers = new FlowerBeds(flowers, local, phone());
    this.flowers.setDay(this.day);
    this.scene.add(this.flowers.group);
    await breath();
    this.addGrounds(covers);
    await breath();
    this.lamps = new LampPosts(lamps, local, (spot) => this.railway.railway.covers(spot, 0.5));
    this.scene.add(this.lamps.group);
    this.heaven.mesh.visible = false;
    this.scene.add(this.heaven.mesh);
    const buildings = await model;
    this.records = buildings.buildings;
    this.addBuildings(buildings, railway.replaces);
  }

  /** Metres east and north of the origin for a longitude and latitude. */
  readonly local = ([lon, lat]: number[]): THREE.Vector3 => {
    const sin = Math.sin(lat * RAD);
    return new THREE.Vector3(lon / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI), 0).applyMatrix4(this.inverse);
  };

  lonLat([x, y]: Spot): [number, number] {
    const at = new THREE.Vector3(x, y, 0).applyMatrix4(this.place);
    return [(at.x - 0.5) * 360, Math.atan(Math.sinh((0.5 - at.y) * 2 * Math.PI)) / RAD];
  }

  /** Loads the ground for walking. The map has these files already, so they are at hand or in the browser's cache. */
  async prepareWalk(): Promise<WalkWorld> {
    const names = { boundary: "boundary", vegetation: "vegetation", water: "water", paths: "paths",
      roads: "context_roads", buildings: "context_buildings", streams: "context_water", green: "context_green" };
    const files = Object.fromEntries(await Promise.all(Object.entries(names)
      .map(async ([key, name]) => [key, await (OUTLINES.includes(name) ? load : read)<Shapes>(`${name}.json`)]))) as unknown as GroundFiles;
    // A monument's own columns and walls stop the walker, so its mapped outline goes: the gate is open
    files.buildings = { ...files.buildings, features: files.buildings.features.filter(({ geometry }) => {
      const outline = geometry.type === "Polygon" ? geometry.coordinates[0] : geometry.type === "MultiPolygon" ? geometry.coordinates[0][0] : [];
      const spots = outline.map((p): Spot => { const { x, y } = this.local(p); return [x, y]; });
      return !isMonument(spots) && !spots.every((spot) => this.railway.railway.covers(spot, 3));
    }) };
    if (!this.walkGround) {
      this.walkGround = buildGround(files, this.local, this.cover, phone(), (x, y) => this.flowers.at(x, y) >= 0);
      this.walkGround.group.add(...buildFurniture(this.furniture, this.local, this.walkGround.paths));
      this.walkGround.group.visible = false;
      this.scene.add(this.walkGround.group);
    }
    this.landmarks = [
      ...files.water.features.filter((f) => f.properties.name && f.geometry.type !== "LineString").map((f) => ({
        name: String(f.properties.name), reach: 45,
        at: (f.geometry.type === "Polygon" ? f.geometry.coordinates : (f.geometry.coordinates as number[][][][]).flat()).flat().map((p) => { const { x, y } = this.local(p as number[]); return [x, y] as Spot; }),
      })),
      ...PLACES.filter(({ id }) => id !== "avenue" && id !== "lake").map(({ label, target }) => { const { x, y } = this.local(target); return { name: label, at: [[x, y] as Spot], reach: 110 }; }),
    ];
    if (!this.chart) {
      const outline = (kind: Shapes) => areas(kind.features, this.local);
      const line = (kind: Shapes) => kind.features.flatMap(({ geometry }) => (geometry.type !== "LineString" ? []
        : [geometry.coordinates.map((p) => { const { x, y } = this.local(p); return [x, y] as Spot; })]));
      const park = outline(files.boundary);
      this.chart = {
        bounds: boxOf(park.flatMap((area) => area[0])),
        park: areaPath(park), woods: areaPath(outline({ ...files.vegetation, features: files.vegetation.features.filter((f) => f.properties.cover === "woodland") })),
        water: [files.water, files.streams].map((kind) => areaPath(outline(kind))),   // apart, because a lake in both would cancel itself out
        streams: linePath([...line(files.water), ...line(files.streams)]), roads: linePath(line(files.roads)), paths: linePath(this.walkGround.paths.map((p) => p.line)),
        marks: PLACES.filter(({ id }) => id !== "avenue").map(({ label, target }) => { const { x, y } = this.local(target); return { name: label, at: [x, y] as Spot }; }),
      };
    }
    const trunks = this.forest.trees.filter((t) => t.height >= 1).map((t) => ({ x: t.x, y: t.y, radius: t.trunk }));
    const ground = walkable(files, this.local, trunks);
    for (const { walls, posts } of [monumentObstacles(), this.railway.railway]) {
      ground.buildings.push(...walls);
      ground.trunks.push(...posts);
    }
    ground.trunks.push(...this.flowers.posts(this.local), ...this.lamps.posts);
    ground.bridged = (spot) => bridgeHeight(spot) > 0;
    return new WalkWorld(ground);
  }

  /** Puts the viewer on foot, or back above the map with null. */
  setPose(pose: Pose | null): void {
    const changed = !pose !== !this.pose;
    if (pose?.photo !== this.pose?.photo) this.arranged.setX(Infinity);   // trees near the camera go or come back
    if (pose) this.standing = standOn(this.standing, this.pose && [this.pose.x, this.pose.y], [pose.x, pose.y]);
    this.pose = pose;
    if (changed) {
      this.walkGround!.group.visible = this.heaven.mesh.visible = !!pose;
      this.flat.visible = !pose;
      this.forest.roots.visible = !!pose;
      this.scene.fog = pose ? this.haze : null;
      this.lamps.setWalking(!!pose);
      this.arranged.setX(Infinity);
      if (!pose) this.aimSun(null);
      this.setLight(this.light);
    }
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;   // shadows change only with the sun
    this.setLight(this.light);
  }

  onRemove(): void {
    this.renderer.dispose();
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, input: CustomRenderMethodInput): void {
    // The map squeezes depth into a part of its range. Shadows drawn like that land about 2 % too close
    // to the sun, and every wall then shades itself. So the scene uses the full range, on a clean slate.
    const range = gl.getParameter(gl.DEPTH_RANGE) as Float32Array;
    gl.depthRange(0, 1);
    this.draw(input);
    gl.depthRange(range[0], range[1]);
  }

  private draw(input: CustomRenderMethodInput): void {
    const { width, height } = this.map.getCanvas();
    this.renderer.resetState();
    this.renderer.clearDepth();
    this.renderer.setViewport(0, 0, width, height);
    if (!this.pose) {
      this.camera.projectionMatrix.fromArray(input.defaultProjectionData.mainMatrix as unknown as number[]).multiply(this.place);
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      const eye = this.eye();
      surroundings.eye.value.copy(eye);
      this.arrange(eye, 25);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    // On foot the scene covers the map, with its own camera, ground and sky
    const { x, y, heading, tilt, photo } = this.pose;
    const camera = this.walkCamera;
    camera.aspect = width / height;
    camera.fov = width > height ? 62 : 78;
    camera.updateProjectionMatrix();
    camera.up.set(0, 0, 1);
    const eye = photo ? photo.camera.eye : EYE + this.standing;
    camera.position.set(x, y, eye);
    camera.lookAt(x + Math.sin(heading * RAD) * Math.cos(tilt * RAD), y + Math.cos(heading * RAD) * Math.cos(tilt * RAD), eye + Math.sin(tilt * RAD));
    if (photo) aimLikePhoto(camera, photo, this.map.getCanvas().clientWidth, this.map.getCanvas().clientHeight);
    camera.updateMatrixWorld();
    this.heaven.mesh.position.copy(camera.position);
    surroundings.eye.value.copy(camera.position);
    this.arrange(camera.position, 6);
    this.renderer.render(this.scene, camera);
  }

  /** The point the map is seen from: where the lines of sight meet. */
  private eye(): THREE.Vector3 {
    const [a, b] = [this.ray(0, 0), this.ray(0.9, 0.9)];
    const between = b.origin.clone().sub(a.origin);
    const cross = a.direction.dot(b.direction);
    const t = (between.dot(a.direction) - between.dot(b.direction) * cross) / (1 - cross * cross);
    return a.at(t, new THREE.Vector3());
  }

  /** The line of sight through a point of the screen, from -1 to 1 each way. */
  private ray(x: number, y: number): THREE.Ray {
    const camera = this.pose ? this.walkCamera : this.camera;
    const at = (depth: number) => new THREE.Vector3(x, y, depth).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
    const near = at(-1);
    return new THREE.Ray(near, at(0.99).sub(near).normalize());
  }

  /** Gives the trees around the viewer their leaves, again after every few metres. */
  private arrange(eye: THREE.Vector3, step: number): void {
    if (this.arranged.distanceTo(eye) < step) return;
    this.arranged.copy(eye);
    const small = phone();
    this.forest.arrange(eye, this.pose
      ? { near: small ? 40 : 70, middle: small ? 130 : 260, far: 1500, clear: this.pose.photo ? CLEAR : 0 }
      : { near: small ? 60 : 130, middle: small ? 600 : 800, far: Infinity });
    this.flowers.arrange(eye, !!this.pose);
    this.lamps.arrange(eye, (small ? 1 : 2) * (this.pose ? 300 : 1000));
    if (this.pose) {
      this.walkGround!.plant(eye.x, eye.y, this.day, this.pose.photo ? CLEAR : 0);
      this.aimSun(eye);
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** Shadows cover the whole park from above, but only the surroundings of a walker, in more detail. */
  private aimSun(eye: THREE.Vector3 | null): void {
    const { shadow } = this.sun;
    this.sun.target.position.set(eye?.x ?? 0, eye?.y ?? 0, 0);
    this.sun.position.copy(this.sunWay).multiplyScalar(4000).add(this.sun.target.position);
    const [side, top] = eye ? [150, 150] : [2500, 2000];
    Object.assign(shadow.camera, { left: -side, right: side, top, bottom: -top, near: eye ? 3300 : 100, far: eye ? 4500 : 8000 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = eye ? 0.06 : 1;
    shadow.bias = eye ? -0.0002 : -0.0004;
  }

  setLight(light: Light): void {
    this.light = light;
    if (!this.renderer) return;
    const { elevation, cloud } = light;
    const day = ramp(elevation, -7, 5);
    const high = ramp(elevation, 0, 25);
    const direct = ramp(elevation, -0.5, 6) * (1 - 0.85 * cloud);
    const az = light.azimuth * RAD;
    const el = Math.max(elevation, 6) * RAD;   // lower suns would stretch shadows across the whole map
    // Once the sun is far down, soft light from high in the south shows shapes. It is not the real moon.
    const moon = 1 - ramp(elevation, -10, -6);
    if (moon > 0) this.sunWay.set(-0.4, -0.55, 0.73);
    else this.sunWay.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    this.aimSun(this.pose ? this.walkCamera.position.set(this.pose.x, this.pose.y, EYE) : null);
    const { top, horizon } = skyColours(light);
    const { uniforms } = this.heaven;
    uniforms.top.value.setStyle(css(top));
    uniforms.horizon.value.setStyle(css(horizon));
    uniforms.sun.value.set(Math.sin(az) * Math.cos(elevation * RAD), Math.cos(az) * Math.cos(elevation * RAD), Math.sin(elevation * RAD));
    uniforms.shine.value = direct;
    uniforms.cloud.value = cloud * day;
    this.haze.density = 0.0028 + 0.0024 * cloud;
    this.haze.color.copy(uniforms.horizon.value);
    surroundings.skyTop.value.copy(uniforms.top.value);
    surroundings.skyHorizon.value.copy(uniforms.horizon.value);
    surroundings.sunWay.value.copy(uniforms.sun.value);
    surroundings.shine.value = direct;
    surroundings.daylight.value = 0.08 + 0.92 * day;
    this.sun.color.set("#ff9a55").lerp(new THREE.Color("#fff6e6"), high);
    if (moon > 0) this.sun.color.set("#b9c8f0");
    this.sun.intensity = 3.2 * direct + (this.pose ? 1.5 : 0.7) * moon * (1 - 0.6 * cloud);
    this.sky.color.set("#7684b4").lerp(new THREE.Color(cloud > 0.5 ? "#dfe5ea" : "#f2f1ee"), day);
    this.sky.groundColor.set("#2b3040").lerp(new THREE.Color("#a49f86"), day);
    const dark = this.pose ? 1.9 : 0.8;   // on foot, eyes get used to the dark
    this.sky.intensity = dark + (2.6 - dark + 1.1 * cloud) * day;
    this.shade.opacity = 0.4 * direct * (0.5 + 0.5 * high);
    this.uniforms.night.value = 1 - ramp(elevation, -5, 3);
    this.lamps.setNight(this.uniforms.night.value);
    this.vehicles.setNight(this.uniforms.night.value);
    this.renderer.shadowMap.needsUpdate = true;
    this.map.triggerRepaint();
  }

  setCover(painted: boolean, green: boolean, water: boolean): void {
    this.painted = painted;
    this.shown.value.set(Number(green), Number(water), 0);
    this.map?.triggerRepaint();
  }

  /** Sets the day of the year, which decides about the leaves. */
  setDay(day: number): void {
    if (day === this.day) return;
    this.day = day;
    const { fallen, resting } = groundOn(day);
    surroundings.season.value.set(fallen, resting);
    this.flowers.setDay(day);
    this.colourCrowns();
    this.paintTrees();
    if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
    this.map?.triggerRepaint();
  }

  /** The usual colour of the crowns on this day, for their mirror image in the ponds. */
  private colourCrowns(): void {
    const { share, turned, autumn } = leavesOn(this.day, "unknown");
    const leaf = new THREE.Color("#33491f").lerp(new THREE.Color(autumn).multiplyScalar(0.5), turned).lerp(new THREE.Color("#4b4139"), 1 - share);
    surroundings.crowns.value.set(leaf.r, leaf.g, leaf.b, 0.55 + 0.42 * share);
  }

  /** Snow on the ground and in the crowns, each 0 to 1. */
  setSnow(ground: number, crowns: number): void {
    this.snow = [ground, crowns];
    this.showSnow();
    this.arranged.setX(Infinity);   // snow covers the fallen leaves
    this.map?.triggerRepaint();
  }

  /** The colours of a theme have to stay readable, so those trees carry no snow. */
  private showSnow(): void {
    surroundings.snow.value.set(this.snow[0], this.colouring === "plain" && !this.swatch ? this.snow[1] : 0);
  }

  /** With a swatch, each registered tree takes its colour from there instead. */
  setTrees(visible: boolean, colouring: TreeColour, swatch: TreeSwatch | null = null): void {
    this.swatch = swatch;
    this.forest.group.visible = visible;
    this.colouring = colouring;
    this.showSnow();
    this.paintTrees();
    if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
    this.map?.triggerRepaint();
  }

  setFlowers(visible: boolean): void {
    this.flowers.group.visible = visible;
    this.map?.triggerRepaint();
  }

  setBusStops(visible: boolean): void {
    this.busStops.visible = visible;
    if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
    this.map?.triggerRepaint();
  }

  choose(hit: Hit | null): void {
    this.uniforms.chosen.value = hit?.kind === "building" ? hit.index : -1;
    this.monuments.forEach(({ chosen }, i) => { chosen.value = hit?.kind === "monument" && hit.index === i ? 1 : 0; });
    this.railway.choose(hit?.kind === "railway" ? hit.index : -1);
    this.chosenTree = hit?.kind === "tree" ? hit.index : -1;
    this.paintTrees();
    this.map?.triggerRepaint();
  }

  /** What stands under a point of the screen (pixels)? Estimated trees have no record, so they give nothing. */
  pick(x: number, y: number): Hit | null {
    const { clientWidth, clientHeight } = this.map.getCanvas();
    const ray = this.ray((2 * x) / clientWidth - 1, 1 - (2 * y) / clientHeight);
    const solids = [...(this.buildings ? [this.buildings] : []), ...this.monuments.map((m) => m.mesh), ...this.railway.solids];
    const wall = new THREE.Raycaster(ray.origin, ray.direction).intersectObjects(solids, false)[0];
    let closest = { index: -1, away: wall?.distance ?? Infinity };
    if (this.forest.group.visible) {
      this.forest.trees.forEach((tree, index) => {
        const away = tree.height >= 1 ? hitTree(tree, ray.origin, ray.direction) : null;
        if (away !== null && away < closest.away) closest = { index, away };
      });
    }
    if (closest.index >= 0) {
      const tree = this.trees[closest.index];
      return tree ? { kind: "tree", index: closest.index, properties: tree.properties } : null;
    }
    // The ground is flat at height 0, so the line of sight meets it here
    const ground = ray.direction.z < 0 ? ray.at(-ray.origin.z / ray.direction.z, new THREE.Vector3()) : null;
    if (ground && this.flowers.group.visible && (!wall || ground.distanceTo(ray.origin) < wall.distance)) {
      const index = this.flowers.at(ground.x, ground.y);
      if (index >= 0) return { kind: "bed", index, properties: { ...this.flowers.file.features[index].properties } };
    }
    if (!wall) return null;
    const monument = this.monuments.findIndex((m) => m.mesh === wall.object);
    if (monument >= 0) {
      const { name, height_m, basis, source, facts } = SHAPED[monument];
      return { kind: "monument", index: monument, properties: { name, height_m, basis, source, ...facts } };
    }
    if (this.railway.solids.includes(wall.object as THREE.Mesh)) {
      const part = this.railway.partOf(wall);
      return part < 0 ? null : { kind: "railway", index: part, properties: describe(this.railway.railway.parts[part], this.railway.railway.axis) };
    }
    const index = this.buildings!.geometry.getAttribute("number").getX(wall.face!.a);
    const [id, height, name, , , , estimated] = this.records[index];
    return { kind: "building", index, properties: { id, height_m: height, ...(name && { name }), ...(estimated && { estimated }) } };
  }

  /** Moves trains and buses, and draws again only when one of them is on the screen. */
  placeVehicles(moving: Moving, chosen: string | null): void {
    const middles = this.vehicles.place(moving, chosen, this.local, ({ x, y }) => bridgeHeight([x, y]));
    if (!middles || !this.map) return;
    const camera = this.pose ? this.walkCamera : this.camera;
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const inSight = middles.some(({ x, y, z }) => {
      const at = new THREE.Vector4(x, y, z, 1).applyMatrix4(view);
      return at.w > 0 && Math.abs(at.x) < 1.6 * at.w && Math.abs(at.y) < 1.4 * at.w;
    });
    const some = middles.length > 0;
    if (inSight || this.vehiclesShown !== some) this.map.triggerRepaint();
    this.vehiclesShown = some;
  }

  /** The train or bus under a point of the screen, unless a building or monument hides it. */
  pickVehicle(x: number, y: number): string | null {
    const { clientWidth, clientHeight } = this.map.getCanvas();
    const ray = this.ray((2 * x) / clientWidth - 1, 1 - (2 * y) / clientHeight);
    const found = this.vehicles.hit(ray);
    if (!found) return null;
    const solids = [...(this.buildings ? [this.buildings] : []), ...this.monuments.map((m) => m.mesh)];
    const wall = new THREE.Raycaster(ray.origin, ray.direction).intersectObjects(solids, false)[0];
    return wall && wall.distance < found.distance - 1 ? null : found.id;
  }

  /** A point to orbit around: the middle of the tree, building or monument under this point of the screen. */
  pivotAt(x: number, y: number): [number, number] | null {
    const { clientWidth, clientHeight } = this.map.getCanvas();
    const ray = this.ray((2 * x) / clientWidth - 1, 1 - (2 * y) / clientHeight);
    const solids: THREE.Mesh[] = [];
    this.scene.traverseVisible((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.castShadow) solids.push(o);
    });
    const wall = new THREE.Raycaster(ray.origin, ray.direction).intersectObjects(solids, false)[0];
    const hit = this.pick(x, y);
    if (hit?.kind === "tree") {
      const tree = this.forest.trees[hit.index];
      const away = hitTree(tree, ray.origin, ray.direction)!;
      if (!wall || away < wall.distance) return this.lonLat([tree.x, tree.y]);
    }
    if (!wall) return null;
    const box = new THREE.Box3();
    if (wall.object === this.buildings) {
      // All buildings share one mesh, so measure only the corners of this one
      const { position, number } = this.buildings.geometry.attributes;
      const index = number.getX(wall.face!.a);
      const corner = new THREE.Vector3();
      for (let i = 0; i < number.count; i++) {
        if (number.getX(i) === index) box.expandByPoint(corner.fromBufferAttribute(position, i).multiplyScalar(this.buildings.scale.x));
      }
    } else box.setFromObject(wall.object);
    const size = box.getSize(new THREE.Vector3());
    const middle = Math.max(size.x, size.y) < 90 ? box.getCenter(new THREE.Vector3()) : wall.point;   // long blocks turn around the spot that was touched
    return this.lonLat([middle.x, middle.y]);
  }

  private addLights(): void {
    this.sky.position.set(0, 0, 1);
    this.sun.castShadow = true;
    const size = phone() ? 2048 : 4096;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.camera.up.set(0, 0, 1);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6400, 4600), this.shade);
    ground.position.z = 0.1;
    ground.receiveShadow = true;
    this.flat = ground;
    this.scene.add(this.sky, this.sun, this.sun.target, ground);
  }

  private addBuildings(file: BuildingFile, railway: string[]): void {
    // The city's blocks make room for the monuments and the railway drawn by hand
    const drawn = new Set([...SHAPED.flatMap((m) => m.replaces), ...railway]);
    const gone = new Set(file.buildings.flatMap(([id], i) => (drawn.has(id) ? [i] : [])));
    this.buildings = buildingsMesh(file, gone, this.uniforms);
    this.scene.add(this.buildings);
  }

  private addGrounds([boundary, vegetation, water, streams]: Shapes[]): void {
    const files: CoverFiles = { boundary, vegetation, water, streams };
    this.cover = buildCover(files, this.local, phone() ? 1.25 : 1);
    const all = { value: new THREE.Vector3(1, 1, 1) };
    const camera = new THREE.Camera();
    for (const [id, before, geometry, material] of [
      ["rivers", "context_roads", this.cover.rivers, coverMaterial(null, all, false)],
      ["cover", "slope", this.cover.cover.sheet(), coverMaterial(this.cover.cover, this.shown, false)],
    ] as const) {
      const scene = new THREE.Scene();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.grounds.push({ before, layer: { id, type: "custom", renderingMode: "2d", render: (_, input) => {
        if (this.pose || !this.painted || !this.renderer) return;
        camera.projectionMatrix.fromArray(input.defaultProjectionData.mainMatrix as unknown as number[]).multiply(this.place);
        const { width, height } = this.map.getCanvas();
        this.renderer.resetState();
        this.renderer.setViewport(0, 0, width, height);
        this.renderer.render(scene, camera);
      } } });
    }
  }

  private addMonuments(): void {
    this.monuments = SHAPED.map((monument) => {
      const { material, chosen } = monumentMaterial(this.uniforms.night, monument.floodlit);
      const mesh = new THREE.Mesh(sculpt(monument), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      return { mesh, chosen };
    });
  }

  private addTrees(scene: SceneFile, local: (lonLat: number[]) => THREE.Vector3): void {
    // Where no crown width is recorded, trees of one species vary around its usual width
    const vary = (i: number) => 0.82 + 0.36 * noise(i + 0.7);
    const ratios = crownRatios(this.trees.map((t) => t.properties));
    const places: TreePlace[] = this.trees.map(({ geometry, properties: tree }, i) => {
      const { x, y } = local(geometry.coordinates);
      const height = Number(tree.height_m ?? 0);
      const width = Number(tree.crown_m ?? height * (ratios.get(String(tree.genus)) ?? scene.crown_per_height) * vary(i));
      // The register gives the trunk's circumference
      const trunk = tree.trunk_cm ? Number(tree.trunk_cm) / 200 / Math.PI : 0.012 * height + 0.08;
      return { x, y, height, width, trunk, form: formOf(tree) };
    });
    for (let i = 0; i < scene.estimated_trees.length; i += 3) {
      const [x, y, height] = scene.estimated_trees.slice(i, i + 3);
      if (touchesMonument([x, y], 1.5) || this.railway.railway.covers([x, y], 1)) continue;   // the height data can mistake a wall for a tree
      places.push({ x, y, height, width: height * scene.crown_per_height * vary(i), trunk: 0.012 * height + 0.08, form: "unknown" });
    }
    this.forest = new Forest(places, phone());
    this.scene.add(this.forest.group);
    this.paintTrees();
  }

  private paintTrees(): void {
    const colour = new THREE.Color();
    const [other, young] = [new THREE.Color(), new THREE.Color("#a5b94e")];
    this.forest.trees.forEach(({ form }, i) => {
      const tree = this.trees[i]?.properties;
      let share = 1;   // a chosen tree and the colours of a theme need a full crown to show
      if (i === this.chosenTree) colour.set("#1a6bff");
      else if (this.swatch) colour.set(tree ? this.swatch(tree) : "#8f9488");
      else if (this.colouring !== "plain") colour.set(tree ? treeSwatch(this.colouring, tree) : "#8f9488");
      else {
        const leaves = leavesOn(this.day, form, tree?.genus, noise(i + 0.4));
        share = leaves.share;
        colour.set(tree && form === "unknown" ? "#567a34" : leafColour(form, tree?.species))
          .lerp(young, 0.5 * leaves.young).lerp(other.set(leaves.autumn), 0.92 * leaves.turned)
          // Neighbours of one species still differ a little
          .offsetHSL(0.035 * (noise(i) - 0.5), 0.12 * (noise(i + 0.5) - 0.5), 0);
        shaded(colour, noise(i + 0.25));
      }
      this.forest.setColour(i, colour);
      this.forest.setLeafage(i, share);
    });
    this.arranged.setX(Infinity);   // the next frame copies the new colours
  }
}
