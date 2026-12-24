/** Named things in the park that the search can go to. The names come from the map data and from the shapes drawn by hand. */
import type { Feature, FeatureCollection, LineString, MultiPolygon, Point, Polygon } from "geojson";
import { once, read } from "../data/data.ts";
import { plain } from "../data/search.ts";
import { loadPlaceFacts, viewOf } from "./placeFacts.ts";
import { PLACES, type Place } from "./places.ts";

export interface Named {
  place: Place;
  /** What it is, such as "Bridge". */
  what: string;
  /** Its German names, or common ones. */
  also: string[];
  english?: string;
  /** All points of something long, such as a path. */
  all?: [number, number][];
}

/** English and other German names, by the name on the map. Added by hand. */
const ENGLISH: Record<string, string> = {
  "Siegessäule": "Victory Column", "Schloss Bellevue": "Bellevue Palace", "Beethoven, Haydn, Mozart": "Composers' Memorial",
  "Englischer Garten": "English Garden", "Rosengarten": "Rose Garden", "Steppengarten": "Steppe Garden", "Luiseninsel": "Luise Island", "Venusbassin": "Venus Basin",
  "Neuer See": "New Lake", "Fauler See": "Lazy Lake", "See im Englischen Garten": "Lake in the English Garden",
  "Löwenbrücke": "Lion Bridge", "Adlerbrücke": "Eagle Bridge", "Gotische Brücke": "Gothic Bridge", "Rosenbrücke": "Rose Bridge",
  "Friedrich Wilhelm III. von Preußen": "Frederick William III of Prussia", "Florastatue": "Statue of Flora", "Sonnenuhr": "Sundial",
};
const GERMAN: Record<string, string> = {
  "Brandenburg Gate": "Brandenburger Tor", "Soviet War Memorial": "Sowjetisches Ehrenmal", "Bismarck Memorial": "Bismarck-Nationaldenkmal", "Moltke Memorial": "Moltke-Denkmal",
  "Roon Memorial": "Roon-Denkmal", "Beethoven, Haydn, Mozart": "Komponistendenkmal", "Goethe Memorial": "Goethe-Denkmal",
  "Lessing Memorial": "Lessing-Denkmal", "Richard Wagner Memorial": "Richard-Wagner-Denkmal", "Beds by the teahouse": "Teehaus", "Venusbassin": "Goldfischteich",
};
/** The German and the English names, for a place of this name. */
const namesFor = (label: string, also: string[] = []) => ({ also: [...also, ...(label in GERMAN ? [GERMAN[label]] : [])], english: ENGLISH[label] });

type At = [number, number];
type Shape = FeatureCollection<Point | LineString | Polygon | MultiPolygon, { name?: string; kind?: string }>;

/** Metres in the scene to longitude and latitude. */
function toLonLat([x, y]: At, { origin, east, north }: { origin: number[]; east: number[]; north: number[] }): At {
  const [mx, my] = [0, 1].map((axis) => origin[axis] + x * east[axis] + y * north[axis]);
  return [mx * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI];
}

const metres = (a: At, b: At) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * 111195;
/** A point to look from: `away` metres off, in degrees from east to north. */
function beside([lon, lat]: At, away: number, turn: number): At {
  const angle = (turn * Math.PI) / 180;
  return [lon + (away * Math.cos(angle)) / (111195 * Math.cos((lat * Math.PI) / 180)), lat + (away * Math.sin(angle)) / 111195];
}

const pointsOf = ({ geometry: g }: Shape["features"][number]) =>
  (g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.type === "Polygon" ? g.coordinates[0] : g.coordinates.flatMap((part) => part[0])) as At[];
const middle = (points: At[]): At => [0, 1].map((axis) => (Math.min(...points.map((p) => p[axis])) + Math.max(...points.map((p) => p[axis]))) / 2) as At;

export interface Stop { name: string; kinds: ("train" | "subway" | "bus")[]; at: At }

