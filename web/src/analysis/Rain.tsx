import { t } from "../i18n/language.ts";
import type { Field } from "../map/layers.ts";
import { RAIN, type RainStats } from "./rain.ts";

export function RainChoice({ stats, on, failed, onToggle }: { stats: RainStats | null; on: boolean; failed: boolean; onToggle: () => void }) {
  return (
    <fieldset>
      <legend>{t("Rain")}</legend>
      <label className="layer">
        <input type="checkbox" id="rain" checked={on} onChange={onToggle} />
        {t("Where rain would collect")}
      </label>
      {on && stats && <RainNotes stats={stats} />}
      {on && failed && <p className="note" role="alert">{t("The rain layer could not be loaded. Switch it off and on to try again.")}</p>}
    </fieldset>
  );
}

/** The key and the plain reading of the rain layer, shown below its switch. */
export function RainNotes({ stats }: { stats: RainStats }) {
  const { ends_percent: ends, model, official, ground } = stats;
  return (
    <>
      <ul className="legend">
        <li><i className="area" style={{ background: RAIN.steady.colour }} />{t(RAIN.steady.label)}<b>{stats.hollows_sure}</b></li>
        <li><i className="area" style={{ background: RAIN.unsure.colour }} />{t(RAIN.unsure.label)}<b>{stats.hollows - stats.hollows_sure}</b></li>
        <li><i className="line" style={{ background: RAIN.path.colour }} />{t(RAIN.path.label)}<b>{t("{n} km", { n: stats.path_km })}</b></li>
      </ul>
      <p className="note"><strong>{t("Modelled from the shape of the ground, not a flood forecast.")}</strong>{t(" If rain did not soak in, {hollow}% of the park's land would drain into a hollow and {water}% into a pond or canal. Tap a hollow for its size. The flat map with the trees hidden shows it best.", { hollow: ends.hollow, water: ends.water })}</p>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("The park is almost flat, and the terrain heights can be {height_error_cm} cm off. So the model ran {runs} more times with random height errors. A steady hollow came back in at least {sure_percent}% of the runs. Flow paths came back in only {path_agree_percent}% on average: read them as a direction, not as a line on the ground.", { height_error_cm: model.height_error_cm, runs: model.runs, sure_percent: model.sure_percent, path_agree_percent: stats.path_agree_percent })}</p>
        <p>{t("The official simulation of 100 mm of rain in one hour puts water at least {from_cm} cm deep on {hollows_percent}% of the hollow area, against {park_percent}% of the whole park. It also starts from the city's terrain and also ignores soil and drains, so this checks the method, not the real park.", { from_cm: official.from_cm, hollows_percent: official.hollows_percent, park_percent: official.park_percent })}</p>
        <p>{t("In the soil map, the whole park is one kind of sand that takes in about {soaks_mm_h} mm an hour when wet, and only {sealed_percent}% of the land is sealed. Most rain should therefore soak in where it falls. The paths and hollows matter when the ground is trodden hard, frozen or already full. The soil map has one value per city block and cannot show such places.", { soaks_mm_h: ground.soaks_mm_h[0], sealed_percent: ground.sealed_percent })}</p>
        <p>{t("Not included: street drains, pipes under paths, pumps, tree roots, evaporation and the amount of rain.")}</p>
        <p>{t("Sources: Geoportal Berlin, ATKIS DGM, revised {terrain_revised}; soil permeability 2020 and sealing 2021 (Umweltatlas). Comparison: <a>Starkregenhinweiskarte</a>, water depth © BKG (2025), dl-de/by-2-0.", { terrain_revised: stats.terrain_revised, a: (text) => <a href="https://www.berlin.de/umweltatlas/wasser/starkregen/fortlaufend-aktualisiert/methode/" target="_blank" rel="noreferrer">{text}</a> })}</p>
      </details>
    </>
  );
}

export const HOLLOW: { singular: string; fields: Field[] } = {
  singular: "Hollow",
  fields: [
    { key: "depth_cm", label: "Deepest point", unit: "cm" },
    { key: "area_m2", label: "Area when full", unit: "m²" },
    { key: "volume_m3", label: "Holds up to", unit: "m³" },
    { key: "drains_m2", label: "Land draining into it", unit: "m²" },
    { key: "fill_mm", label: "Rain to fill it, if none soaked in", unit: "mm" },
    { key: "agree_percent", label: "Found again with height errors", unit: "% of runs" },
  ],
};

export const HollowNote = () => <>{t("Calculated from Berlin's 1 m terrain model. No water was measured here.")}</>;
