import type { Map as MapLibre } from "maplibre-gl";
import { direction } from "../walk/walk.ts";

export interface Place { id: string; label: string; target: [number, number]; from: [number, number];
  /** Seen from high above in 3D, because trees would hide it. */
  steep?: boolean }

/** Named views: what to look at, and where to stand. */
export const PLACES: Place[] = [
  { id: "column", label: "Siegessäule", target: [13.350096, 52.514509], from: [13.3528, 52.51478] },
  { id: "gate", label: "Brandenburg Gate", target: [13.3777, 52.51627], from: [13.37625, 52.51616] },
  { id: "bellevue", label: "Schloss Bellevue", target: [13.352876, 52.517493], from: [13.353674, 52.517124] },
  { id: "soviet", label: "Soviet War Memorial", target: [13.37192, 52.516631], from: [13.371989, 52.516219] },
  { id: "bismarck", label: "Bismarck Memorial", target: [13.349743, 52.515898], from: [13.349752, 52.515664] },
  { id: "composers", label: "Beethoven, Haydn, Mozart", target: [13.370333, 52.51375], from: [13.370338, 52.513615] },
  { id: "goethe", label: "Goethe Memorial", target: [13.376368, 52.5138], from: [13.376571, 52.513854] },
  { id: "lake", label: "Neuer See", target: [13.34239, 52.51152], from: [13.34301, 52.51114] },
  { id: "english", label: "Englischer Garten", target: [13.34695, 52.51692], from: [13.34651, 52.51738] },
  { id: "teahouse", label: "Beds by the teahouse", target: [13.34797, 52.51686], from: [13.34778, 52.51702], steep: true },
  { id: "roses", label: "Rosengarten", target: [13.35697, 52.51385], from: [13.35722, 52.51358], steep: true },
  { id: "flora", label: "Floraplatz", target: [13.36915, 52.51466], from: [13.36932, 52.51451], steep: true },
  { id: "steppe", label: "Steppengarten", target: [13.37117, 52.51427], from: [13.37085, 52.51411], steep: true },
  { id: "luise", label: "Luiseninsel", target: [13.36425, 52.51112], from: [13.36448, 52.51092], steep: true },
  { id: "venus", label: "Venusbassin", target: [13.3703, 52.51438], from: [13.37053, 52.51385] },
  { id: "avenue", label: "Großer Weg", target: [13.34446, 52.51182], from: [13.345777, 52.51122] },
];

/** A place someone chose. A new object each time, so that choosing the same place again works. */
export interface Visit {
  /** Null is the whole park. */
  place: Place | null;
  /** One point, such as a sighting. It goes before the place. */
  spot?: [number, number];
  /** Points that should all fit on the map. They go before the place too. */
  all?: [number, number][];
  /** Stay here when an analysis opens, which otherwise starts with the whole park. */
  stay?: boolean;
  /** Written on the map at the place, for something that was searched. */
  name?: string;
}

export const PARK_BOUNDS: [[number, number], [number, number]] = [[13.3316, 52.5092], [13.3771, 52.5197]];

/** Move the map camera to a place, or back to the whole park. */
export function lookAt(map: MapLibre, place: Place | null, solid: boolean) {
  if (!place) {
    if (solid) map.flyTo({ ...overview(), duration: 1600 });
    else map.fitBounds(PARK_BOUNDS, { padding: 24, pitch: map.getPitch(), bearing: map.getBearing(), duration: 1200 });
    return;
  }
  const [[lon, lat], [fromLon, fromLat]] = [place.target, place.from];
  if (!solid) {
    map.flyTo({ center: place.target, zoom: 17, duration: 1600 });
    return;
  }
  const shrink = Math.cos((lat * Math.PI) / 180);   // a degree of longitude is shorter than one of latitude
  map.flyTo({ center: place.target, zoom: place.steep ? 18.2 : 17.4, pitch: place.steep ? 42 : 74, bearing: direction([fromLon * shrink, fromLat], [lon * shrink, lat]), duration: 2200 });
}

/** How far a tapped point moves up so that the panel at the lower edge of a phone does not cover it. */
export const sheetLift = (map: MapLibre) => (window.innerWidth <= 760 ? map.getContainer().clientHeight * 0.17 : 0);

/** Move the camera above one point. */
export function lookAtSpot(map: MapLibre, spot: [number, number], view: "2d" | "3d" | "terrain") {
  map.flyTo({ center: spot, offset: [0, -sheetLift(map)], zoom: Math.max(map.getZoom(), 16.5), pitch: view === "2d" ? 0 : 60, duration: 1200 });
}

/** Fit points on the map, below a bar that lies on its upper edge and beside or above a panel that covers `covered` pixels. */
export function lookAtAll(map: MapLibre, points: [number, number][], view: "2d" | "3d" | "terrain", covered = { bottom: 0, right: 0 }) {
  const [lon, lat] = [0, 1].map((axis) => points.map((point) => point[axis]));
  const flat = view === "2d";
  map.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], {
    padding: { top: 110, right: 30 + covered.right, bottom: 40 + covered.bottom, left: 30 }, maxZoom: 16.5, duration: 1200, pitch: flat ? 0 : map.getPitch(), bearing: flat ? 0 : map.getBearing(),
  });
}

/** The opening view of the 3D park. */
export const overview = () => ({
  center: [13.3512, 52.5152] as [number, number], zoom: window.innerWidth > 760 ? 15.7 : 15.2, pitch: 71, bearing: -38,
});
