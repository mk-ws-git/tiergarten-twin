/** The parts of the interface that belong to trees and drought: the choice, the key on the map, what a tap tells. */
import { useState } from "react";
import type { Selection } from "../data/data.ts";
import { fixed, number, t } from "../i18n/language.ts";
import { treeName } from "../i18n/names.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { type Decade, type Rating, type ResilienceStats, type ResilienceView, SHARES, TOLERANCE, type Tolerance } from "./resilience.ts";

const ORDER: Tolerance[] = ["low", "medium", "high", "none"];
const FOREST_REPORT = "https://www.berlin.de/forsten/_assets/waldschutz/waldzustandsberichte/waldzustandsbericht_2026.pdf";
const VIEWS: Record<Exclude<ResilienceView, "off">, string> = { trees: "Single trees", areas: "By hectare" };

export function ResilienceChoice({ stats, view, onView, failed }: {
  stats: ResilienceStats | null; view: ResilienceView; onView: (view: ResilienceView) => void; failed: boolean;
}) {
  const on = view !== "off";
  return (
    <fieldset>
      <legend>{t("Trees and drought")}</legend>
      <label className="layer">
        <input type="checkbox" id="resilience" checked={on} onChange={() => onView(on ? "off" : "trees")} />
        {t("Drought tolerance of the trees")}
      </label>
      {on && failed && <p className="note" role="alert">{t("The tree scores could not be loaded. Switch it off and on to try again.")}</p>}
      {on && stats && (
        <>
          <div className="switch" role="radiogroup" aria-label={t("Show drought tolerance as")}>
            {(Object.entries(VIEWS) as [keyof typeof VIEWS, string][]).map(([key, label]) => (
              <label key={key}><input type="radio" id={`resilience-${key}`} name="resilience" checked={view === key} onChange={() => onView(key)} /><span>{t(label)}</span></label>
            ))}
          </div>
          <Findings stats={stats} />
        </>
      )}
    </fieldset>
  );
}

