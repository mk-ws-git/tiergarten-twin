/** The parts of the interface that belong to trees at risk: the choice, the key on the map, what a tap tells. */
import { useMemo, useState } from "react";
import type { Selection } from "../data/data.ts";
import { useLoaded } from "../data/useLoaded.ts";
import { t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { BENCH, LOSES_SHADE, LOST, type RiskMode, type RiskStats, type RiskView, SIGNS, loadRisk } from "./risk.ts";

const MODES: Record<Exclude<RiskMode, "off">, string> = { areas: "By hectare", shade: "Lost shade" };
const whole = Math.round;
const hours = ([from, to]: [number, number]) => t("{from}:00 to {to}:00", { from, to });
/** "228 to 248", whichever way round they come. */
const between = (values: number[]) => t("{from} to {to}", { from: whole(Math.min(...values)), to: whole(Math.max(...values)) });

/** `flat` is false in 3D and on foot, where hectares and path colours have no place. */
export function useRisk(flat: boolean) {
  const [chosen, setChosen] = useState<RiskMode>("off");
  const { data: stats, failed } = useLoaded(loadRisk, chosen !== "off");

  const mode = flat ? chosen : "off";
  const view = useMemo<RiskView | null>(() => stats && mode !== "off" ? { stats, mode } : null, [stats, mode]);
  return { mode, stats, view, failed, choose: setChosen };
}
export type RiskTool = ReturnType<typeof useRisk>;
type Choose = (mode: RiskMode) => void;

function Modes({ name, mode, onChoose }: { name: string; mode: RiskMode; onChoose: Choose }) {
  return (
    <div className="switch" role="radiogroup" aria-label={t("Show trees at risk as")}>
      {(Object.entries(MODES) as [keyof typeof MODES, string][]).map(([key, label]) => (
        <label key={key}><input type="radio" id={`${name}-${key}`} name={name} checked={mode === key} onChange={() => onChoose(key)} /><span>{t(label)}</span></label>
      ))}
    </div>
  );
}

export function RiskChoice({ tool, onChoose }: { tool: RiskTool; onChoose: Choose }) {
  const { mode, stats, failed } = tool;
  const on = mode !== "off";
  return (
    <fieldset>
      <legend>{t("Trees at risk")}</legend>
      <label className="layer">
        <input type="checkbox" id="risk" checked={on} onChange={() => onChoose(on ? "off" : "areas")} />
        {t("Where losses would matter most")}
      </label>
      {on && failed && <p className="note" role="alert">{t("The analysis could not be loaded. Switch it off and on to try again.")}</p>}
      {on && stats && <><Modes name="risk-view" mode={mode} onChoose={onChoose} /><Findings stats={stats} /></>}
    </fieldset>
  );
}

function Findings({ stats: s }: { stats: RiskStats }) {
  return (
    <div className="resilience">
      <p className="note"><strong>{t("A guide for where to look first, not a forecast.")}</strong>{t(" Nobody examined the trees.")}</p>
      <h3>{t("If the sensitive trees were lost")}</h3>
      <p>{t("The species with a low drought tolerance, mostly beech, carry about {canopy_low_percent}% of the canopy. Without them, paths would be in shade {path_percent}% of the time instead of {path_percent2}%, from {hours} on a clear 21 June.", { canopy_low_percent: whole(s.canopy_low_percent), path_percent: whole(s.after.path_percent), path_percent2: whole(s.before.path_percent), hours: hours(s.hours) })}</p>
      <p>{t("The loss is uneven. {path_half_km} km of paths would lose at least half of their shade. Benches in shade at every full hour would fall from {benches} to {benches2} of {all_benches}.", { path_half_km: s.path_half_km, benches: s.before.benches, benches2: s.after.benches, all_benches: s.all_benches })}</p>
      <h3>{t("Three signs per hectare")}</h3>
      <table>
        <thead><tr><th>{t("Sign")}</th><th>{t("Hectares")}</th></tr></thead>
        <tbody>
          <tr><td>{t("At least {low}% of the trees are sensitive species", { low: s.from_percent.low })}</td><td>{s.with.low}</td></tr>
          <tr><td>{t("At least {age}% were planted within {age_span} years, so they grow old together", { age: s.from_percent.age, age_span: s.age_span })}</td><td>{s.with.age}</td></tr>
          <tr><td>{t("At least {dry}% stand on ground that is less green in dry summers", { dry: s.from_percent.dry })}</td><td>{s.with.dry}</td></tr>
        </tbody>
      </table>
      <p>{t("{most} of {hectares} hectares have two or more signs and would also lose shade on paths or benches. Look there first.", { most: s.most, hectares: s.hectares })}</p>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("We chose the limits of the signs. With slightly stricter or looser ones, {compare_most} hectares would stand out instead of {most}.", { compare_most: between(s.compare_most), most: s.most })}</p>
        <p>{t("The shade is a worst case: every tree of a sensitive species is gone at once, and nothing grows back. It uses the vegetation heights of August 2020 and the same model as \"Shade by the hour\".")}</p>
        <p>{t("Each piece of canopy is given to the nearest registered tree, measured in crown widths. Most crown widths are themselves estimated from the trunk. If crowns reach less far or further, paths would be in shade {compare_reach}% of the time. {canopy_unknown_percent}% of the canopy belongs to no registered tree and stays standing here, so the real loss could be larger.", { compare_reach: between(s.compare_reach.map((c) => c.path_percent)), canopy_unknown_percent: whole(s.canopy_unknown_percent) })}</p>
        <p>{t("The satellite adds little for the woods. Dense crowns look green even when trees suffer, so the third sign mostly marks trees on lawns. No sign does not mean healthy.")}</p>
        <p>{t("Some planting years are probably estimates. The drought scores describe a species in general, and the line between low and medium matters a lot. \"Trees and drought\" explains both.")}</p>
        <p>{t("Sources: Geoportal Berlin (Baumbestand Berlin, Vegetationshöhen 2020, LoD2), Niinemets and Valladares (2006), Copernicus Sentinel-2, OpenStreetMap contributors.")}</p>
      </details>
    </div>
  );
}

