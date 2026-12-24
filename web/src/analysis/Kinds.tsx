/** The parts of the interface that show which trees grow in the park: the list, the bar on the map, what a tap tells. */
import { useMemo, useState } from "react";
import type { Selection } from "../data/data.ts";
import { useLoaded } from "../data/useLoaded.ts";
import { language, locale, number, t } from "../i18n/language.ts";
import { treeName, treeNameInText } from "../i18n/names.ts";
import { GENUS } from "../map/layers.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { type Facts, type Genus, type KindStats, type KindsMode, type KindsView, type Pick, factsOf, genusColour, loadKinds, pickColour } from "./kinds.ts";
import "./kinds.css";

const first = (text: string) => text[0].toUpperCase() + text.slice(1);
const MODES = { trees: "Single trees", areas: "By hectare" };
const LISTED = 12;
const share = (part: number, whole: number) => 100 * part >= whole ? t("{n}%", { n: Math.round(100 * part / whole) }) : t("under 1%");
const trees = (n: number) => n === 1 ? t("1 tree") : t("{n} trees", { n: number.format(n) });

/** What is chosen, and the counts once they are loaded. The hectares are flat, so 3D shows the single trees instead. */
export function useKinds(solid: boolean) {
  const [mode, setMode] = useState<KindsMode>("off");
  const [pick, setPick] = useState<Pick>(null);
  const { data: stats, failed } = useLoaded(loadKinds, mode !== "off");

  function choose(next: KindsMode, kind: Pick = null) {
    setMode(next);
    setPick(kind);
  }

  const view = useMemo<KindsView | null>(() => !stats || mode === "off" ? null
    : { stats, mode: solid ? "trees" : mode, pick }, [stats, mode, pick, solid]);
  return { mode, stats, failed, view, choose };
}
export type KindsTool = ReturnType<typeof useKinds>;
type Choose = (mode: KindsMode, pick?: Pick) => void;

export function KindsChoice({ tool, onChoose }: { tool: KindsTool; onChoose: Choose }) {
  const { mode, stats, view, failed } = tool;
  const on = mode !== "off";
  return (
    <fieldset>
      <legend>{t("Kinds of trees")}</legend>
      <label className="layer">
        <input type="checkbox" id="kinds" checked={on} onChange={() => onChoose(on ? "off" : "trees")} />
        {t("Colour the trees by kind")}
      </label>
      {on && failed && <p className="note" role="alert">{t("The list of trees could not be loaded. Switch it off and on to try again.")}</p>}
      {on && stats && view && (
        <>
          <div className="switch" role="radiogroup" aria-label={t("Show the kinds as")}>
            {(Object.entries(MODES) as [keyof typeof MODES, string][]).map(([key, label]) => (
              <label key={key}><input type="radio" id={`kinds-${key}`} name="kinds" checked={view.mode === key} onChange={() => onChoose(key)} /><span>{t(label)}</span></label>
            ))}
          </div>
          <Findings stats={stats} pick={view.pick} onChoose={onChoose} />
        </>
      )}
    </fieldset>
  );
}

