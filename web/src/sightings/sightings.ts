/**
 * Plants, animals and fungi that people reported on iNaturalist. The pipeline (sightings.py) selects the
 * records and packs them into short rows; this file unpacks and draws them. Nothing is downloaded until
 * the layer is switched on, and photos come from iNaturalist only when a sighting is opened.
 */
import type { FeatureCollection, Point } from "geojson";
import type { FilterSpecification, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { once, read } from "../data/data.ts";
import { language } from "../i18n/language.ts";
import { dayOfYear } from "../live/seasons.ts";
import { pinAt, showPins } from "../map/pins.ts";

/** In the order of the numbers in the file. */
export const GROUPS = {
  plants: { label: "Plants", colour: "#7ac142" },
  birds: { label: "Birds", colour: "#6b35c9" },
  insects: { label: "Insects", colour: "#ffc21f" },
  animals: { label: "Other animals", colour: "#e0452f" },
  fungi: { label: "Fungi and lichens", colour: "#7b4b2a" },
} as const;
export type GroupId = keyof typeof GROUPS;
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];

type Row = [lon: number, lat: number, species: number, date: string, person: number, licence: number, id: number,
  accuracy: number | null, photo: string | null, photoLicence: number | null, photographer: number | null, unconfirmed: 0 | 1];

export interface SightingsFile {
  stats: {
    downloaded: string; register_updated: string; accuracy_m: number;
    sightings: number; species: number; observers: number; accuracy_unknown: number;
    groups: Record<GroupId, { sightings: number; species: number }>;
    left_out: { blurred: number; inaccurate: number; no_licence: number; no_changes: number; other_kingdom: number };
    /** All other figures are about the confirmed ones only. */
    unconfirmed: { downloaded: string; sightings: number };
  };
  species: [scientific: string, en: string | null, de: string | null, group: number,
    /** The photo on its pins. Null where no openly licensed one exists. */
    portrait: [photo: string, licence: number, photographer: number] | null][];
  people: string[];
  licences: string[];
  sightings: Row[];
}

export interface Sighting {
  at: [number, number];
  scientific: string;
  en: string | null;
  de: string | null;
  group: GroupId;
  date: string;
  observer: string;
  licence: string;
  /** How far off the position may be, in metres. Null where the record does not say. */
  accuracy: number | null;
  page: string;
  /** Nobody but the observer has named it yet, or the others disagree. */
  unconfirmed: boolean;
  photo: { url: string; licence: string; by: string } | null;
}

export function sightingAt(file: SightingsFile, index: number): Sighting {
  const [lon, lat, species, date, person, licence, id, accuracy, photo, photoLicence, photographer, unconfirmed] = file.sightings[index];
  const [scientific, en, de, group] = file.species[species];
  return {
    at: [lon, lat], scientific, en, de, group: GROUP_IDS[group], date, accuracy, unconfirmed: unconfirmed === 1,
    observer: file.people[person], licence: file.licences[licence],
    page: `https://www.inaturalist.org/observations/${id}`,
    photo: photo === null ? null : {
      url: photoUrl(photo, "medium"),
      licence: file.licences[photoLicence!], by: file.people[photographer!],
    },
  };
}

/** A name as its owner writes it, without the emojis that some add: "Hobby📸mit❤️zur Natur" -> "Hobby mit zur Natur". */
export const plainName = (name: string) => name.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]+/gu, " ").replace(/\s+/g, " ").trim() || name;

/** "123.jpg" -> the address of that photo. Squares are 75 pixels wide, medium ones up to 500. */
export const photoUrl = (photo: string, size: "square" | "medium") => `https://inaturalist-open-data.s3.amazonaws.com/photos/${photo.replace(".", `/${size}.`)}`;

/** Address of the licence text: "CC BY-NC" -> .../licenses/by-nc/4.0/ */
export const licenceUrl = (licence: string) => licence === "CC0"
  ? "https://creativecommons.org/publicdomain/zero/1.0/"
  : `https://creativecommons.org/licenses/${licence.slice(3).toLowerCase()}/4.0/`;

/** "Mandarin Duck (Aix galericulata)", so that both names can be typed. */
export const speciesLabel = ([scientific, en]: SightingsFile["species"][number]) => (en ? `${en} (${scientific})` : scientific);

/** The species that someone typed: a full label, or any of its names. */
export function findSpecies(file: SightingsFile, typed: string): number | null {
  const text = typed.trim().toLowerCase();
  if (!text) return null;
  const found = file.species.findIndex((s) => [speciesLabel(s), s[0], s[1], s[2]].some((name) => name?.toLowerCase() === text));
  return found < 0 ? null : found;
}

/** The common name in the chosen language, then the scientific one and the other common name. */
export function namesInOrder(scientific: string, en: string | null, de: string | null): string[] {
  const [first, second] = language() === "de" ? [de, en] : [en, de];
  return [...new Set([first ?? second, scientific, first && second])].filter((name): name is string => Boolean(name));
}

/**
 * First and last day, such as 2024-01-01. An empty text leaves that end open. `around` is a day of the year, 1 to 366:
 * then only sightings within two weeks of it count, whatever their year.
 */
