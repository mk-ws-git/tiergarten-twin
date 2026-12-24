/**
 * What each kind of tree looks like when full grown. The register gives species, height, trunk and
 * sometimes crown width; it does not describe shape. The shapes here are drawn from the typical
 * habit of each species, so they illustrate the species and do not portray the single tree.
 */
export type Leaf = "oak" | "redoak" | "oval" | "heart" | "maple" | "small" | "round" | "pinnate" | "hand" | "lance" | "needle" | "feather" | "fan";
export type Bark = "rough" | "smooth" | "birch" | "plane" | "red";

export interface Form {
  /** Half width of the crown (0 to 1) from its foot (0) to its top (1). */
  outline: [number, number][];
  /** Where the crown starts, as a share of the tree's height. */
  foot: number;
  /** Crown width by height, used to build the model. The real sizes stretch it. */
  aspect: number;
  /** Leaf masses that make up the crown, and the size of each by crown width. */
  masses: number;
  mass: number;
  /** 1 is a closed crown; lower lets the sky through. */
  dense: number;
  /** How steeply limbs rise, 0 flat to 2 steep. */
  rise: number;
  /** How far the foliage hangs, 0 to 1. */
  hang: number;
  /** How uneven the crown is, 0 for a clipped shape. */
  wild: number;
  leaf: Leaf;
  bark: Bark;
  colour: string;
}

const base: Form = {
  outline: [[0, 0.5], [0.25, 0.92], [0.45, 1], [0.7, 0.86], [0.9, 0.5], [1, 0.18]],
  foot: 0.24, aspect: 0.45, masses: 26, mass: 0.2, dense: 1, rise: 0.8, hang: 0, wild: 0.3, leaf: "oval", bark: "rough", colour: "#567a34",
};
const CONE: Form["outline"] = [[0, 0.85], [0.12, 1], [0.5, 0.6], [0.85, 0.2], [1, 0.04]];
const COLUMN: Form["outline"] = [[0, 0.6], [0.2, 0.95], [0.6, 1], [0.85, 0.65], [1, 0.12]];
const VASE: Form["outline"] = [[0, 0.22], [0.3, 0.6], [0.65, 1], [0.85, 0.85], [1, 0.35]];

const make = (change: Partial<Form>): Form => ({ ...base, ...change });