export function RiskBar({ view, onChoose, onFindings }: { view: RiskView; onChoose: Choose; onFindings: () => void }) {
  const { stats, mode } = view;
  const findings = <button id="risk-findings" className="link" onClick={onFindings}>{t("Read the findings")}</button>;
  return (
    <section className="climatebar float" aria-label={t("Trees at risk")}>
      <header>
        <h2>{t("Trees at risk")}</h2>
        <button id="close-risk" className="iconic" aria-label={t("Close trees at risk")} onClick={() => onChoose("off")}><Icon name="close" /></button>
      </header>
      <Modes name="risk-bar" mode={mode} onChoose={onChoose} />
      {mode === "areas" ? (
        <>
          <ul className="climate-key">
            {SIGNS.map((c) => <li key={c.label}><i className="area" style={{ background: c.colour }} />{t(c.label)}</li>)}
            <li><i className="area" style={{ background: "none", border: `3px solid ${LOSES_SHADE}` }} />{t("Paths or benches would lose shade")}</li>
          </ul>
          <p className="note">{t("Signs: sensitive species, trees of one age, dry ground. Tap a hectare. {findings}", { findings })}</p>
        </>
      ) : (
        <>
          <ul className="climate-key">
            {LOST.map((c) => <li key={c.label}><i className="area" style={{ background: c.colour }} />{t(c.label)}</li>)}
            <li><i className="point" style={{ background: BENCH }} />{t("Bench, {bench_from_hours} hours or more", { bench_from_hours: stats.bench_from_hours })}</li>
          </ul>
          <p className="note">{t("Shade lost from {hours} on 21 June if all trees with a low drought tolerance were gone. Modelled. {findings}", { hours: hours(stats.hours), findings })}</p>
        </>
      )}
    </section>
  );
}

export const isRisk = (selection: Selection | null) => selection !== null && selection.layer.startsWith("risk_");

export function RiskInfo({ selection, stats, onClose }: { selection: Selection; stats: RiskStats; onClose: () => void }) {
  const p = selection.properties as Record<string, number>;
  const count = stats.hours[1] - stats.hours[0] + 1;
  const title = { risk_areas: "One hectare", risk_paths: "Piece of path", risk_benches: "Bench" }[selection.layer as "risk_areas"];
  const sign = (name: "low" | "age" | "dry") => <dd>{t("{p}%{extra}", { p: p[`${name}_percent`], extra: p[`${name}_percent`] >= stats.from_percent[name] && <strong>{t(" · sign")}</strong> })}</dd>;
  return (
    <InfoSheet>
      <header>
        <h2>{t(title)}<span>{t("Trees at risk")}</span></h2>
        <button id="close-risk-info" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {selection.layer === "risk_areas" ? (
        <>
          <dl>
            <div><dt>{t("Low drought tolerance (estimate)")}</dt>{sign("low")}</div>
            <div><dt>{t("Planted within {age_span} years of each other", { age_span: stats.age_span })}</dt>{sign("age")}</div>
            <div><dt>{t("On ground less green in dry summers")}</dt>{sign("dry")}</div>
            <div><dt>{t("Paths that would lose shade (modelled)")}</dt><dd>{t("{n} m", { n: p.path_m })}</dd></div>
            <div><dt>{t("Benches that would lose shade (modelled)")}</dt><dd>{p.benches}</dd></div>
            <div><dt>{t("Registered trees")}</dt><dd>{p.trees}</dd></div>
          </dl>
          <p className="note">{t("Shares of the registered trees. Cells at the park's edge are smaller than a hectare.")}</p>
        </>
      ) : (
        <>
          <dl>
            <div><dt>{t("In shade now (modelled)")}</dt><dd>{selection.layer === "risk_paths" ? t("{n}%", { n: p.before }) : t("{before} of {count} hours", { before: p.before, count })}</dd></div>
            <div><dt>{t("Without the sensitive trees")}</dt><dd>{selection.layer === "risk_paths" ? t("{n}%", { n: p.after }) : t("{after} of {count} hours", { after: p.after, count })}</dd></div>
          </dl>
          <p className="note">{t("{which} from {hours} on a clear 21 June, with the trees of August 2020.", { which: selection.layer === "risk_paths" ? t("Average of the full hours") : t("Full hours"), hours: hours(stats.hours) })}</p>
        </>
      )}
    </InfoSheet>
  );
}
