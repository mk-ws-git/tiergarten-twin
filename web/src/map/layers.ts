/**
 * The one place that describes the thematic layers: what they are called, how
 * they look, and which attributes the information panel shows.
 * To add a dataset, add an entry here and its file in public/data.
 */
import type { LayerSpecification } from "maplibre-gl";

export type LayerId = "vegetation" | "water" | "paths" | "furniture" | "lamps" | "trees" | "flower_beds" | "bus_stops";

export interface Field {
  key: string;
  label: string;
  unit?: string;
}

export interface ThemeLayer {
  id: LayerId;
  label: string;
  singular: string;
  swatch: string;
  shape: "area" | "line" | "point";
  visible: boolean;
  fields: Field[];
}

export const COVER = {
  water: { label: "Water", colour: "#2f7fd6" },
  woodland: { label: "Woodland", colour: "#4d7350" },
  shrubs: { label: "Shrubs", colour: "#8a9a5b" },
  grass: { label: "Grass and meadow", colour: "#c3cf9b" },
  other: { label: "Other or not mapped", colour: "#d9d5c8" },
} as const;

export const SURFACE: Record<string, { label: string; colour: string }> = {
  paving_stones: { label: "Paving stones", colour: "#6b4e8a" },
  paved: { label: "Paved, type not given", colour: "#2b2b2b" },
  gravel: { label: "Gravel", colour: "#d98324" },
  unpaved: { label: "Unpaved, type not given", colour: "#b0572c" },
  dirt: { label: "Dirt", colour: "#7a3b1d" },
  none: { label: "Not recorded", colour: "#9a9a94" },
};

export const THEME_LAYERS: ThemeLayer[] = [
  {
    id: "trees", label: "Registered trees", singular: "Tree", swatch: "#1d4a2c", shape: "point", visible: true,
    fields: [
      { key: "species", label: "Botanical name" },
      { key: "species_de", label: "German name" },
      { key: "planted", label: "Planted" },
      { key: "height_m", label: "Height", unit: "m" },
      { key: "crown_m", label: "Crown diameter", unit: "m" },
      { key: "trunk_cm", label: "Trunk circumference", unit: "cm" },
      { key: "number", label: "Tree number" },
    ],
  },
  {
    id: "flower_beds", label: "Flower beds", singular: "Plant bed", swatch: "#b5527a", shape: "area", visible: true,
    fields: [],   // these have a panel of their own
  },
  {
    id: "bus_stops", label: "Bus stops", singular: "Bus stop", swatch: "#1d7a3a", shape: "point", visible: true,
    fields: [{ key: "lines", label: "Lines" }, { key: "shelter", label: "Shelter" }, { key: "bench", label: "Bench" }, { key: "step_free", label: "Step-free" }],
  },
  {
    id: "furniture", label: "Benches and artworks", singular: "Park furniture", swatch: "#a4562a", shape: "point", visible: false,
    fields: [{ key: "kind", label: "Type" }],
  },
  {
    id: "lamps", label: "Street and park lamps", singular: "Lamp", swatch: "#d9922e", shape: "point", visible: false,
    fields: [
      { key: "kind", label: "Type" },
      { key: "power", label: "Power" },
      { key: "state", label: "State" },
      { key: "street", label: "Listed under" },
    ],
  },
  {
    id: "paths", label: "Paths", singular: "Path", swatch: "#fffdf6", shape: "line", visible: true,
    fields: [
      { key: "class", label: "Type" },
      { key: "surface", label: "Surface" },
      { key: "length_m", label: "Length of this stretch", unit: "m" },
    ],
  },
  {
    id: "water", label: "Water", singular: "Water body", swatch: COVER.water.colour, shape: "area", visible: true,
    fields: [
      { key: "class", label: "Type" },
      { key: "area_m2", label: "Area inside the park", unit: "m²" },
    ],
  },
  {
    id: "vegetation", label: "Vegetation areas", singular: "Vegetation area", swatch: COVER.woodland.colour, shape: "area", visible: true,
    fields: [
      { key: "class", label: "Type" },
      { key: "area_m2", label: "Area", unit: "m²" },
    ],
  },
];

export const surfaceColour = [
  "match", ["get", "surface"],
  ...Object.entries(SURFACE).filter(([k]) => k !== "none").flatMap(([k, v]) => [k, v.colour]),
  SURFACE.none.colour,
];

/**
 * The six most frequent genera; the rest share one colour so that the map stays readable.
 * Dots of any two genera can touch, so every pair was checked to differ, also with red-green colour blindness.
 */
