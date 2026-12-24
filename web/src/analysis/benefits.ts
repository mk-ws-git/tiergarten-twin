/**
 * Carbon and cooling of the registered trees. The pipeline (benefits.py) estimates both; this file colours the
 * tree dots of the flat map with the result. Nothing is downloaded until someone asks for it.
 */
import type { ExpressionSpecification, Map as MapLibre } from "maplibre-gl";
import { load } from "../data/data.ts";

export type BenefitView = "off" | "carbon" | "cooling";

export interface BenefitClass { from: number; label: string; colour: string; trees: number }

export interface Benefits {
  stats: {
    carbon: {
      trees: number; without: number;
      tonnes: number; least_tonnes: number; most_tonnes: number; second_tonnes: number;
      thick_trunks: number; thickest_tenth_percent: number;
      young: { since: number; trees_percent: number; carbon_percent: number };
      genera: { genus: string; percent: number; trees_percent: number }[];
      classes: BenefitClass[];
      open_grown: number; co2_per_carbon: number;
    };
    cooling: {
      canopy_ha: number; crowns_ha: number;
      litres_per_m2: [number, number]; kwh_per_litre: number;
      m3_day: [number, number]; mwh_day: [number, number];
      crown_fit: { trees: number; low_percent: number; high_percent: number };
      classes: BenefitClass[];
      official: { evaporates_mm_year: number; possible_mm_day: number };
    };
  };
  first_tree: string;
  last_tree: string;
  /** One value per tree, in the order of trees.json. null means that the register lacks trunk or height. */
  carbon_kg: (number | null)[];
  stretched_kg: (number | null)[];
  crown_m: (number | null)[];
}

export const UNKNOWN = "#9a9a94";
const crownArea = (width: number) => (Math.PI / 4) * width ** 2;

/** Two leading digits, because nothing here is known better than that. */
export const rounded = (value: number) => Number(value.toPrecision(2));

export interface TreeBenefit {
  carbonKg: number | null;
  co2Kg: number | null;
  /** The trunk is thicker than any tree behind the formula, so it counts as the thickest of those. */
  thicker: boolean;
  crownM: number | null;
  litres: [number, number] | null;
  kwh: [number, number] | null;
}

export function treeBenefit({ stats, carbon_kg, stretched_kg, crown_m }: Benefits, index: number): TreeBenefit {
  const [kg, crown] = [carbon_kg[index], crown_m[index]];
  const { litres_per_m2: [low, high], kwh_per_litre } = stats.cooling;
  const litres: [number, number] | null = crown === null ? null : [crownArea(crown) * low, crownArea(crown) * high];
  return {
    carbonKg: kg, co2Kg: kg === null ? null : kg * stats.carbon.co2_per_carbon,
    thicker: kg !== null && stretched_kg[index]! > kg,
    crownM: crown, litres, kwh: litres && [litres[0] * kwh_per_litre, litres[1] * kwh_per_litre],
  };
}

const state = (key: string) => ["feature-state", key];
const painted = new WeakSet<MapLibre>();

/** Hands every tree its values once. The colours then change without touching the 13,689 trees again. */
export function tellTrees(map: MapLibre, { carbon_kg, crown_m }: Benefits) {
  if (painted.has(map)) return;
  painted.add(map);
  carbon_kg.forEach((carbon, id) => map.setFeatureState({ source: "trees", id }, { carbon, crown: crown_m[id] }));
}

export function benefitColour(view: "carbon" | "cooling", { stats }: Benefits): ExpressionSpecification {
  const { classes } = stats[view];
  const value = view === "carbon" ? state("carbon") : ["*", Math.PI / 4, ["^", state("crown"), 2]];
  return ["case", ["==", state(view === "carbon" ? "carbon" : "crown"), null], UNKNOWN,
    ["step", value, classes[0].colour, ...classes.slice(1).flatMap((c) => [c.from, c.colour])]] as unknown as ExpressionSpecification;
}

/** Usual dots, except for cooling: there each circle is as wide as the crown once the map is close enough. */
export function treeRadius(view: BenefitView): ExpressionSpecification {
  const crown = ["coalesce", state("crown"), 0];
  // At this latitude, one metre is 0.17 pixels at zoom 13 and 5.5 pixels at zoom 18
  return (view === "cooling"
    ? ["interpolate", ["exponential", 2], ["zoom"], 13, ["+", 0.9, ["*", crown, 0.5 * 0.17]], 18, ["+", 0.9, ["*", crown, 0.5 * 5.5]]]
    : ["interpolate", ["exponential", 1.6], ["zoom"], 13, view === "carbon" ? 1.6 : 1.1, 18, 8]) as unknown as ExpressionSpecification;
}

export const loadBenefits = () => load<Benefits>("tree_benefits.json");