/** Stations and bus stops. They have names that places in the park have too, so each says what it is, and a bus stop below its station is left out. */
export function stopsNamed(stops: Stop[]): Named[] {
  const rail = new Set(stops.filter(({ kinds }) => !kinds.includes("bus")).map(({ name }) => name));
  return stops.filter(({ name, kinds }) => !kinds.includes("bus") || !rail.has(name)).map(({ name, kinds, at }) => {
    const station = !kinds.includes("bus");
    return {
      place: { id: `${station ? "station" : "stop"}-${plain(name).replaceAll(" ", "-")}`, label: name, target: at, from: beside(at, 70, -110) },
      what: station ? "Station" : "Bus stop",
      also: [kinds.includes("train") && "S-Bahn", kinds.includes("subway") && "U-Bahn"].filter((name) => name !== false),
    };
  });
}

async function gather(): Promise<Named[]> {
  const [{ MONUMENTS }, { BRIDGES }, { placement }, water, paths, furniture, facts, stops] = await Promise.all([
    import("../scene/monuments.ts"), import("../scene/bridges.ts"), read<{ placement: Parameters<typeof toLonLat>[1] }>("scene.json"),
    read<Shape>("water.json"), read<Shape>("paths.json"), read<Shape>("furniture.json"), loadPlaceFacts(), read<Stop[]>("stops.json"),
  ]);
  const found: Named[] = PLACES.map((place) => ({ place, what: "Place", ...namesFor(place.label) }));
  const known = new Set(PLACES.map((place) => plain(place.label).replaceAll(" ", "")));
  function add(label: string, what: string, target: At, from: At, all?: At[], also: string[] = []) {
    const key = plain(label).replaceAll(" ", "");
    if (known.has(key)) return;
    known.add(key);
    found.push({ place: { id: `found-${key}`, label, target, from }, what, ...namesFor(label, also.filter((name) => name !== label)), all });
  }
  const byName = (file: Shape, wanted: (feature: Shape["features"][number]) => boolean = () => true) => {
    const groups = new Map<string, Feature<Shape["features"][number]["geometry"]>[]>();
    for (const feature of file.features) {
      const { name } = feature.properties;
      if (name && wanted(feature)) groups.set(name, [...(groups.get(name) ?? []), feature]);
    }
    return [...groups].map(([name, parts]) => [name, parts.map((part) => pointsOf(part as Shape["features"][number])).sort((a, b) => b.length - a.length)] as const);
  };

  for (const { name, at } of MONUMENTS) {
    const target = toLonLat(at, placement);
    // Some places are the same monument under a shorter name
    if (PLACES.every((place) => metres(place.target, target) > 40)) add(name, "Monument", target, beside(target, 45, -110));
  }
  // The others are called "Path bridge" or "Bridge on …", which tells nobody which one is meant
  for (const { name, at, turn } of BRIDGES) if (!/^(Path bridge|Bridge on)/.test(name)) {
    const target = toLonLat(at, placement);
    add(name, "Bridge", target, beside(target, 40, turn + 50));
  }
  // Before the names in the map data, because these open a panel with everything known about the place
  for (const place of facts.places) {
    const { label, target, from } = viewOf(place);
    add(label, place.kind === "pond" ? "Water" : "Garden", target, from, undefined, [place.name_de]);
  }
  for (const [name, parts] of byName(water)) add(name, "Water", middle(parts[0]), beside(middle(parts[0]), 80, -110));
  for (const [name, parts] of byName(paths)) {
    const half = Math.floor((parts[0].length - 1) / 2);   // a point on the path itself
    add(name, "Path", parts[0][half], parts[0][half + 1], parts.flat());
  }
  for (const [name, parts] of byName(furniture, (feature) => feature.properties.kind === "Artwork")) add(name, "Artwork", parts[0][0], beside(parts[0][0], 25, -110));
  found.push(...stopsNamed(stops));
  return found.sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what));
}
/** "Weg" should list the paths before the bridges that are called after them. */
const ORDER = ["Place", "Garden", "Water", "Path", "Monument", "Bridge", "Artwork", "Station", "Bus stop"];

/** Loads the names once, when someone opens the search. */
export const loadNamed = once(gather);
