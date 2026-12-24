/**
 * Everything the twin knows about one pond or garden. The pipeline (places.py) adds up the trees, the summer heat
 * and the history; the sightings are counted here, so they always fit the newest file of sightings.
 */
import type { Feature, MultiPolygon, Polygon } from "geojson";
import type { LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { load } from "../data/data.ts";
import type { Look, Size } from "../map/look.ts";
import type { SightingsFile } from "../sightings/sightings.ts";
import { PLACES, type Place } from "./places.ts";

type At = [number, number];
type Shape = Polygon | MultiPolygon;

export interface PlaceFacts {
  id: string;
  name: string;
  name_de: string;
  /** False where the map data has no name, so ours only describes where it is. */
  named: boolean;
  /** A spot or area is one that someone tapped or drew (area.ts). */
  kind: "pond" | "garden" | "spot" | "area";
  centre: At;
  area_m2: number;
  /** Registered ones inside the zone. `gap_percent` is the share of the zone that is woodland without any. */
  trees: { count: number; species: number; top: [string, number][]; gap_percent: number; planted_median?: number; planted_known?: number; tallest_m?: number };
  /** `measured` is the difference from the park's average, `model` a surface temperature. Never add or compare the two. */
  heat: { measured: number | null; model: number | null; sun_hours: number | null };
  history: { fact: { text: string; source: string } | null; seen: [year: number, text: string][]; look: [x: number, y: number, width: number] };
  outline: Shape;
  /** The outline and the ground around it, in which everything is counted. */
  zone: Shape;
  /** Only for a spot: what grows or lies there, from the map. */
  ground?: string;
  /** Only for a spot: the metres around it that count. */
  radius?: number | null;
  /** Part of a drawn area lies outside the park, where nothing is counted. */
  beyond_park?: boolean;
}
export interface PlacesFile { around_m: number; sources: Record<string, { name: string; url: string }>; places: PlaceFacts[] }

export const loadPlaceFacts = () => load<PlacesFile>("places.json");

/** Whether a point lies in a shape. Holes, such as islands in a lake, are outside. */
export function within([x, y]: At, shape: Shape): boolean {
  let inside = false;
  for (const ring of shape.type === "Polygon" ? shape.coordinates : shape.coordinates.flat()) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/** The pond or garden at a point. A pond in a garden wins, because it is the smaller of the two. */
export const placeAt = (places: PlaceFacts[], at: At): PlaceFacts | null =>
  places.filter((place) => within(at, place.outline)).sort((a, b) => a.area_m2 - b.area_m2)[0] ?? null;

/** The same file with only the sightings around a place. All other functions for sightings work on it. */
export const sightingsNear = (file: SightingsFile, place: PlaceFacts): SightingsFile =>
  ({ ...file, sightings: file.sightings.filter(([lon, lat]) => within([lon, lat], place.zone)) });

/** The satellite sees about 100 m, in cells of 90 m. Below two cells, a value says more about the surroundings. */
export const FINE_ENOUGH_M2 = 2 * 90 * 90;

/** A view of the place for the camera: one set by hand, or from beside it. */
export function viewOf(place: PlaceFacts): Place {
  const byHand = PLACES.find((known) => known.label === place.name);
  if (byHand) return byHand;
  const [lon, lat] = place.centre;
  return { id: place.id, label: place.name, target: place.centre, from: [lon - 0.0004, lat - 0.0007] };
}
export const factsNamed = (file: PlacesFile | null, name: string): PlaceFacts | null => file?.places.find((place) => place.name === name) ?? null;

export const outlinePoints = ({ outline }: PlaceFacts): At[] => (outline.type === "Polygon" ? outline.coordinates[0] : outline.coordinates.flatMap((part) => part[0])) as At[];

/** Where the comparison of old maps should open to show the place. */
export const lookOf = ([x, y, width]: PlaceFacts["history"]["look"], screen: Size): Look =>
  ({ x, y, scale: Math.min(screen.width / width, screen.height / (0.75 * width)) });

const SOURCE = "place";
const layers = [
  { id: "place_zone", type: "line", source: SOURCE, filter: ["==", ["get", "part"], "zone"], paint: { "line-color": "#0b57d0", "line-width": 1.5, "line-dasharray": [3, 2.5] } },
  { id: "place_outline", type: "line", source: SOURCE, filter: ["==", ["get", "part"], "outline"], paint: { "line-color": "#0b57d0", "line-width": 3 } },
] as unknown as LayerSpecification[];

/** Draws the outline of the open place, and dashed the zone in which its trees and sightings are counted. */
export function showPlace(map: MapLibre, place: PlaceFacts | null) {
  for (const { id } of layers) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  if (!place) return;
  const part = (name: "outline" | "zone"): Feature => ({ type: "Feature", properties: { part: name }, geometry: place[name] });
  const parts = place.zone === place.outline ? [part("outline")] : [part("zone"), part("outline")];
  map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: parts } });
  for (const layer of layers) map.addLayer(layer);
}
