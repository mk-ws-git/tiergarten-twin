/**
 * What the pipeline found out about the sightings: which species stand out in a habitat (wildlife.py), and when
 * birds come and plants flower (phenology.py). This file reads both and answers for a date or a crossing distance.
 */
import type { HabitatId, Line, Reached } from "../analysis/habitats.ts";
import { load } from "../data/data.ts";
import { t } from "../i18n/language.ts";
import { AROUND_DAYS, daysApart } from "./sightings.ts";

export interface Typical {
  /** The Latin name, as in the sightings file. */
  name: string;
  /** Records that count, and how many of them lie in the habitat. */
  records: number;
  here: number;
  /** The same share, in percent, for all others of its group. */
  others_percent: number;
  /** Numbers of the habitat patches it was seen at. */
  patches: number[];
  /** Number of its group in the sightings file. */
  group: number;
  moves: "flies" | "on_foot" | "rooted";
}
export interface Wildlife {
  stats: { confirmed: number; used: number; accuracy_m: number; min_records: number; min_people: number; amphibians: number };
  habitats: Record<HabitatId, {
    near_m: number; tested: number; species: Typical[];
    orders_tested: number; orders: Omit<Typical, "patches" | "moves">[];
  }>;
}

/** First and last day of the year in Berlin, and the number of reports behind them. May run through the new year. */
export interface Season { from: number; until: number; records: number }
export interface WildSeasons {
  stats: { downloaded: string; min_birds: number; min_flowers: number; birds: number; plants: number };
  birds: Record<string, Season & { kind: "summer" | "winter" }>;
  plants: Record<string, Season>;
}

export type Phase = "start" | "on" | "end" | "off";

export function phaseOn({ from, until }: Season, day: number): Phase {
  const within = from <= until ? day >= from && day <= until : day >= from || day <= until;
  if (daysApart(day, from) <= AROUND_DAYS && daysApart(day, from) <= daysApart(day, until)) return "start";
  if (daysApart(day, until) <= AROUND_DAYS) return "end";
  return within ? "on" : "off";
}

export interface InSeason { name: string; season: Season; phase: Phase }

/** Those whose season it is, the ones just starting first. */
export function inSeason(all: Record<string, Season>, day: number): InSeason[] {
  const order: Phase[] = ["start", "on", "end"];
  return Object.entries(all).map(([name, season]) => ({ name, season, phase: phaseOn(season, day) }))
    .filter(({ phase }) => phase !== "off")
    .sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase) || b.season.records - a.season.records);
}

/** The next one to start after a day. */
export function nextToStart(all: Record<string, Season>, day: number): InSeason | null {
  const ahead = (from: number) => (from - day + 366) % 366;
  const [first] = Object.entries(all).filter(([, season]) => phaseOn(season, day) === "off").sort(([, a], [, b]) => ahead(a.from) - ahead(b.from));
  return first ? { name: first[0], season: first[1], phase: "off" } : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "mid-April". The counts are weekly, so a day would claim too much. */
export function roughly(day: number): string {
  const date = new Date(Date.UTC(2025, 0, day));
  const month = t(MONTHS[date.getUTCMonth()]);
  return date.getUTCDate() <= 10 ? t("early {month}", { month }) : date.getUTCDate() <= 20 ? t("mid-{month}", { month }) : t("late {month}", { month });
}
export const seasonWords = ({ from, until }: Season) => t("{from} to {to}", { from: roughly(from), to: roughly(until) });

/** In how many of the park's groups of patches a species was seen. */
export const groupsWith = (species: Pick<Typical, "patches">, reached: Reached): number =>
  new Set(species.patches.map((n) => reached.group[n]).filter((g) => g < reached.groups.length)).size;

/** Which species of the habitat were seen on both sides of a gap, and which on one side only. */
export function acrossGap(species: Typical[], reached: Reached, { a, b }: Line): { both: Typical[]; one: Typical[] } {
  const sides = [reached.group[a], reached.group[b]];
  const seen = species.filter((s) => s.moves !== "rooted")
    .map((s) => ({ s, count: sides.filter((side) => s.patches.some((n) => reached.group[n] === side)).length }));
  return { both: seen.filter(({ count }) => count === 2).map(({ s }) => s), one: seen.filter(({ count }) => count === 1).map(({ s }) => s) };
}

export const loadWildlife = () => load<Wildlife>("wildlife.json");
export const loadWildSeasons = () => load<WildSeasons>("wild_seasons.json");