export const GENUS: Record<string, { label: string; colour: string }> = {
  Quercus: { label: "Oak", colour: "#fa960b" },
  Acer: { label: "Maple", colour: "#9b0f1b" },
  Fagus: { label: "Beech", colour: "#583e97" },
  Tilia: { label: "Lime", colour: "#807718" },
  Carpinus: { label: "Hornbeam", colour: "#4dc3dd" },
  Alnus: { label: "Alder", colour: "#c367a7" },
  none: { label: "Other genera", colour: "#f4f1e8" },
};

/** First year of each class and its colour. */
export const PLANTED: { from: number; label: string; colour: string }[] = [
  { from: 0, label: "Before 1900", colour: "#2d0b45" },
  { from: 1900, label: "1900 to 1944", colour: "#7b2382" },
  { from: 1945, label: "1945 to 1969", colour: "#c8437a" },
  { from: 1970, label: "1970 to 1994", colour: "#f58c5a" },
  { from: 1995, label: "1995 or later", colour: "#fde59a" },
];

export type TreeColour = "plain" | "genus" | "planted";
export const treeColour: Record<TreeColour, unknown> = {
  plain: "#1d4a2c",
  genus: ["match", ["get", "genus"],
    ...Object.entries(GENUS).filter(([k]) => k !== "none").flatMap(([k, v]) => [k, v.colour]), GENUS.none.colour],
  planted: ["case", ["!", ["has", "planted"]], "#9a9a94",
    ["step", ["get", "planted"], PLANTED[0].colour, ...PLANTED.slice(1).flatMap((p) => [p.from, p.colour])]],
};

/** The same colours for the 3D trees. */
export function treeSwatch(by: TreeColour, tree: Record<string, string | number>): string {
  if (by === "genus") return (GENUS[tree.genus] ?? GENUS.none).colour;
  if (tree.planted === undefined) return "#9a9a94";
  return PLANTED.filter((p) => p.from <= Number(tree.planted)).at(-1)!.colour;
}

const selected = ["boolean", ["feature-state", "selected"], false];
const byZoom = (...stops: number[]) => ["interpolate", ["exponential", 1.6], ["zoom"], ...stops];

/** Extra views that explain the land or the data. All start switched off, except the relief. */
export type OverlayId = "vegetation_height" | "relief" | "slope" | "official_parcels" | "register_gaps";
export const OVERLAYS: { id: OverlayId; label: string; visible: boolean }[] = [
  { id: "vegetation_height", label: "Vegetation height", visible: false },
  { id: "relief", label: "Relief shading", visible: true },
  { id: "slope", label: "Slope", visible: false },
  { id: "official_parcels", label: "Official park parcels", visible: false },
  { id: "register_gaps", label: "Woodland without registered trees", visible: false },
];

/** Files of layers that are hidden at first. They load when someone switches them on. */
export const ON_DEMAND = {
  vegetation_height: "vegetation_height.png", slope: "slope.png", satellite: "sentinel2.png",
  official_parcels: "official_parcels.json", register_gaps: "register_gaps.json",
};