export interface Range { from: string; until: string; around?: number }
export const AROUND_DAYS = 14;
export const ALL_TIME: Range = { from: "", until: "" };
export const yearRange = (year: string): Range => ({ from: `${year}-01-01`, until: `${year}-12-31` });
/** Days between two days of the year, the short way round, so that late December is close to January. */
export const daysApart = (a: number, b: number) => { const apart = Math.abs(a - b); return Math.min(apart, 366 - apart); };
export const inRange = ({ from, until, around }: Range, date: string) => (!from || date >= from) && (!until || date <= until)
  && (around === undefined || daysApart(dayOfYear(date), around) <= AROUND_DAYS);

export function countOf(file: SightingsFile, species: number, unconfirmed: boolean, range = ALL_TIME): number {
  return file.sightings.reduce((sum, row) => sum + Number(row[2] === species && (row[11] === 1) === unconfirmed && inRange(range, row[3])), 0);
}

export interface SightingsView {
  file: SightingsFile;
  groups: ReadonlySet<GroupId>;
  /** Show the unconfirmed ones as well. */
  unconfirmed: boolean;
  /** Only those seen in this time. */
  range: Range;
  /** One species alone. It shows even if its group is off. */
  species: number | null;
  /** The opened sighting. */
  chosen: number | null;
}

const DOTS_FROM = 16;   // zoomed out, the pins alone stand for them
const SOURCE = "sightings", RING = "sightings_chosen";
const size = (small: number, large: number) => ["interpolate", ["exponential", 1.4], ["zoom"], 13, small, 18, large];
const colour = ["match", ["get", "group"], ...GROUP_IDS.slice(1).flatMap((id) => [id, GROUPS[id].colour]), GROUPS.plants.colour];
const layers = [
  { id: SOURCE, type: "circle", source: SOURCE, minzoom: DOTS_FROM, paint: {
    // Confirmed ones are full dots, unconfirmed ones rings
    "circle-color": ["case", ["get", "unconfirmed"], "#ffffff", colour], "circle-radius": ["interpolate", ["exponential", 1.4], ["zoom"],
      13, ["case", ["get", "unconfirmed"], 2, 3], 18, ["case", ["get", "unconfirmed"], 5.5, 8]],
    "circle-stroke-color": ["case", ["get", "unconfirmed"], colour, "#ffffff"], "circle-stroke-width": ["interpolate", ["exponential", 1.4], ["zoom"],
      13, ["case", ["get", "unconfirmed"], 1.6, 0.8], 18, ["case", ["get", "unconfirmed"], 3.5, 1.8]] } },
  { id: RING, type: "circle", source: SOURCE, filter: ["==", ["get", "index"], -1], paint: {
    "circle-color": "#00000000", "circle-radius": size(9, 14), "circle-stroke-color": "#0b57d0", "circle-stroke-width": 3.5 } },
] as unknown as LayerSpecification[];

export function toPoints(file: SightingsFile): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: file.sightings.map(([lon, lat, species, date, , , , , , , , unconfirmed], index) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] },
      properties: { index, species, date, day: dayOfYear(date), group: GROUP_IDS[file.species[species][3]], unconfirmed: unconfirmed === 1 },
    })),
  };
}

/** Draws the sightings above everything else, also above the 3D trees. Null hides them. */
export function showSightings(map: MapLibre, view: SightingsView | null) {
  if (!map.getSource(SOURCE)) {
    if (!view) return;
    map.addSource(SOURCE, { type: "geojson", data: toPoints(view.file) });
    for (const layer of layers) map.addLayer(layer);
  }
  for (const { id } of layers) {
    map.setLayoutProperty(id, "visibility", view ? "visible" : "none");
    map.moveLayer(id);
  }
  showPins(map, view);
  if (!view) return;
  const { from, until, around } = view.range;
  const apart = ["abs", ["-", ["get", "day"], around ?? 0]];
  map.setFilter(SOURCE, ["all", from ? [">=", ["get", "date"], from] : true, until ? ["<=", ["get", "date"], until] : true,
    around !== undefined ? ["<=", ["min", apart, ["-", 366, apart]], AROUND_DAYS] : true,
    view.unconfirmed ? true : ["!", ["get", "unconfirmed"]],
    view.species !== null ? ["==", ["get", "species"], view.species] : ["in", ["get", "group"], ["literal", [...view.groups]]]] as FilterSpecification);
  map.setFilter(RING, ["==", ["get", "index"], view.chosen ?? -1]);
}

/** The sightings under a tap, newest first. Many share one spot, so there can be several. A pin answers for all it stands for. */
export function sightingsAt(map: MapLibre, { x, y }: { x: number; y: number }, reach = 6): number[] {
  if (!map.getLayer(SOURCE) || map.getLayoutProperty(SOURCE, "visibility") === "none") return [];
  const pinned = pinAt(map, { x, y });
  if (pinned) return pinned;
  if (map.getZoom() < DOTS_FROM) return [];
  const hits = map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: [SOURCE] });
  return [...new Set(hits.map((hit) => hit.properties.index as number))].sort((a, b) => b - a);   // the file is in order of date
}


export const loadSightings = once(async () => {
  const file = await read<SightingsFile>("sightings.json");
  return { ...file, people: file.people.map(plainName) };
});
