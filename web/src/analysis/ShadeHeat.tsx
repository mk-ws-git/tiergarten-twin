/** The parts of the interface that belong to shade and summer heat: the choice, the bar on the map, the spot panel. */
import { useEffect, useState } from "react";
import { fixed, locale, t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { type ClimateStats, type ClimateView, SHADE_COLOURS, type Spot, signed } from "./climate.ts";

const VIEWS: Record<ClimateView, string> = {
  off: "Off",
  shade: "Shade by the hour",
  sun: "Hours of direct sun",
  model: "Surface heat, modelled",
  measured: "Surface heat, measured",
};

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" });

export function ClimateChoice({ stats, view, onView }: { stats: ClimateStats; view: ClimateView; onView: (view: ClimateView) => void }) {
  const { shade, heat } = stats;
  return (
    <fieldset>
      <legend>{t("Shade and summer heat")}</legend>
      {(Object.entries(VIEWS) as [ClimateView, string][]).filter(([key]) => key !== "off").map(([key, label]) => (
        <label key={key} className="layer">
          <input type="radio" id={`climate-${key}`} name="climate" checked={view === key} onChange={() => onView(key)} />
          {t(label)}
        </label>
      ))}
      {(view === "shade" || view === "sun") && (
        <p className="note">{t("Modelled for {day} without clouds, from the 2020 vegetation heights and the city's 3D buildings. Crowns are treated as solid and the ground as flat, so real shade is lighter and less sharp. Trees planted or lost since 2020 are not included.", { day: day(shade.day) })}</p>
      )}
      {view === "model" && (
        <p className="note">{t("The city's climate model for 14:00 on a typical hot, cloudless 21 June, in 10 m cells. It is a simulation: tree cover is one of its inputs, so it can't prove how much trees cool.")}</p>
      )}
      {view !== "off" && <p className="note">{t("Tree dots and vegetation areas are hidden meanwhile. Tap the map for the values of a spot.")}</p>}
      {view === "measured" && (
        <p className="note">{t("Landsat 8, around noon on {length} clear summer days from 2018 to 2021. The sensor sees about 100 m, so single paths and small lawns don't show. Over woodland it sees the treetops, not the ground.", { length: heat.measured.days.length })}</p>
      )}
    </fieldset>
  );
}

export function ClimateBar({ stats, view, hour, onHour, onClose, on3d }: {
  stats: ClimateStats; view: ClimateView; hour: number; onHour: (hour: number) => void; onClose: () => void; on3d: () => void;
}) {
  const { shade, heat } = stats;
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || view !== "shade") return;
    const timer = setTimeout(() => onHour(hour >= shade.to_hour ? shade.from_hour : hour + 1), 900);
    return () => clearTimeout(timer);
  }, [playing, view, hour, shade, onHour]);

  const now = shade.hours.find((h) => h.hour === hour)!;
  return (
    <section className="climatebar float" aria-label={t(VIEWS[view])}>
      <header>
        <h2>{t(VIEWS[view])}</h2>
        <button id="close-climate" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {view === "shade" && (
        <>
          <div className="row">
            <button id="play-day" className="quiet" onClick={() => setPlaying(!playing)}>{playing ? t("Pause") : t("Play")}</button>
            <input type="range" id="shade-hour" aria-label={t("Hour of the day")} aria-valuetext={clock(hour)} min={shade.from_hour} max={shade.to_hour} step={1}
              value={hour} onChange={(e) => { setPlaying(false); onHour(Number(e.target.value)); }} />
            <output htmlFor="shade-hour">{clock(hour)}</output>
          </div>
          <Key items={[{ label: "Tree shade", colour: SHADE_COLOURS.tree }, { label: "Building shade", colour: SHADE_COLOURS.building }]} />
          <p className="note">{t("{day}, modelled. In shade: {path_percent}% of the paths, {bench_percent}% of the mapped benches. <button>See this hour in 3D</button>", { day: day(shade.day), path_percent: Math.round(now.path_percent), bench_percent: Math.round(now.bench_percent), button: (text) => <button id="shade-3d" className="link" onClick={on3d}>{text}</button> })}</p>
        </>
      )}
      {view === "sun" && (
        <>
          <Key items={shade.sun_classes} />
          <p className="note">{t("{day}, {from_hour} to {to_hour}, modelled. Shares are of the park's land.", { day: day(shade.day), from_hour: clock(shade.from_hour), to_hour: clock(shade.to_hour) })}</p>
        </>
      )}
      {view === "model" && (
        <>
          <Key items={heat.model.classes} />
          <p className="note">{t("City climate model, 14:00. Shaded ground {shady_c} °C, sunny ground {sunny_c} °C, streets and blocks around the park {around_c} °C.", { shady_c: Math.round(heat.model.shady_c), sunny_c: Math.round(heat.model.sunny_c), around_c: Math.round(heat.model.around_c) })}</p>
        </>
      )}
      {view === "measured" && (
        <>
          <Key items={heat.measured.classes} />
          <p className="note">{t("Warmer or cooler than the park's average, by satellite, in {cell_m} m cells. Streets and blocks around the park: {around_c} °C.", { cell_m: heat.measured.cell_m, around_c: signed(heat.measured.around_c) })}</p>
        </>
      )}
    </section>
  );
}

function Key({ items }: { items: { label: string; colour: string; percent?: number }[] }) {
  return (
    <ul className="climate-key">
      {items.map((item) => (
        <li key={item.label}><i className="area" style={{ background: item.colour }} />{t(item.label)}{item.percent !== undefined && <b>{t("{n}%", { n: Math.round(item.percent) })}</b>}</li>
      ))}
    </ul>
  );
}

const Missing = () => <em>{t("No value here")}</em>;

export function ClimateSpot({ spot, onClose }: { spot: Spot; onClose: () => void }) {
  return (
    <InfoSheet>
      <header>
        <h2>{t("This spot")}<span>{t("Shade and summer heat")}</span></h2>
        <button id="close-spot" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <dl>
        <div><dt>{t("Direct sun on 21 June, 06:00 to 20:00 (modelled)")}</dt><dd>{spot.sunHours === null ? <Missing /> : `${fixed(spot.sunHours, 1)} h`}</dd></div>
        <div><dt>{t("Surface at 14:00 on a hot day (modelled)")}</dt><dd>{spot.modelled === null ? <Missing /> : t("{n} °C", { n: Math.round(spot.modelled) })}</dd></div>
        <div><dt>{t("Against the park's average (measured, about 100 m around)")}</dt><dd>{spot.measured === null ? <Missing /> : t("{n} °C", { n: signed(spot.measured) })}</dd></div>
      </dl>
      <p className="note">{t("Sun hours are the average of a 10 m cell. The two heat values come from different methods and can disagree.")}</p>
    </InfoSheet>
  );
}