/** Drawn from bottom to top. */
export const MAP_LAYERS = [
  { id: "ground", type: "background", paint: { "background-color": "#ebe7dc" } },
  { id: "context_water", type: "fill", source: "context_water", paint: { "fill-color": "#b9d0e4" } },
  { id: "context_green", type: "fill", source: "context_green", paint: { "fill-color": "#dde2c9" } },   // lawns around the park
  { id: "context_roads", type: "line", source: "context_roads", layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#fbf9f3", "line-width": ["interpolate", ["exponential", 1.6], ["zoom"],
      13, ["match", ["get", "class"], ["trunk", "primary", "secondary"], 2.4, "tertiary", 1.6, 0.7],
      18, ["match", ["get", "class"], ["trunk", "primary", "secondary"], 26, "tertiary", 18, 9]] } },
  { id: "context_buildings", type: "fill", source: "context_buildings", paint: { "fill-color": "#d8d2c4" } },
  // The background photo layers go below "satellite"
  { id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" }, paint: { "raster-fade-duration": 0 } },
  { id: "park", type: "fill", source: "boundary", paint: { "fill-color": "#dfe3c8" } },
  { id: "vegetation", type: "fill", source: "vegetation",
    paint: {
      "fill-color": ["match", ["get", "cover"], "woodland", COVER.woodland.colour, "shrubs", COVER.shrubs.colour, COVER.grass.colour],
      "fill-opacity": 0.92,
    } },
  { id: "water", type: "fill", source: "water", paint: { "fill-color": COVER.water.colour } },
  { id: "slope", type: "raster", source: "slope", layout: { visibility: "none" }, paint: { "raster-fade-duration": 0, "raster-resampling": "nearest" } },
  { id: "vegetation_height", type: "raster", source: "vegetation_height", layout: { visibility: "none" }, paint: { "raster-fade-duration": 0, "raster-resampling": "nearest" } },
  { id: "relief", type: "hillshade", source: "relief",
    paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#26331f", "hillshade-highlight-color": "#fffbe8" } },
  { id: "official_parcels", type: "line", source: "official_parcels", layout: { visibility: "none" },
    paint: { "line-color": "#111111", "line-width": 1.6, "line-dasharray": [2, 1.5] } },
  { id: "register_gaps", type: "fill", source: "register_gaps", layout: { visibility: "none" },
    paint: { "fill-color": "#d21f3c", "fill-opacity": 0.65 } },
  { id: "area-selected", type: "line", source: "vegetation", paint: { "line-color": "#0b57d0", "line-width": 3, "line-opacity": ["case", selected, 1, 0] } },
  { id: "water-selected", type: "line", source: "water", paint: { "line-color": "#0a2c66", "line-width": 3, "line-opacity": ["case", selected, 1, 0] } },
  { id: "paths", type: "line", source: "paths", layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#fffdf6", "line-width": byZoom(13, 0.9, 18, 9) } },
  { id: "paths-selected", type: "line", source: "paths", layout: { "line-cap": "round" },
    paint: { "line-color": "#0b57d0", "line-width": byZoom(13, 3, 18, 12), "line-opacity": ["case", selected, 1, 0] } },
  { id: "flower_beds", type: "fill", source: "flower_beds", paint: { "fill-color": "#b5527a", "fill-opacity": 0.85 } },
  { id: "flower_beds-selected", type: "line", source: "flower_beds",
    paint: { "line-color": "#0b57d0", "line-width": 4, "line-opacity": ["case", selected, 1, 0] } },
  { id: "park-line", type: "line", source: "boundary", paint: { "line-color": "#1f3d2b", "line-width": 1.6 } },
  { id: "furniture", type: "circle", source: "furniture",
    paint: {
      "circle-color": "#a4562a", "circle-radius": byZoom(13, 1.2, 18, 6),
      "circle-stroke-color": ["case", selected, "#0b57d0", "#fffdf6"], "circle-stroke-width": ["case", selected, 3, 0.6],
    } },
  { id: "bus_stops", type: "circle", source: "bus_stops",
    paint: {
      "circle-color": "#f3d02f", "circle-radius": byZoom(13, 1.6, 18, 7),
      "circle-stroke-color": ["case", selected, "#0b57d0", "#1d7a3a"], "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 13, ["case", selected, 3, 1], 18, ["case", selected, 4.5, 3]],
    } },
  { id: "lamps", type: "circle", source: "lamps",
    paint: {
      "circle-color": "#d9922e", "circle-radius": byZoom(13, 1, 18, 5.5),
      "circle-stroke-color": ["case", selected, "#0b57d0", "#fffdf6"], "circle-stroke-width": ["case", selected, 3, 0.6],
    } },
  { id: "trees", type: "circle", source: "trees",
    paint: {
      "circle-color": treeColour.plain, "circle-radius": byZoom(13, 1.1, 18, 8),
      "circle-stroke-color": ["case", selected, "#0b57d0", "#1e2620"], "circle-stroke-width": ["case", selected, 3, 0.25],
    } },
  // Evening light for the 3D view: a dark film over the map, then the lamps shine through
  { id: "dusk", type: "background", layout: { visibility: "none" }, paint: { "background-color": "#0a1330", "background-opacity": 0 } },
  { id: "street-glow", type: "line", source: "context_roads", layout: { visibility: "none", "line-cap": "round" },
    filter: ["in", ["get", "class"], ["literal", ["trunk", "primary", "secondary", "tertiary"]]],
    paint: { "line-color": "#ffb45e", "line-blur": byZoom(13, 2, 18, 24), "line-width": byZoom(13, 3, 18, 34), "line-opacity": 0 } },
  { id: "lamp-glow", type: "circle", source: "lamps", layout: { visibility: "none" }, filter: ["==", ["get", "state"], "In use"],
    paint: { "circle-color": "#ffc476", "circle-blur": 1, "circle-pitch-alignment": "map", "circle-radius": byZoom(13, 3, 18, 60), "circle-opacity": 0 } },
] as unknown as LayerSpecification[];
