/** Counts behind the species lists: how many, which, when first, and how it went over the years. Confirmed sightings only. */
import { rank } from "../data/search.ts";
import { ALL_TIME, GROUP_IDS, type GroupId, type Range, type SightingsFile, inRange, namesInOrder } from "./sightings.ts";

export interface Year { year: number; sightings: number; species: number; people: number }

export interface Kind {
  /** Its number in the file. */
  index: number;
  scientific: string;
  en: string | null;
  de: string | null;
  /** The species it counts as, or null for a name wider than a species. */
  species: string | null;
  sightings: number;
  first: string;
  last: string;
  /** Sightings per year, for the same years as in the overview. */
  perYear: number[];
}

export interface Overview {
  /** Rows of the file, oldest first. */
  rows: number[];
  sightings: number;
  species: number;
  people: number;
  years: Year[];
  /** January to December, all years together. */
  months: number[];
  /** Most seen first. */
  kinds: Kind[];
}

/** "Anas platyrhynchos f. domesticus" counts as Anas platyrhynchos, "Corvus" alone as no species. */
export function speciesOf(scientific: string): string | null {
  const words = scientific.split(" ");
  if (words.length < 2) return null;
  return words.includes("×") || words.includes("x") ? scientific : words.slice(0, 2).join(" ");
}

/** Confirmed sightings and species in each group, and all unconfirmed sightings, within a time. */
export function tally(file: SightingsFile, range: Range) {
  const groups = GROUP_IDS.map(() => ({ sightings: 0, species: new Set<string>() }));
  let unconfirmed = 0;
  for (const row of file.sightings) {
    if (!inRange(range, row[3])) continue;
    if (row[11]) { unconfirmed++; continue; }
    const [scientific, , , group] = file.species[row[2]];
    const species = speciesOf(scientific);
    groups[group].sightings++;
    if (species) groups[group].species.add(species);
  }
  return { unconfirmed, groups: groups.map(({ sightings, species }) => ({ sightings, species: species.size })) };
}

/** Everything about a group, or about one of its kinds. The years run without gaps to the end of the file or of the range. */
export function overviewOf(file: SightingsFile, group: GroupId, kind: number | null = null, range = ALL_TIME): Overview {
  const wanted = GROUP_IDS.indexOf(group);
  const rows = file.sightings.flatMap((row, i) => (!row[11] && file.species[row[2]][3] === wanted && (kind === null || row[2] === kind) && inRange(range, row[3]) ? [i] : []));
  const yearOf = (i: number) => Number(file.sightings[i][3].slice(0, 4));
  const newest = file.sightings.reduce((latest, row) => (row[11] ? latest : Math.max(latest, Number(row[3].slice(0, 4)))), 0);
  const lastYear = range.until ? Math.min(newest, Number(range.until.slice(0, 4))) : newest;
  const from = rows.length ? yearOf(rows[0]) : lastYear;
  const distinct = (some: number[], pick: (i: number) => unknown) => new Set(some.map(pick).filter((value) => value !== null)).size;
  const species = (i: number) => speciesOf(file.species[file.sightings[i][2]][0]);
  const person = (i: number) => file.sightings[i][4];

  const perYear = Array.from({ length: lastYear - from + 1 }, () => [] as number[]);
  const months = Array<number>(12).fill(0);
  const kinds = new Map<number, Kind>();
  for (const i of rows) {
    const [, , index, date] = file.sightings[i];
    const slot = yearOf(i) - from;
    perYear[slot].push(i);
    months[Number(date.slice(5, 7)) - 1]++;
    let entry = kinds.get(index);
    if (!entry) {
      const [scientific, en, de] = file.species[index];
      entry = { index, scientific, en, de, species: speciesOf(scientific), sightings: 0, first: date, last: date, perYear: perYear.map(() => 0) };
      kinds.set(index, entry);
    }
    entry.sightings++;
    entry.last = date;
    entry.perYear[slot]++;
  }
  return {
    rows, sightings: rows.length, species: distinct(rows, species), people: distinct(rows, person), months,
    years: perYear.map((some, n) => ({ year: from + n, sightings: some.length, species: distinct(some, species), people: distinct(some, person) })),
    kinds: [...kinds.values()].sort((a, b) => b.sightings - a.sightings || nameOf(a).localeCompare(nameOf(b))),
  };
}

export const nameOf = (kind: { scientific: string; en: string | null; de: string | null }) => namesInOrder(kind.scientific, kind.en, kind.de)[0];

export const SORTS = { most: "Most seen", first: "First reported", name: "Name" } as const;
export type Sort = keyof typeof SORTS;

export function listed(kinds: Kind[], sort: Sort, search: string): Kind[] {
  const text = search.trim().toLowerCase();
  const found = kinds.filter((k) => [k.scientific, k.en, k.de].some((name) => name?.toLowerCase().includes(text)));
  if (sort === "first") return found.sort((a, b) => a.first.localeCompare(b.first));
  if (sort === "name") return found.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  return found;
}

/** How often each kind was reported within a time, most seen first. Unconfirmed sightings count only if they are shown. */
export function countKinds(file: SightingsFile, range: Range, unconfirmed: boolean): { index: number; sightings: number }[] {
  const counts = file.species.map((_, index) => ({ index, sightings: 0 }));
  for (const row of file.sightings) if ((unconfirmed || !row[11]) && inRange(range, row[3])) counts[row[2]].sightings++;
  return counts.filter((kind) => kind.sightings > 0).sort((a, b) => b.sightings - a.sightings);
}

/** The Latin, English and German name. */
export const namesOf = (file: SightingsFile, kind: number) => file.species[kind].slice(0, 3) as (string | null)[];

/** Kinds whose English, German or Latin name holds the text. A name with a word that starts with it comes first. */
export const searchKinds = <T extends { index: number }>(file: SightingsFile, kinds: T[], search: string): T[] =>
  search.trim() ? rank(kinds, ({ index }) => namesOf(file, index), search) : kinds;

/** Rows of one kind that the map shows, newest first. */
export const rowsOf = (file: SightingsFile, kind: number, range: Range, unconfirmed: boolean): number[] =>
  file.sightings.flatMap((row, i) => (row[2] === kind && (unconfirmed || !row[11]) && inRange(range, row[3]) ? [i] : [])).reverse();

/** A round number at or above the highest column, whose half is whole too. */
export function axisTop(highest: number): number {
  for (let step = 1; ; step *= 10) for (const top of [2, 4, 6, 10]) if (top * step >= highest) return top * step;
}
