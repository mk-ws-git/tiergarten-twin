import { useEffect, useState } from "react";
import { type Selection, dataUrl, osmLink } from "../data/data.ts";
import { language, locale, t } from "../i18n/language.ts";
import { dateOfDay } from "../live/seasons.ts";
import { type FlowerFile, type Planting, inFlower, planted } from "../scene/flowers.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";

let file: Promise<FlowerFile> | undefined;
/** The map has loaded this file already, so the browser takes it from its cache. */
const loadFlowers = () => file ??= fetch(dataUrl("flower_beds.json")).then((response) => {
  if (!response.ok) throw new Error(`flower_beds.json: HTTP ${response.status}`);
  return response.json();
}).catch((problem) => { file = undefined; throw problem; });

const month = (day: number) => new Date(`${dateOfDay(2026, Math.min(365, day))}T12:00:00Z`).toLocaleDateString(locale(), { month: "short", timeZone: "UTC" });

/** What grows in the bed someone tapped, what flowers on the chosen day, and how we know. */
export function BedInfo({ selection, day, onClose, onGarden }: { selection: Selection; day: number; onClose: () => void; onGarden?: () => void }) {
  const [flowers, setFlowers] = useState<FlowerFile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { loadFlowers().then(setFlowers, () => setFailed(true)); }, []);
  const { garden, bed, name, basis, reference, area_m2 } = selection.properties;
  const about = flowers?.gardens[garden];
  const plantings = about?.beds[Number(bed)] ?? [];
  const open = flowers ? inFlower(flowers, String(garden), Number(bed), day) : [];
  const line = (p: Planting) => {
    const plant = flowers!.plants[p.plant];
    const [first, last] = plant.bloom;
    const months = [...new Set([month(first), month(last - 1)])].join(t(" to "));
    return (
      <li key={p.plant}>
        <i className="point" style={{ background: first > 365 ? plant.leaf : plant.flowers[0] }} />
        <span>{t(plant.name)}<small><em>{plant.botanical}</em>{first <= 365 && t(", flowers {months}", { months })}{!planted(p, day) && t(", not planted at this date")}</small></span>
      </li>
    );
  };
  const documented = plantings.filter((p) => p.source);
  const chosen = plantings.filter((p) => !p.source);
  const sources = [...new Set(documented.map((p) => p.source!))].map((key) => flowers!.sources[key]);
  return (
    <InfoSheet>
      <header>
        <h2>{t(String(name))}<span>{basis === "Places of sightings" ? t("Bush") : t("Plant bed, {area_m2} m²", { area_m2 })}</span></h2>
        <button id="close-info" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {onGarden && <p><button id="bed-garden" className="link" onClick={onGarden}>{t("Everything about this garden")}</button></p>}
      {failed && <p className="note">{t("The plant list could not be loaded. Close this and tap again to retry.")}</p>}
      {about && (
        <div className="bed">
          <p>{open.length ? <>{t("In flower at this date: {open}.", { open: open.map((p) => t(flowers!.plants[p.plant].name)).join(", ") })}</> : t("Nothing is in flower here at this date.")}</p>
          {documented.length > 0 && <><h3>{t("Documented for this garden")}</h3><ul>{documented.map(line)}</ul></>}
          {chosen.length > 0 && <><h3>{t("Illustrative, no record found")}</h3><ul>{chosen.map(line)}</ul></>}
          <p className="note">{t(about.note)}</p>
          <p className="note">{t("Flowering times are typical for each plant, not observed here. The spot of every single plant is illustrative.")}</p>
          <p className="note">{t("Outline: {which}.{extra}", { which: basis === "OpenStreetMap" ? <a href={osmLink(String(reference))} target="_blank" rel="noreferrer">{t("OpenStreetMap record")}</a>
            : basis === "Places of sightings" ? <a href={`https://www.gbif.org/occurrence/${reference}`} target="_blank" rel="noreferrer">{t("sighting on GBIF")}</a> : language() === "de" ? t(String(basis)) : String(basis).toLowerCase().replace("berlin", "Berlin"), extra: sources.length > 0 && <>{t(" Plants: {sources}.", { sources: sources.map((s, i) => <span key={s.name}>{i > 0 && "; "}{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name}</span>) })}</> })}</p>
        </div>
      )}
    </InfoSheet>
  );
}
