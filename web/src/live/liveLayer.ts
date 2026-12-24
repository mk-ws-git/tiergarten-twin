/** Keeps trains and buses moving: on the flat map as lines of their real length and as plates with the bus line, in 3D as models. */
import type { FeatureCollection, LineString, Point } from "geojson";
import type { GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import type { TrackFile } from "../scene/railway.ts";
import type { ParkScene } from "../scene/scene.ts";
import { type Bus, Buses } from "./buses.ts";
import type { Rail, Vehicle } from "./radar.ts";
import { COLOURS, Fleet, type Train, trainLength } from "./trains.ts";

export interface Moving { trains: Train[]; buses: Bus[] }

/** Everything that moves around the park. */
export class Traffic {
  private fleet: Fleet;
  private road = new Buses();

  constructor(file: TrackFile) {
    this.fleet = new Fleet(file);
  }

  get tracks() { return this.fleet.tracks; }

  update(vehicles: Vehicle[], time: number): void {
    this.fleet.update(vehicles, time);
    this.road.update(vehicles, time);
  }

  /** At a moment, only the kinds that are switched on. */
  at(now: number, { trains, buses }: Kinds): Moving {
    return { trains: trains ? this.fleet.at(now) : [], buses: buses ? this.road.at(now) : [] };
  }
}

export interface Kinds { trains: boolean; buses: boolean }

export interface Live { traffic: Traffic; kinds: Kinds; chosen: string | null }

const RAILS = "rail_tracks", TRAINS = "live_trains", BUSES = "live_buses";
/** With the whole park in view the numbers would cover it, so a bus is a dot until someone comes closer. */
const DOT = "bus-dot", NUMBERED = 15;
const wide = (small: number, large: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 13, small, 18, large];
const layers = [
  { id: RAILS, type: "line", source: RAILS, paint: { "line-color": "#6f6a60", "line-width": wide(0.6, 2.4) } },
  { id: `${TRAINS}_edge`, type: "line", source: TRAINS, layout: { "line-cap": "round" }, paint: { "line-color": ["case", ["get", "chosen"], "#0b57d0", "#ffffff"], "line-width": wide(7, 17) } },
  { id: TRAINS, type: "line", source: TRAINS, layout: { "line-cap": "round" }, paint: { "line-color": ["get", "colour"], "line-width": wide(4, 11) } },
  { id: BUSES, type: "symbol", source: BUSES, layout: { "icon-image": ["step", ["zoom"], ["case", ["get", "chosen"], ["get", "icon"], DOT], NUMBERED, ["get", "icon"]], "icon-allow-overlap": true, "icon-ignore-placement": true,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.7, 16, 1] } },
] as unknown as LayerSpecification[];

const collection = <G extends LineString | Point>(features: FeatureCollection<G>["features"]): FeatureCollection<G> => ({ type: "FeatureCollection", features });

/** The part of each train that lies on the drawn tracks. */
export function trainLines(trains: Train[], chosen: string | null): FeatureCollection<LineString> {
  return collection(trains.flatMap(({ vehicle, track, s }) => {
    const half = trainLength(vehicle) / 2;
    const [from, to] = [Math.max(track.from, s - half), Math.min(track.to, s + half)];
    if (to - from < 5) return [];
    const steps = Math.max(1, Math.round((to - from) / 15));
    const coordinates = Array.from({ length: steps + 1 }, (_, i) => track.at(from + ((to - from) * i) / steps).slice(0, 2));
    return [{ type: "Feature", geometry: { type: "LineString", coordinates }, properties: { id: vehicle.id, colour: COLOURS[vehicle.product as Rail], chosen: vehicle.id === chosen } }];
  }));
}

