/**
 * Lying snow. Bright Sky says whether snow falls now, but not how much lies. The depth comes from the weather
 * model of the German Weather Service (ICON), through Open-Meteo: an estimate for an area of about 2 km, not
 * a measurement in the park. How snow sits on trees is recorded nowhere, so that part is a simple rule of ours.
 */
import { PARK } from "./sun.ts";

export interface Snow {
  /** Depth on the ground in cm. */
  depth: number;
  /** Snow held by the crowns, 0 to 1. */
  crowns: number;
}
export interface LiveSnow extends Snow { time: Date }

export const NO_SNOW: Snow = { depth: 0, crowns: 0 };
/** What "Preview: Snow" lays on the park, and the choices for the ground. */
export const SNOWY: Snow = { depth: 8, crowns: 1 };
export const DEPTHS: Record<number, string> = { 0: "None", 2: "Thin, 2 cm", 15: "Deep, 15 cm" };

const share = (x: number) => Math.min(1, Math.max(0, x));

/** How much of the ground is white, 0 to 1. Less than half a centimetre counts as none, 5 cm hide the grass. */
export const whiteness = (cm: number): number => (cm < 0.5 ? 0 : share(0.3 + (0.7 * (cm - 0.5)) / 4.5));

/**
 * Snow in the crowns after these hours, oldest first. Each hour adds its snowfall. A little always drops off,
 * and much more above freezing. 3 cm fill a crown. The numbers are illustrative.
 */
export function crownLoad(snowfall: (number | null)[], temperature: (number | null)[]): number {
  let load = 0;
  snowfall.forEach((cm, i) => { load = load * 0.97 * Math.exp(-0.35 * Math.max(0, temperature[i] ?? 0)) + (cm ?? 0); });
  return share(load / 3);
}

export const previewSnow = (depth: number): Snow => ({ depth, crowns: whiteness(depth) });

interface Answer {
  current: { time: number; snow_depth: number | null };   // metres
  hourly: { snowfall: (number | null)[]; temperature_2m: (number | null)[] };   // cm, °C
}

export function readSnow({ current, hourly }: Answer): LiveSnow {
  if (typeof current.snow_depth !== "number") throw new Error("Open-Meteo: no snow depth");
  const depth = current.snow_depth * 100;
  return { depth, crowns: crownLoad(hourly.snowfall, hourly.temperature_2m), time: new Date(current.time * 1000) };
}

export async function currentSnow(): Promise<LiveSnow> {
  const url = `https://api.open-meteo.com/v1/dwd-icon?latitude=${PARK.lat}&longitude=${PARK.lon}`
    + "&current=snow_depth&hourly=snowfall,temperature_2m&past_hours=48&forecast_hours=1&timeformat=unixtime";
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Open-Meteo: HTTP ${response.status}`);
  return readSnow(await response.json());
}