function Findings({ stats, pick, onChoose }: { stats: KindStats; pick: Pick; onChoose: Choose }) {
  const { genera, most, up_to, recent, all } = stats;
  const top = genera.slice(0, 3);
  const wet = genera.find((g) => g.genus === "Alnus");
  const newest = recent.genera[0];
  return (
    <div className="kinds">
      <p><strong>{t("{species} species and hybrids from {length} genera are registered, but a few kinds dominate.", { species: stats.species, length: genera.length })}</strong>{t(" {top} make up {top2} of the trees.", { top: first(new Intl.ListFormat(locale()).format(top.map((g) => `${treeNameInText(g.genus)} (${share(g.trees, stats.trees)})`))), top2: share(top.reduce((sum, g) => sum + g.trees, 0), stats.trees) })}</p>
      <p>{t("{species} species account for {percent}% of the trees. At the other end, {species2} species have {trees} registered trees or fewer.", { species: most.species, percent: most.percent, species2: up_to.species, trees: up_to.trees })}</p>
      {wet && <p>{t("Alders keep to the ponds and ditches: {near_water}% stand within {water_m} m of mapped water, compared with {near_water2}% of all trees.", { near_water: wet.near_water, water_m: stats.water_m, near_water2: all.near_water })}</p>}
      <p>{t("Of the {trees} registered trees planted since {from}, {percent}% are {genus}s.", { trees: number.format(recent.trees), from: recent.from, percent: Math.round(newest.percent), genus: treeNameInText(newest.genus) })}</p>
      <h3>{t("All kinds")}</h3>
      <p className="note">{t("Choose one to see where it stands.")}</p>
      <GenusList genera={genera.slice(0, LISTED)} most={genera[0].trees} pick={pick} onChoose={onChoose} />
      <details open={genera.slice(LISTED).some((g) => holds(g, pick)) || undefined}>
        <summary>{t("{length} rarer genera", { length: genera.length - LISTED })}</summary>
        <GenusList genera={genera.slice(LISTED)} most={genera[0].trees} pick={pick} onChoose={onChoose} />
      </details>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("The city's tree register is the only source. It is empty in parts of the park, mostly in the east, so these are counts of registered trees, not of all trees. A kind that is missing here may still grow in the park.")}</p>
        <p>{t("Garden forms count with their species. {unnamed} trees, mostly elms bred from several species, have only their genus here. Names were not checked on site. The English names were added by hand.", { unnamed: stats.unnamed })}</p>
        <p>{t("Near water means within {water_m} m of a pond, ditch, canal or river in OpenStreetMap. The hectares show the most frequent genus, and only where at least {least_trees} registered trees stand.", { water_m: stats.water_m, least_trees: stats.least_trees })}</p>
        <p>{t("Trees: Geoportal Berlin, Baumbestand Berlin.")}</p>
      </details>
    </div>
  );
}

const holds = (genus: Genus, pick: Pick) => pick !== null && (genus.genus === pick || genus.species.some((s) => s.species === pick));

