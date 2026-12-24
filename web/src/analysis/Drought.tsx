/** The parts of the interface that belong to drought: the choice in the menu and the bar on the map. */
import { t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { type DroughtStats, type DroughtView, GREENNESS, lawnsIn, listed, rainRank } from "./drought.ts";
import "./drought.css";

export function DroughtChoice({ stats, view, failed, onView }: { stats: DroughtStats | null; view: DroughtView; failed: boolean; onView: (view: DroughtView) => void }) {
  const lawn = stats?.compared.lawn;
  const wood = stats?.compared.wood;
  return (
    <fieldset>
      <legend>{t("Drought")}</legend>
      <label className="layer">
        <input type="checkbox" id="drought" checked={view !== "off"} onChange={() => onView(view === "off" ? "compare" : "off")} />
        {t("Greenness in dry and wet summers")}
      </label>
      {view !== "off" && failed && <p className="note" role="alert">{t("The drought layer could not be loaded. Switch it off and on to try again.")}</p>}
      {view !== "off" && stats && lawn && wood && (
        <>
          <p className="note"><strong>{t("Lawns lose green in dry summers. The woods show no steady change.")}</strong>{t(" In {dry}, {less_percent}% of the lawn area was less green than in each of {wet}. In the woods it was {less_percent2}%.", { dry: listed(stats.dry), less_percent: Math.round(lawn.less_percent), wet: listed(stats.wet), less_percent2: Math.round(wood.less_percent) })}</p>
          <details>
            <summary>{t("How far to trust it")}</summary>
            <p>{t("Sentinel-2 measures light in 10 m cells, so this shows areas, not single trees. Greenness (NDVI) is calculated from red and near-infrared light. Each summer is the median of {n} to {n2} clear images from 15 July to 31 August.", { n: Math.min(...stats.summers.map((s) => s.images)), n2: Math.max(...stats.summers.map((s) => s.images)) })}</p>
            <p>{t("Could it be chance? If the nine summers are grouped in every possible way, only {as_large_percent}% of the groupings show a loss this large on the lawns. For the woods it is {as_large_percent2}%, so their {less_percent}% means little. A second index that reacts to water in leaves gives {moisture_less_percent}% for lawns and {moisture_less_percent2}% for woods.", { as_large_percent: Math.round(lawn.as_large_percent), as_large_percent2: Math.round(wood.as_large_percent), less_percent: Math.round(wood.less_percent), moisture_less_percent: Math.round(lawn.moisture_less_percent), moisture_less_percent2: Math.round(wood.moisture_less_percent) })}</p>
            <p>{t("It does not prove that the woods are healthy. The index hardly changes once leaves are dense, so trees can suffer unseen. Mowing, watering, events and building work also change lawns, and nine summers are few.")}</p>
            <p>{t("Figures use cells at least 10 m inside a mapped lawn ({area_ha} ha) or wood ({area_ha2} ha). Rain was measured at {rain_station}, 7 km away, so local showers can differ.", { area_ha: Math.round(lawn.area_ha), area_ha2: Math.round(wood.area_ha), rain_station: stats.rain_station })}</p>
            <p>{t("Sources: {attribution}. {rain_attribution}.", { attribution: stats.attribution, rain_attribution: t(stats.rain_attribution) })}</p>
          </details>
        </>
      )}
    </fieldset>
  );
}

export function DroughtBar({ stats, view, onView }: { stats: DroughtStats; view: "compare" | number; onView: (view: DroughtView) => void }) {
  const summer = stats.summers.find((s) => s.year === view);
  const most = Math.max(...stats.summers.map((s) => s.rain_mm));
  const items = summer
    ? [["Much less green", GREENNESS.strongLess], ["Less green", GREENNESS.less], ["About the same", GREENNESS.same], ["Greener", GREENNESS.more], ["Much greener", GREENNESS.strongMore]]
    : [["Much less green when dry", GREENNESS.strongLess], ["Less green when dry", GREENNESS.less], ["No steady change", GREENNESS.same], ["Greener when dry", GREENNESS.more]];
  return (
    <section className="climatebar droughtbar float" aria-label={t("Greenness in dry and wet summers")}>
      <header>
        <h2>{summer ? t("Late summer {year}", { year: summer.year }) : t("Dry against wet summers")}</h2>
        <button id="close-drought" className="iconic" aria-label={t("Close")} onClick={() => onView("off")}><Icon name="close" /></button>
      </header>
      <div className="summers" role="group" aria-label={t("Choose a summer. Bars show the rain from April to August")}>
        <button id="drought-compare" aria-pressed={!summer} onClick={() => onView("compare")}>{t("Dry / wet")}</button>
        {stats.summers.map((s) => (
          <button key={s.year} id={`drought-${s.year}`} aria-pressed={s.year === view} aria-label={t("{year}, {rain_mm} mm of rain", { year: s.year, rain_mm: s.rain_mm })}
            className={stats.dry.includes(s.year) ? "dry" : stats.wet.includes(s.year) ? "wet" : ""} onClick={() => onView(s.year)}>
            <span className="rain"><i style={{ height: `${(100 * s.rain_mm) / most}%` }} /></span>{`’${String(s.year).slice(2)}`}
          </button>
        ))}
      </div>
      <ul className="climate-key">
        {items.map(([label, colour]) => <li key={label}><i className="area" style={{ background: colour }} />{t(label)}</li>)}
      </ul>
      <p className="note">{summer
        ? <>{t("Compared with the average of all nine summers. {rain_mm}\u00a0mm of rain from April to August, {summers} of the nine. {summer}", { rain_mm: summer.rain_mm, summers: rainRank(stats.summers, summer.year), summer: lawnsIn(summer, stats.change_from) })}</>
        : <>{t("Driest: {dry}. Wettest: {wet}. Bars show rain from April to August. Tap a year to see it.", { dry: listed(stats.dry), wet: listed(stats.wet) })}</>}</p>
    </section>
  );
}
