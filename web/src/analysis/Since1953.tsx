/** The parts of the interface that belong to today's trees and the 1953 photo. */
import { useMemo, useState } from "react";
import { useLoaded } from "../data/useLoaded.ts";
import { number, t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { GROUND, type Ground, type SinceMode, type SinceStats, type SinceView, loadSince } from "./since1953.ts";

const MODES: Record<Exclude<SinceMode, "off">, string> = { photo: "On the 1953 photo", map: "On today's map" };
const whole = Math.round;

/** `flat` is false in 3D and on foot, where the photo has no place. */
export function useSince(flat: boolean) {
  const [chosen, setChosen] = useState<SinceMode>("off");
  const { data: stats, failed } = useLoaded(loadSince, chosen !== "off");

  const mode = flat ? chosen : "off";
  const view = useMemo<SinceView | null>(() => stats && mode !== "off" ? { stats, mode } : null, [stats, mode]);
  return { mode, stats, view, failed, choose: setChosen };
}
export type SinceTool = ReturnType<typeof useSince>;
type Choose = (mode: SinceMode) => void;

function Modes({ name, mode, onChoose }: { name: string; mode: SinceMode; onChoose: Choose }) {
  return (
    <div className="switch" role="radiogroup" aria-label={t("Show the trees")}>
      {(Object.entries(MODES) as [keyof typeof MODES, string][]).map(([key, label]) => (
        <label key={key}><input type="radio" id={`${name}-${key}`} name={name} checked={mode === key} onChange={() => onChoose(key)} /><span>{t(label)}</span></label>
      ))}
    </div>
  );
}

export function SinceChoice({ tool, onChoose }: { tool: SinceTool; onChoose: Choose }) {
  const { mode, stats, failed } = tool;
  const on = mode !== "off";
  return (
    <fieldset>
      <legend>{t("Then and now")}</legend>
      <label className="layer">
        <input type="checkbox" id="since" checked={on} onChange={() => onChoose(on ? "off" : "photo")} />
        {t("Today's trees on open ground of 1953")}
      </label>
      {on && failed && <p className="note" role="alert">{t("The comparison could not be loaded. Switch it off and on to try again.")}</p>}
      {on && stats && <><Modes name="since-view" mode={mode} onChoose={onChoose} /><Findings stats={stats} /></>}
    </fieldset>
  );
}

function Findings({ stats: s }: { stats: SinceStats }) {
  const range = s.compare.map((c) => whole(c.open_percent)).sort((a, b) => a - b);
  return (
    <div className="resilience">
      <p><strong>{t("About {open_percent}% of today's registered trees stand where the photo of June 1953 shows open ground.", { open_percent: whole(s.open_percent) })}</strong>{t(" That is {o} trees. The real share is probably higher, because dark places are left undecided.", { o: number.format(s.counts.o) })}</p>
      <p>{t("For {u} trees the photo can't tell. Something dark lies within {clear_m} m: a crown, shrubs, a shadow or just dark ground. {w} more stand by water, which is dark too.", { u: number.format(s.counts.u), clear_m: s.clear_m, w: number.format(s.counts.w) })}</p>
      <h3>{t("Planting years that don't fit")}</h3>
      <p>{t("The register says {trees} of the trees we could compare were planted before {before}. They would have been large enough to see in 1953. Yet {open} of them ({open_percent}%) stand on open ground in the photo, not much less than for trees planted after 1953 ({open_percent2}%). Many of these early years are probably wrong.", { trees: number.format(s.early.trees), before: s.early.before, open: number.format(s.early.open), open_percent: whole(s.early.open_percent), open_percent2: whole(s.later.open_percent) })}</p>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("The computer looks for places at least 15 m² large that are darker than the ground around them. A tree counts as standing on open ground only if there is none within {clear_m} m, because the photo lies up to 10 m off.", { clear_m: s.clear_m })}</p>
        <p>{t("With a stricter or looser idea of \"dark\", the share would be {range}% or {n}%. In a random sample of 60 trees marked as open ground, checked by eye, 58 looked open. The other two lay on or beside a dark patch.", { range: range[0], n: range.at(-1) })}</p>
        <p>{t("Young trees and thin crowns don't show in the photo. Open ground may already have been planted, since replanting began in 1949.")}</p>
        <p>{t("Photo: Geoportal Berlin, Luftbilder 1953. Trees: Geoportal Berlin, Baumbestand Berlin. Both Datenlizenz Deutschland Zero 2.0.")}</p>
      </details>
    </div>
  );
}

export function SinceBar({ view, onChoose, onFindings }: { view: SinceView; onChoose: Choose; onFindings: () => void }) {
  const { stats, mode } = view;
  return (
    <section className="climatebar float" aria-label={t("Today's trees and 1953")}>
      <header>
        <h2>{t("Today's trees, 1953 ground")}</h2>
        <button id="close-since" className="iconic" aria-label={t("Close today's trees and 1953")} onClick={() => onChoose("off")}><Icon name="close" /></button>
      </header>
      <Modes name="since-bar" mode={mode} onChoose={onChoose} />
      <ul className="climate-key">
        {(Object.keys(GROUND) as Ground[]).map((key) => (
          <li key={key}><i className="point" style={{ background: GROUND[key].colour }} />{t(GROUND[key].label)}<b>{t("{n}%", { n: whole((100 * stats.counts[key]) / stats.trees) })}</b></li>
        ))}
      </ul>
      <p className="note">{t("Dots are today's registered trees. The photo is up to 10 m off. <button>Read the findings</button>", { button: (text) => <button id="since-findings" className="link" onClick={onFindings}>{text}</button> })}</p>
    </section>
  );
}

/** Above the register's own facts, so that a phone shows it without scrolling. */
export function TreeSince({ stats, index }: { stats: SinceStats; index: number }) {
  return <dl><div><dt>{t("Here in the photo of June 1953 (estimate)")}</dt><dd>{t(GROUND[stats.found[index] as Ground]?.long ?? "Not compared")}</dd></div></dl>;
}