function GenusList({ genera, most, pick, onChoose }: { genera: Genus[]; most: number; pick: Pick; onChoose: Choose }) {
  return (
    <ul className="genera">
      {genera.map((g) => {
        const open = holds(g, pick);
        return (
          <li key={g.genus}>
            <Kind name={g.genus} facts={g} most={most} colour={genusColour(g.genus)} chosen={pick === g.genus} onChoose={onChoose} />
            {open && (
              <ul>
                {g.species.map((s) => <li key={s.species}><Kind name={s.species} de={s.de} facts={s} chosen={pick === s.species} onChoose={onChoose} /></li>)}
                {g.unnamed > 0 && <li className="note">{t("{unnamed} without a species", { unnamed: trees(g.unnamed) })}</li>}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** One line of the list. Choosing it again brings all kinds back. */
function Kind({ name, de, facts, most, colour, chosen, onChoose }: { name: string; de?: string; facts: Facts; most?: number; colour?: string; chosen: boolean; onChoose: Choose }) {
  return (
    <button id={`kind-${name.replace(" ", "-")}`} aria-pressed={chosen} onClick={() => onChoose("trees", chosen ? null : name)}>
      <span>{treeName(name)}<small><em>{name}</em>{de && language() === "en" && `, ${de}`}</small></span>
      <b>{number.format(facts.trees)}</b>
      {most && <i style={{ width: `${100 * facts.trees / most}%`, background: colour }} />}
    </button>
  );
}

/** The key stays on the map while the panel is closed. Its list finds any kind without opening the panel. */
export function KindsBar({ view, onChoose, onFindings }: { view: KindsView; onChoose: Choose; onFindings: () => void }) {
  const { stats, mode, pick } = view;
  const facts = pick && factsOf(stats, pick);
  const others = stats.genera.filter((g) => !(g.genus in GENUS)).reduce((sum, g) => sum + g.trees, 0);
  const counts = (genus: string) => stats.genera.find((g) => g.genus === genus)?.trees ?? others;
  const findings = <button id="kinds-findings" className="link" onClick={onFindings}>{t("Read the findings")}</button>;
  return (
    <section className="climatebar kindsbar float" aria-label={t("Kinds of trees")}>
      <header>
        <h2>{t("Kinds of trees")}</h2>
        <button id="close-kinds" className="iconic" aria-label={t("Close kinds of trees")} onClick={() => onChoose("off")}><Icon name="close" /></button>
      </header>
      {mode === "trees" && (
        <label className="pick">
          {t("Show")}
          <select id="kind" value={pick ?? ""} onChange={(e) => onChoose("trees", e.target.value || null)}>
            <option value="">{t("All kinds")}</option>
            {stats.genera.map((g) => (
              <optgroup key={g.genus} label={`${treeName(g.genus)} (${g.genus})`}>
                {(g.species.length !== 1 || g.unnamed > 0 || pick === g.genus) && <option value={g.genus}>{t("{genus}, all: {trees}", { genus: treeName(g.genus), trees: g.trees })}</option>}
                {g.species.map((s) => <option key={s.species} value={s.species}>{treeName(s.species)}: {s.trees}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {facts ? (
        <p className="note">
          <i className="point" style={{ background: pickColour(stats, pick) }} /> <strong>{t("{trees}, {trees2} of all registered.", { trees: trees(facts.trees), trees2: share(facts.trees, stats.trees) })}</strong>{" "}
          {facts.height_m !== undefined && t("Middle height {height_m} m. ", { height_m: facts.height_m })}
          {facts.trees >= stats.least_trees && t("{near_water}% stand near water, {in_woodland}% in mapped woodland (all trees: {near_water2}% and {in_woodland2}%). ", { near_water: facts.near_water, in_woodland: facts.in_woodland, near_water2: stats.all.near_water, in_woodland2: stats.all.in_woodland })}
          {findings}
        </p>
      ) : (
        <>
          <ul className="climate-key">
            {Object.entries(GENUS).map(([key, g]) => (
              <li key={key}><i className={mode === "trees" ? "point" : "area"} style={{ background: g.colour }} />{t(g.label)}{mode === "trees" && <b>{share(counts(key), stats.trees)}</b>}</li>
            ))}
          </ul>
          <p className="note">{mode === "trees" ? t("Registered trees only. Tap a tree for its species.") : t("Most frequent genus per hectare. Empty where fewer than {least_trees} trees are registered. Tap one for its mixture.", { least_trees: stats.least_trees })} {findings}</p>
        </>
      )}
    </section>
  );
}

/** One more line in a tree's information panel. */
export function TreeKind({ view, selection, onChoose }: { view: KindsView; selection: Selection; onChoose: Choose }) {
  const { species, genus } = selection.properties;
  const kind = view.stats.names[species] ?? String(genus);
  const facts = factsOf(view.stats, kind);
  if (!facts) return null;
  return (
    <div><dt>{t("{kind} in the register", { kind: treeName(kind) })}</dt>
      <dd>{trees(facts.trees)}{view.pick !== kind && <> <button id="show-kind" className="link" onClick={() => onChoose("trees", kind)}>{t("Show them")}</button></>}</dd></div>
  );
}

export function KindAreaInfo({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const area = selection.properties;
  return (
    <InfoSheet>
      <header>
        <h2>{t("One hectare")}<span>{t("Kinds of trees")}</span></h2>
        <button id="close-kind-area" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <dl>
        <div><dt>{t("Registered trees")}</dt><dd>{area.trees}</dd></div>
        <div><dt>{t("Species and hybrids")}</dt><dd>{area.species}</dd></div>
        {[1, 2, 3].filter((place) => area[`genus_${place}`]).map((place) => (
          <div key={place}><dt>{treeName(String(area[`genus_${place}`]))}</dt><dd>{t("{n}%", { n: area[`percent_${place}`] })}</dd></div>
        ))}
      </dl>
      <p className="note">{t("The three most frequent genera. Cells at the park's edge are smaller than a hectare.")}</p>
    </InfoSheet>
  );
}
