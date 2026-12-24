import { useMemo, useState } from "react";
import { locale, t } from "../i18n/language.ts";
import { SEASONS, type Season, dateOfDay, dayOfYear } from "../live/seasons.ts";
import { type DayPart, berlinTime, dayParts, fromBerlin, sunPosition } from "../live/sun.ts";
import { Icon } from "./icons.tsx";

export const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const dayAndMonth = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), { day: "numeric", month: "long", timeZone: "UTC" });

export interface Props { time: Date; live: boolean; onTime: (time: Date | null) => void }

const PARTS: Record<DayPart, string> = { morning: "Morning", midday: "Midday", evening: "Evening", night: "Night" };

export function HourSlider({ time, live, onTime }: Props) {
  const { date, minutes } = berlinTime(time);
  const parts = useMemo(() => dayParts(date), [date]);
  const at = (m: number) => `${(100 * m) / 1435}%`;
  return (
    <>
      {/* The track is dark while the sun is down on this date */}
      <input type="range" id="time" className="track" aria-label={t("Time of day")} aria-valuetext={clock(minutes)} min={0} max={1435} step={5} value={minutes}
        style={{ background: `linear-gradient(90deg, #26324f ${at(parts.rise - 40)}, #e9bd62 ${at(parts.rise + 40)}, #f3dfa2 ${at(parts.midday)}, #e9bd62 ${at(parts.set - 40)}, #26324f ${at(parts.set + 40)})` }}
        onChange={(e) => onTime(fromBerlin(date, Number(e.target.value)))} />
      <div className="choices">
        {(Object.keys(PARTS) as DayPart[]).map((part) => (
          <button key={part} id={`time-${part}`} aria-pressed={!live && minutes === parts[part]} onClick={() => onTime(fromBerlin(date, parts[part]))}>{t(PARTS[part])}</button>
        ))}
      </div>
    </>
  );
}

/** `id` differs where two of them can be open at once. */
export function SeasonSlider({ time, live, onTime, id: name = "season" }: Props & { id?: string }) {
  const { date, minutes } = berlinTime(time);
  const year = Number(date.slice(0, 4));
  const last = dayOfYear(`${year}-12-31`);
  const day = dayOfYear(date);
  function go(next: number) {
    const to = dateOfDay(year, next);
    // In the dark no season shows, so someone who comes from a dark "now" gets midday
    const dark = live && sunPosition(time).elevation < 0;
    onTime(fromBerlin(to, dark ? dayParts(to).midday : minutes));
  }
  return (
    <>
      <input type="range" id={name} className="track" aria-label={t("Day of the year")} aria-valuetext={dayAndMonth(date)} min={1} max={last} step={1} value={day}
        style={{ background: "linear-gradient(90deg, #c3ced6 18%, #a9c25e 34%, #4f7d38 46%, #4f7d38 68%, #d08a34 80%, #a5703a 87%, #c3ced6 95%)" }}
        onChange={(e) => go(Number(e.target.value))} />
      <div className="choices">
        {(Object.entries(SEASONS) as [Season, (typeof SEASONS)[Season]][]).map(([id, season]) => (
          <button key={id} id={`${name}-${id}`} aria-pressed={!live && day === season.day} onClick={() => go(season.day)}>{t(season.label)}</button>
        ))}
      </div>
    </>
  );
}

/** One slider over the map, switched between the year and the day, so the park stays in view while it changes. */
export function TimeBar(props: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"season" | "hour">("season");
  const { date, minutes } = berlinTime(props.time);
  const label = `${dayAndMonth(date)}, ${clock(minutes)}`;
  if (!open) return <button id="open-timebar" className="timebar float" aria-label={t("Change season and time of day. Now shown: {label}", { label: t(label) })} onClick={() => setOpen(true)}><Icon name="light" /><span className="date">{dayAndMonth(date)}, </span>{clock(minutes)}</button>;
  return (
    <section className="timebar float open" aria-label={t("Season and time of day")}>
      <header>
        <output>{t(label)}</output>
        <button id="timebar-now" className="quiet" aria-pressed={props.live} onClick={() => props.onTime(null)}>{t("Now")}</button>
        <button id="close-timebar" className="iconic" aria-label={t("Close season and time of day")} onClick={() => setOpen(false)}><Icon name="close" /></button>
      </header>
      <fieldset className="switch">
        <legend>{t("Slider")}</legend>
        {([["season", "Season"], ["hour", "Time of day"]] as const).map(([id, text]) => (
          <label key={id}><input type="radio" id={`slide-${id}`} name="slide" checked={kind === id} onChange={() => setKind(id)} /><span>{t(text)}</span></label>
        ))}
      </fieldset>
      {kind === "season" ? <SeasonSlider {...props} /> : <HourSlider {...props} />}
    </section>
  );
}