function Findings({ stats }: { stats: ResilienceStats }) {
  const { kinds, low_kinds, largest, postwar, low_if_limit, classes, trees } = stats;
  const top = kinds.slice(0, 3);
  return (
    <div className="resilience">
      <p className="note"><strong>{t("Estimated from the species, not from the health of each tree.")}</strong></p>
      <p>{t("{top} make up more than half of the registered trees. {species} is the weak point: it accounts for {percent}% of all trees with a low tolerance.", { top: top.map((k) => `${treeName(k.species)} (${t("{n}%", { n: Math.round(k.percent) })})`).join(", "), species: treeName(low_kinds[0].species), percent: Math.round(low_kinds[0].percent) })}</p>
      <h3>{t("When they were planted")}</h3>
      <p>{t("{percent}% date from {from} to {to}, when the park was replanted after the war. They grow old together.", { percent: Math.round(postwar.percent), from: postwar.from, to: postwar.to })}</p>
      <PlantingChart decades={stats.decades} />
      <h3>{t("Most frequent species")}</h3>
      <table>
        <thead><tr><th>{t("Species")}</th><th>{t("Share")}</th><th>{t("Tolerance")}</th></tr></thead>
        <tbody>
          {kinds.map((k) => (
            <tr key={k.species}><td>{treeName(k.species)}</td><td>{t("{n}%", { n: fixed(k.percent, 1) })}</td>
              <td><i className="point" style={{ background: TOLERANCE[k.class ?? "none"].colour }} />{t(TOLERANCE[k.class ?? "none"].label)}{k.score !== undefined && ` ${fixed(k.score, 2)}`}</td></tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("The scores run from 1 (very intolerant) to 5 (very tolerant). They describe a species in general. Soil, groundwater, age and health of these trees are not included, and an alder beside a pond may never lack water.")}</p>
        <p>{t("Most scores lie close together, so the line between low and medium matters a lot. Here it is {limits}, and {low}% of the trees fall below it. At {limit} it would be {percent}%, at {limit2} it would be {percent2}%.", { limits: stats.limits[0], low: Math.round(100 * classes.low / trees), limit: low_if_limit[0].limit, percent: Math.round(low_if_limit[0].percent), limit2: low_if_limit[1].limit, percent2: Math.round(low_if_limit[1].percent) })}</p>
        <p>{t("Medium does not mean safe. In Berlin's forests, 80% of the oaks had clearly damaged crowns in 2026. The <a>forest report</a> names moth caterpillars, drought, late frost and heat as possible causes. It did not look at this park.", { a: (text) => <a href={FOREST_REPORT} target="_blank" rel="noreferrer">{text}</a> })}</p>
        <p>{t("A rule of thumb for city trees allows at most 10% of one species, 20% of one genus and 30% of one family. Here the largest are {percent}%, {percent2}% and {percent3}%. The rule is not proven, and a historic woodland park need not follow it.", { percent: Math.round(largest.species.percent), percent2: Math.round(largest.genus.percent), percent3: Math.round(largest.family.percent) })}</p>
        <p>{t("Planting years come from the register, which does not say how they were found. It dates {before_1945} trees before 1945, but the <a>district says</a> only about 700 were left when replanting began in 1949. Some early years are therefore probably estimates.", { before_1945: number.format(stats.before_1945), a: (text) => <a href="https://www.berlin.de/ba-mitte/aktuelles/pressemitteilungen/2019/pressemitteilung.793720.php" target="_blank" rel="noreferrer">{text}</a> })}</p>
        <p>{t("The register is empty in parts of the park, so shares describe the registered trees only. {none} trees have no score, mostly hybrids such as plane trees.", { none: number.format(classes.none) })}</p>
        <p>{t("Scores: Niinemets and Valladares (2006), <a>as published by Tucker, Maguire and Tupinambá-Simões (2023)</a>, CC BY 4.0, grouped into three classes here. Trees: Geoportal Berlin, Baumbestand Berlin.", { a: (text) => <a href="https://doi.org/10.5281/zenodo.10218710" target="_blank" rel="noreferrer">{text}</a> })}</p>
      </details>
    </div>
  );
}

const total = (decade: Decade) => ORDER.reduce((sum, key) => sum + decade[key], 0);
const span = (decade: Decade, first: boolean) => first ? t("Before {year}", { year: decade.from + 10 }) : t("{from} to {to}", { from: decade.from, to: decade.from + 9 });

/** Trees by decade of planting. Point at, tap or tab to a bar to read it. */
function PlantingChart({ decades }: { decades: Decade[] }) {
  const [chosen, setChosen] = useState(() => decades.reduce((best, d, i) => total(d) > total(decades[best]) ? i : best, 0));
  const most = Math.max(...decades.map(total));
  const now = decades[chosen];
  return (
    <figure className="planting">
      <div className="columns">
        {decades.map((decade, i) => (
          <button key={decade.from} aria-pressed={i === chosen} onClick={() => setChosen(i)} onFocus={() => setChosen(i)} onPointerEnter={() => setChosen(i)}
            aria-label={t("{decade}: {decade2} trees", { decade: span(decade, i === 0), decade2: total(decade) })}>
            <span style={{ height: `${100 * total(decade) / most}%` }}>
              {[...ORDER].reverse().filter((key) => decade[key] > 0).map((key) => <b key={key} style={{ flexGrow: decade[key], background: TOLERANCE[key].colour }} />)}
            </span>
          </button>
        ))}
      </div>
      <div className="years" aria-hidden="true"><span>{t("before 1900")}</span><span>{t("1950s")}</span><span>{t("2020s")}</span></div>
      <figcaption aria-live="polite">
        <strong>{t("{now}: {now2} trees", { now: span(now, chosen === 0), now2: number.format(total(now)) })}</strong>
        <Key items={ORDER.map((key) => ({ ...TOLERANCE[key], value: number.format(now[key]) }))} />
      </figcaption>
    </figure>
  );
}

function Key({ items }: { items: { label: string; colour: string; value?: string }[] }) {
  return (
    <ul className="climate-key">
      {items.map((item) => <li key={item.label}><i className="area" style={{ background: item.colour }} />{t(item.label)}{item.value && <b>{item.value}</b>}</li>)}
    </ul>
  );
}

/** The key stays on the map while the panel is closed. */
export function ResilienceBar({ stats, view, onFindings, onClose }: { stats: ResilienceStats; view: "trees" | "areas"; onFindings: () => void; onClose: () => void }) {
  const findings = <button id="resilience-findings" className="link" onClick={onFindings}>{t("Read the findings")}</button>;
  return (
    <section className="climatebar float" aria-label={t("Drought tolerance")}>
      <header>
        <h2>{t("Drought tolerance")}</h2>
        <button id="close-resilience" className="iconic" aria-label={t("Close drought tolerance")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {view === "trees" ? (
        <>
          <Key items={ORDER.map((key) => ({ ...TOLERANCE[key], value: t("{n}%", { n: Math.round(100 * stats.classes[key] / stats.trees) }) }))} />
          <p className="note">{t("Estimated from the species of the registered trees. Tap a tree for its score. {findings}", { findings })}</p>
        </>
      ) : (
        <>
          <Key items={SHARES} />
          <p className="note">{t("Share of trees with a low tolerance, per hectare. Empty where fewer than {least_trees} registered trees have a score. {findings}", { least_trees: stats.least_trees, findings })}</p>
        </>
      )}
    </section>
  );
}

/** One more line in a tree's information panel. */
export function TreeRating({ rating }: { rating: Rating | undefined }) {
  return (
    <div><dt>{t("Drought tolerance of the species (estimate)")}</dt>
      <dd>{rating?.class ? `${t(TOLERANCE[rating.class].label)}, ${rating.score !== undefined ? t("{score} of 5", { score: fixed(rating.score, 2) }) : t("from its parent species")}` : <em>{t("No score")}</em>}</dd></div>
  );
}

export function AreaInfo({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const area = selection.properties;
  return (
    <InfoSheet>
      <header>
        <h2>{t("One hectare")}<span>{t("Trees and drought")}</span></h2>
        <button id="close-area" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <dl>
        <div><dt>{t("Low drought tolerance (estimate)")}</dt><dd>{t("{n}%", { n: area.low_percent })}</dd></div>
        <div><dt>{t("Most frequent species")}</dt><dd>{t("{kind}, {kind_percent}%", { kind: treeName(String(area.kind)), kind_percent: area.kind_percent })}</dd></div>
        <div><dt>{t("Registered trees")}</dt><dd>{area.trees}</dd></div>
        <div><dt>{t("Middle planting year")}</dt><dd>{area.planted_median ?? <em>{t("Not recorded")}</em>}</dd></div>
      </dl>
      <p className="note">{t("Judged by species only. Half of the trees were planted before the middle year, half after it. Cells at the park's edge are smaller than a hectare.")}</p>
    </InfoSheet>
  );
}
