/**
 * Greenness of the park in late summer, year by year. The pipeline (pipeline/tiergarten/drought.py)
 * works it out from satellite images; this file only draws the result. Nothing loads until it is opened.
 */
import type { ImageSource, Map as MapLibre } from "maplibre-gl";
import { type Corners, dataUrl, load } from "../data/data.ts";
import { t } from "../i18n/language.ts";

export type DroughtView = "off" | "compare" | number;   // a number is one summer

export interface Summer { year: number; rain_mm: number; images: number; lawn: number; wood: number; less_percent: number; more_percent: number }

interface Compared { area_ha: number; less_percent: number; more_percent: number; usual_percent: number; as_large_percent: number; moisture_less_percent: number; rain_link_r: number }

export interface DroughtStats {
  corners: Corners;
  change_from: number;
  rain_station: string;
  dry: number[];
  wet: number[];
  compared: Record<"lawn" | "wood", Compared>;
  park_less_percent: number;
  summers: Summer[];
  attribution: string;
  rain_attribution: string;
}

export const GREENNESS = { strongLess: "#8c510a", less: "#dfa14a", same: "#ece7d8", more: "#6db9ae", strongMore: "#01665e" };   // the same as in pipeline/config.yaml
const LAYER = "drought";

export function showDrought(map: MapLibre, stats: DroughtStats | null, view: DroughtView) {
  if (view === "off" || !stats) {
    if (map.getLayer(LAYER)) map.setLayoutProperty(LAYER, "visibility", "none");
    return;
  }
  const next = { url: dataUrl(`drought/${view}.png`), coordinates: stats.corners };
  const source = map.getSource<ImageSource>(LAYER);
  if (source) source.updateImage(next);
  else {
    map.addSource(LAYER, { type: "image", ...next });
    map.addLayer({ id: LAYER, type: "raster", source: LAYER, paint: { "raster-fade-duration": 0, "raster-resampling": "nearest", "raster-opacity": 0.92 } }, "official_parcels");
  }
  map.setLayoutProperty(LAYER, "visibility", "visible");
}

/** "2018, 2020 and 2022" */
export const listed = (years: number[]) => t("{years} and {last}", { years: years.slice(0, -1).join(", "), last: years.at(-1) });

/** How one summer's lawns compare with their own average, in words. */
export function lawnsIn(summer: Summer, from: number): string {
  if (summer.lawn <= -from) return t("Lawns were less green than their average.");
  if (summer.lawn >= from) return t("Lawns were greener than their average.");
  return t("Lawns were close to their average.");
}

/** Place of a summer by rain, starting with the driest: "the driest", "2nd driest", ... "the wettest". */
export function rainRank(summers: Summer[], year: number): string {
  const order = [...summers].sort((a, b) => a.rain_mm - b.rain_mm).map((s) => s.year);
  const place = order.indexOf(year);
  const back = order.length - 1 - place;
  const nth = (n: number, most: string) => t(n === 0 ? `the ${most}` : `the ${["2nd", "3rd", "4th", "5th"][n - 1]} ${most}`);
  return place <= back ? nth(place, "driest") : nth(back, "wettest");
}

export const loadDrought = () => load<DroughtStats>("drought.json");
