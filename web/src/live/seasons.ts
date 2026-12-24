/**
 * Leaves through the year. The days marked "recorded" are medians of what volunteers of the German Weather Service
 * (DWD) noted within 75 km of the park from 2009 to 2023; pipeline/tiergarten/leafdates.py works them out. All other
 * days are set around them by hand in the usual order of the species. Nobody observed the trees of the park for it.
 */
import type { FormId } from "../scene/forms.ts";

interface Year {
  /** Days of the year, as the weather service defines them: first leaves open, half of them coloured, half of them down. */
  unfold: number;
  coloured: number;
  fallen: number;
  autumn: string;
}

const YEARS: Partial<Record<FormId, Year>> = {
  oak: { unfold: 116, coloured: 294, fallen: 310, autumn: "#94692f" },   // recorded
  redoak: { unfold: 113, coloured: 295, fallen: 310, autumn: "#a2442a" },
  beech: { unfold: 110, coloured: 291, fallen: 306, autumn: "#b06f2e" },   // recorded
  maple: { unfold: 104, coloured: 284, fallen: 297, autumn: "#d3a033" },
  silvermaple: { unfold: 102, coloured: 286, fallen: 298, autumn: "#d2b256" },
  fieldmaple: { unfold: 104, coloured: 290, fallen: 303, autumn: "#d0ab36" },
  lime: { unfold: 106, coloured: 284, fallen: 298, autumn: "#c9ad41" },
  hornbeam: { unfold: 101, coloured: 293, fallen: 306, autumn: "#c2a03e" },
  alder: { unfold: 102, coloured: 304, fallen: 314, autumn: "#56602f" },   // unfolding recorded; drops its leaves green
  ash: { unfold: 120, coloured: 291, fallen: 299, autumn: "#a3a04c" },   // unfolding recorded
  birch: { unfold: 102, coloured: 286, fallen: 303, autumn: "#d3b23c" },   // recorded
  chestnut: { unfold: 102, coloured: 280, fallen: 296, autumn: "#a5682d" },   // recorded
  elm: { unfold: 106, coloured: 290, fallen: 302, autumn: "#c2a545" },
  plane: { unfold: 114, coloured: 301, fallen: 316, autumn: "#ac9049" },
  feathery: { unfold: 120, coloured: 291, fallen: 302, autumn: "#c4b04c" },
  poplar: { unfold: 106, coloured: 289, fallen: 300, autumn: "#c9b347" },
  willow: { unfold: 92, coloured: 306, fallen: 319, autumn: "#aeaa52" },
  weeping: { unfold: 90, coloured: 307, fallen: 321, autumn: "#c0b34c" },
  blossom: { unfold: 99, coloured: 288, fallen: 300, autumn: "#b8602f" },
  ginkgo: { unfold: 108, coloured: 300, fallen: 310, autumn: "#e0bf35" },
  conifer: { unfold: 98, coloured: 304, fallen: 319, autumn: "#a9602f" },   // recorded for larch; swamp cypress and dawn redwood follow it
};
const USUAL: Year = { unfold: 107, coloured: 292, fallen: 305, autumn: "#b58c3c" };
const EVERGREEN = new Set<FormId>(["pine", "evergreen"]);
const EVERGREEN_GENERA = new Set(["Sequoiadendron", "Tsuga", "Picea", "Abies", "Cedrus"]);

export interface Leaves {
  /** 0 is bare, 1 is full. */
  share: number;
  /** How far young leaves are from their summer green, 1 to 0. */
  young: number;
  /** How far the autumn colour has come, 0 to 1. */
  turned: number;
  autumn: string;
}

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** `chance` from 0 to 1 makes single trees up to 5 days early or late. */
export function leavesOn(day: number, form: FormId, genus?: unknown, chance = 0.5): Leaves {
  const { unfold, coloured, fallen, autumn } = YEARS[form] ?? USUAL;
  if (EVERGREEN.has(form) || EVERGREEN_GENERA.has(String(genus))) return { share: 1, young: 0, turned: 0, autumn };
  const at = day - 10 * (chance - 0.5);
  return {
    share: smooth((at - unfold) / 20) * (1 - smooth((at - fallen + 13) / 26)),
    young: 1 - smooth((at - unfold - 8) / 32),
    turned: smooth((at - coloured + 12) / 24),
    autumn,
  };
}

/** The ground: leaves lying under the trees, and grass that rests in winter. Both from 0 to 1. */
export function groundOn(day: number): { fallen: number; resting: number } {
  // Fallen leaves fade while they rot, most of them before the next summer
  const fallen = day > 200 ? smooth((day - 280) / 35) * (1 - 0.4 * smooth((day - 325) / 40)) : 0.6 * (1 - smooth((day - 20) / 80));
  const resting = day > 200 ? smooth((day - 300) / 45) : 1 - smooth((day - 65) / 40);
  return { fallen, resting };
}

/** Day of the year, 1 to 366, for a date such as 2026-12-23. */
export const dayOfYear = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86400000) + 1;

/** The date of a day of the year, such as 2026-12-23. */
export const dateOfDay = (year: number, day: number): string =>
  new Date(Date.UTC(year, 0, day)).toISOString().slice(0, 10);

/** One typical day for each season, chosen for how the trees look. */
export const SEASONS = {
  winter: { label: "Winter", day: 15 },
  spring: { label: "Spring", day: 125 },
  summer: { label: "Summer", day: 185 },
  autumn: { label: "Autumn", day: 296 },
} as const;
export type Season = keyof typeof SEASONS;