export const FORMS = {
  oak: make({ outline: [[0, 0.45], [0.2, 0.9], [0.5, 1], [0.75, 0.95], [0.92, 0.72], [1, 0.4]], foot: 0.22, masses: 17, mass: 0.27, rise: 0.35, dense: 0.85, wild: 0.55, leaf: "oak", colour: "#4d6526" }),
  redoak: make({ outline: [[0, 0.3], [0.3, 0.72], [0.6, 1], [0.85, 0.85], [1, 0.4]], foot: 0.32, masses: 22, rise: 0.8, wild: 0.4, leaf: "redoak", bark: "smooth", colour: "#6a8132" }),
  beech: make({ outline: [[0, 0.6], [0.2, 0.95], [0.45, 1], [0.7, 0.84], [0.9, 0.46], [1, 0.14]], foot: 0.16, masses: 38, mass: 0.18, wild: 0.2, dense: 1.15, rise: 1, leaf: "oval", bark: "smooth", colour: "#46713a" }),
  maple: make({ outline: [[0, 0.6], [0.2, 0.96], [0.5, 1], [0.75, 0.9], [0.92, 0.6], [1, 0.25]], foot: 0.2, masses: 32, wild: 0.18, dense: 1.1, leaf: "maple", colour: "#5f8541" }),
  silvermaple: make({ outline: VASE, foot: 0.18, dense: 0.75, rise: 1.3, hang: 0.25, leaf: "maple", colour: "#8aa676" }),
  fieldmaple: make({ foot: 0.16, aspect: 0.6, masses: 30, dense: 1.1, leaf: "small", colour: "#718a34" }),
  lime: make({ outline: [[0, 0.72], [0.15, 1], [0.4, 0.95], [0.7, 0.7], [0.9, 0.35], [1, 0.08]], foot: 0.14, masses: 34, dense: 1.15, hang: 0.1, wild: 0.18, leaf: "heart", colour: "#7d9a45" }),
  hornbeam: make({ outline: [[0, 0.5], [0.2, 0.85], [0.45, 1], [0.7, 0.8], [0.9, 0.4], [1, 0.1]], foot: 0.1, masses: 34, mass: 0.18, dense: 1.1, rise: 1.4, wild: 0.22, leaf: "oval", bark: "smooth", colour: "#64832c" }),
  alder: make({ outline: [[0, 0.7], [0.2, 1], [0.5, 0.82], [0.8, 0.45], [1, 0.08]], foot: 0.18, aspect: 0.34, masses: 28, dense: 0.85, rise: 0.4, leaf: "round", colour: "#3a5533" }),
  ash: make({ outline: [[0, 0.4], [0.3, 0.85], [0.6, 1], [0.85, 0.75], [1, 0.25]], foot: 0.3, masses: 15, mass: 0.23, dense: 0.62, wild: 0.5, rise: 1.1, leaf: "pinnate", colour: "#6e9558" }),
  birch: make({ outline: [[0, 0.65], [0.25, 1], [0.5, 0.85], [0.8, 0.45], [1, 0.08]], foot: 0.22, aspect: 0.38, masses: 24, mass: 0.17, dense: 0.6, rise: 1.3, hang: 0.55, leaf: "small", bark: "birch", colour: "#94a65b" }),
  chestnut: make({ outline: [[0, 0.75], [0.2, 1], [0.5, 0.97], [0.8, 0.68], [1, 0.16]], foot: 0.15, aspect: 0.5, masses: 32, mass: 0.21, dense: 1.1, rise: 0.4, leaf: "hand", colour: "#3a5c2a" }),
  elm: make({ outline: VASE, foot: 0.2, masses: 24, wild: 0.4, rise: 1.3, leaf: "oval", colour: "#4b6f33" }),
  plane: make({ outline: [[0, 0.6], [0.25, 1], [0.6, 0.98], [0.85, 0.68], [1, 0.25]], foot: 0.26, aspect: 0.55, masses: 20, wild: 0.45, mass: 0.22, dense: 0.8, rise: 0.7, leaf: "maple", bark: "plane", colour: "#8a9f5e" }),
  feathery: make({ outline: [[0, 0.35], [0.35, 0.85], [0.65, 1], [0.85, 0.8], [1, 0.35]], foot: 0.35, masses: 13, wild: 0.6, dense: 0.55, rise: 0.9, leaf: "pinnate", colour: "#92a657" }),
  poplar: make({ outline: COLUMN, foot: 0.2, aspect: 0.4, masses: 28, dense: 0.8, rise: 1.5, leaf: "round", colour: "#80996a" }),
  column: make({ outline: COLUMN, foot: 0.08, aspect: 0.2, masses: 26, mass: 0.34, dense: 0.95, wild: 0.08, rise: 2, leaf: "oval", colour: "#4c7340" }),
  willow: make({ outline: [[0, 0.7], [0.3, 1], [0.65, 0.95], [0.88, 0.65], [1, 0.25]], foot: 0.2, aspect: 0.65, masses: 22, dense: 0.8, rise: 1, hang: 0.3, leaf: "lance", colour: "#9db183" }),
  weeping: make({ outline: [[0, 0.95], [0.35, 1], [0.7, 0.9], [0.9, 0.6], [1, 0.25]], foot: 0.12, aspect: 0.75, masses: 26, mass: 0.2, dense: 1, rise: 1.2, hang: 1, leaf: "lance", colour: "#a2b168" }),
  blossom: make({ foot: 0.24, aspect: 0.65, masses: 20, mass: 0.24, dense: 0.9, rise: 0.8, leaf: "small", bark: "smooth", colour: "#6f8b4f" }),
  ginkgo: make({ outline: CONE.map(([t, r]) => [t, Math.min(1, r * 1.2)]), foot: 0.2, aspect: 0.4, masses: 20, dense: 0.65, rise: 1.1, leaf: "fan", colour: "#91a854" }),
  pine: make({ outline: [[0, 0.55], [0.4, 1], [0.75, 0.85], [1, 0.3]], foot: 0.55, aspect: 0.35, masses: 12, wild: 0.6, mass: 0.24, dense: 0.95, rise: 0.3, leaf: "needle", bark: "red", colour: "#3b6152" }),
  conifer: make({ outline: CONE, foot: 0.1, aspect: 0.36, masses: 44, mass: 0.15, dense: 0.9, wild: 0.12, rise: -0.1, hang: 0.15, leaf: "feather", bark: "red", colour: "#76935a" }),
  evergreen: make({ outline: [[0, 0.85], [0.25, 1], [0.6, 0.75], [1, 0.12]], foot: 0.03, aspect: 0.6, masses: 34, mass: 0.2, dense: 1.3, wild: 0.1, rise: 0.8, leaf: "feather", bark: "red", colour: "#25452b" }),
  /** No species is known: trees estimated from the height data. */
  unknown: make({ dense: 0.9, colour: "#6f7d58" }),
} satisfies Record<string, Form>;