/** A yellow plate with the number of the line. */
function drawPlate(line: string, chosen: boolean): ImageData {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  const font = "700 22px system-ui, sans-serif";
  c.font = font;
  [canvas.width, canvas.height] = [Math.ceil(c.measureText(line).width) + 22, 36];
  c.font = font;   // a new size resets it
  c.beginPath();
  c.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 9);
  c.fillStyle = "#f6d21c";
  c.fill();
  [c.lineWidth, c.strokeStyle] = chosen ? [4, "#0b57d0"] : [2.5, "#4a3f08"];
  c.stroke();
  c.fillStyle = "#1c1a12";
  [c.textAlign, c.textBaseline] = ["center", "middle"];
  c.fillText(line, canvas.width / 2, canvas.height / 2 + 1);
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

function drawDot(): ImageData {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  canvas.width = canvas.height = 24;
  c.beginPath();
  c.arc(12, 12, 9, 0, 2 * Math.PI);
  c.fillStyle = "#f6d21c";
  c.fill();
  [c.lineWidth, c.strokeStyle] = [2.5, "#4a3f08"];
  c.stroke();
  return c.getImageData(0, 0, 24, 24);
}

function busPlates(map: MapLibre, buses: Bus[], chosen: string | null): FeatureCollection<Point> {
  return collection(buses.map(({ vehicle: { id, line }, middle }) => {
    const icon = `bus-${line}${id === chosen ? "-chosen" : ""}`;
    if (!map.hasImage(icon)) map.addImage(icon, drawPlate(line, id === chosen), { pixelRatio: 2 });
    return { type: "Feature", geometry: { type: "Point", coordinates: middle }, properties: { id, icon, chosen: id === chosen } };
  }));
}

function showFlat(map: MapLibre, { tracks }: Traffic, kinds: Kinds): void {
  if (!map.getSource(TRAINS)) {
    map.addSource(RAILS, { type: "geojson", data: collection<LineString>(tracks.map((t) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: t.line() } }))) });
    for (const id of [TRAINS, BUSES]) map.addSource(id, { type: "geojson", data: collection([]) });
    if (!map.hasImage(DOT)) map.addImage(DOT, drawDot(), { pixelRatio: 2 });
    for (const layer of layers) map.addLayer(layer);
  }
  for (const { id } of layers) map.setLayoutProperty(id, "visibility", (id === BUSES ? kinds.buses : kinds.trains) ? "visible" : "none");
}

function hideFlat(map: MapLibre): void {
  for (const { id } of layers) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
}

/** Runs until the returned function is called. With a scene, everything moves there and not on the flat map. */
export function runLive(map: MapLibre, scene: ParkScene | null, { traffic, kinds, chosen }: Live): () => void {
  if (!scene) {
    showFlat(map, traffic, kinds);
    const move = () => {
      const { trains, buses } = traffic.at(Date.now(), kinds);
      (map.getSource(TRAINS) as GeoJSONSource).setData(trainLines(trains, chosen));
      (map.getSource(BUSES) as GeoJSONSource).setData(busPlates(map, buses, chosen));
    };
    move();
    const timer = setInterval(() => { if (!document.hidden) move(); }, 250);
    return () => {
      clearInterval(timer);
      if (map.getLayer(TRAINS)) hideFlat(map);
    };
  }
  // Every step draws the whole scene again, so phones take fewer of them
  const pause = Math.min(window.innerWidth, window.innerHeight) < 600 ? 66 : 33;
  let [frame, last] = [0, 0];
  const step = (time: number) => {
    frame = requestAnimationFrame(step);
    if (time - last < pause) return;
    last = time;
    scene.placeVehicles(traffic.at(Date.now(), kinds), chosen);
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    scene.placeVehicles({ trains: [], buses: [] }, null);
  };
}

/** The train or bus under a tap on the flat map. */
export function vehicleAt(map: MapLibre, { x, y }: { x: number; y: number }, reach = 8): string | null {
  const there = [BUSES, TRAINS].filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
  if (!there.length) return null;
  return map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: there })[0]?.properties.id ?? null;
}