export type FormId = keyof typeof FORMS;

const BY_GENUS: Record<string, FormId> = {
  Quercus: "oak", Acer: "maple", Fagus: "beech", Tilia: "lime", Carpinus: "hornbeam", Alnus: "alder", Fraxinus: "ash",
  Betula: "birch", Aesculus: "chestnut", Ulmus: "elm", Platanus: "plane", Robinia: "feathery", Ailanthus: "feathery",
  Gleditsia: "feathery", Sophora: "feathery", Gymnocladus: "feathery", Koelreuteria: "feathery", Pterocarya: "ash",
  Juglans: "ash", Pinus: "pine", Prunus: "blossom", Malus: "blossom", Pyrus: "blossom", Crataegus: "blossom",
  Sorbus: "blossom", Parrotia: "blossom", Corylus: "lime", Populus: "poplar", Salix: "willow", Liquidambar: "maple",
  Liriodendron: "plane", Celtis: "elm", Ginkgo: "ginkgo", Taxodium: "conifer", Metasequoia: "conifer", Larix: "conifer",
  Sequoiadendron: "conifer", Tsuga: "conifer", Thuja: "evergreen", Taxus: "evergreen", Ilex: "evergreen",
  Cercidiphyllum: "lime", Davidia: "lime", Catalpa: "lime", Castanea: "oak",
};

/** Garden forms and species that differ from the rest of their genus. */
const BY_NAME: [RegExp, FormId][] = [
  [/'(Fastigiata|Italica|Amanogawa|Dawyck[^']*|Columella)'/, "column"],
  [/'(Tristis|Pendula|Youngii)'/, "weeping"],
  [/^Quercus rubra/, "redoak"],
  [/^Acer campestre/, "fieldmaple"],
  [/^Acer saccharinum/, "silvermaple"],
];
/** Varieties sold for their dark red leaves. */
const RED_LEAVES = /'(Purpurea|Dawyck Purple|Crimson King|Schwedleri|Royalty|Profusion)'/;

/** An unlisted genus gets the plain rounded crown of "unknown", in the green of a registered tree. */
export function formOf(tree: { genus?: unknown; species?: unknown }): FormId {
  const species = String(tree.species ?? "");
  return BY_NAME.find(([name]) => name.test(species))?.[1] ?? BY_GENUS[String(tree.genus)] ?? "unknown";
}

export function leafColour(form: FormId, species: unknown): string {
  return RED_LEAVES.test(String(species ?? "")) ? "#5e3238" : FORMS[form].colour;
}

/** Makes a crown up to 30% darker or lighter by chance (0 to 1). A share, because a fixed step turns dark evergreens black. */
export function shaded<Colour extends { multiplyScalar(by: number): Colour }>(colour: Colour, chance: number): Colour {
  return colour.multiplyScalar(0.7 + 0.6 * chance);
}

/** Half width of the crown at a share t of its height. */
export function outlineAt(form: Form, t: number): number {
  const points = form.outline;
  const next = points.findIndex(([at]) => at >= t);
  if (next <= 0) return points[next === 0 ? 0 : points.length - 1][1];
  const [[t0, r0], [t1, r1]] = [points[next - 1], points[next]];
  return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
}

/** Median crown width by height for each genus with enough recorded crowns; the rest use the park's ratio. */
export function crownRatios(trees: { genus?: unknown; height_m?: unknown; crown_m?: unknown }[], enough = 20): Map<string, number> {
  const groups = new Map<string, number[]>();
  for (const { genus, height_m, crown_m } of trees) {
    if (!(Number(height_m) > 0 && Number(crown_m) > 0)) continue;
    const key = String(genus);
    groups.set(key, [...(groups.get(key) ?? []), Number(crown_m) / Number(height_m)]);
  }
  return new Map([...groups].filter(([, all]) => all.length >= enough).map(([genus, all]) => {
    all.sort((a, b) => a - b);
    const half = all.length >> 1;
    return [genus, all.length % 2 ? all[half] : (all[half - 1] + all[half]) / 2];
  }));
}
