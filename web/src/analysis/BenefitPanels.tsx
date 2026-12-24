/** The parts of the interface that belong to carbon and cooling: the choice, the bar on the map, the lines for one tree. */
import { number, t } from "../i18n/language.ts";
import { treeName } from "../i18n/names.ts";
import { Icon } from "../ui/icons.tsx";
import { type BenefitView, type Benefits, UNKNOWN, rounded, treeBenefit } from "./benefits.ts";

const VIEWS: Record<BenefitView, string> = { off: "Off", carbon: "Carbon in the trees", cooling: "Cooling by the crowns" };
const about = (value: number) => number.format(rounded(value));
const span = ([low, high]: [number, number]) => t("{from} to {to}", { from: about(low), to: about(high) });

export function BenefitsChoice({ view, onView, data, failed }: { view: BenefitView; onView: (view: BenefitView) => void; data: Benefits | null; failed: boolean }) {
  return (
    <fieldset>
      <legend>{t("Carbon and cooling of the trees")}</legend>
      {(Object.entries(VIEWS) as [BenefitView, string][]).filter(([key]) => key !== "off").map(([key, label]) => (
        <label key={key} className="layer">
          <input type="radio" id={`benefit-${key}`} name="benefit" checked={view === key} onChange={() => onView(key)} />
          {t(label)}
        </label>
      ))}
      {view !== "off" && failed && <p className="note" role="alert">{t("The estimates could not be loaded. Turn it off and choose it again to retry.")}</p>}
      {view === "carbon" && data && <CarbonNotes stats={data.stats.carbon} />}
      {view === "cooling" && data && <CoolingNotes stats={data.stats.cooling} />}
    </fieldset>
  );
}

function CarbonNotes({ stats: s }: { stats: Benefits["stats"]["carbon"] }) {
  return (
    <>
      <p className="note"><strong>{t("Estimated, not measured.")}</strong>{t(" The registered trees hold about {tonnes} t of carbon above ground, somewhere between {least_tonnes} and {most_tonnes} t. That equals about {tonnes2} t of CO₂, taken up over their whole lives, not each year. Trees that the register leaves out are not counted, so the park holds more.", { tonnes: about(s.tonnes), least_tonnes: about(s.least_tonnes), most_tonnes: about(s.most_tonnes), tonnes2: about(s.tonnes * s.co2_per_carbon) })}</p>
      <p className="note">{t("Old trees matter most. The tenth of the trees with the most carbon holds {thickest_tenth_percent}% of it. Trees planted since {since} are {trees_percent}% of the trees and hold {carbon_percent}%.", { thickest_tenth_percent: s.thickest_tenth_percent, since: s.young.since, trees_percent: s.young.trees_percent, carbon_percent: s.young.carbon_percent })}</p>
      <ul className="legend">
        {s.genera.map((g) => <li key={g.genus}>{t("{label}, {trees_percent}% of the trees", { label: treeName(g.genus), trees_percent: g.trees_percent })}<b>{t("{percent}% of the carbon", { percent: g.percent })}</b></li>)}
      </ul>
      <details>
        <summary>{t("How it is estimated")}</summary>
        <p>{t("Trunk and height from the tree register go into <a>formulas from felled and weighed German forest trees</a>. Beech, oak, maple, ash and pine have their own; other trees borrow one, scaled by the <a2>density of their wood</a2>. Half of the dry wood is carbon.", { a: (text) => <a href="https://doi.org/10.1007/s13595-018-0728-4" target="_blank" rel="noreferrer">{text}</a>, a2: (text) => <a href="https://www.ipcc-nggip.iges.or.jp/public/gpglulucf/gpglulucf_files/Chp3/Anx_3A_1_Data_Tables.pdf" target="_blank" rel="noreferrer">{text}</a> })}</p>
        <p>{t("The low end takes off {open_grown}%, because <a>trees in the open weigh less</a> than forest trees with the same trunk. The high end lets the formulas run on for {thick_trunks} trunks that are thicker than any tree they were made from. Some of those may be several stems added up. The map counts them as the thickest trunk the formula knows.", { open_grown: Math.round(100 * (1 - s.open_grown)), a: (text) => <a href="https://doi.org/10.2737/NRS-GTR-200-2023" target="_blank" rel="noreferrer">{text}</a>, thick_trunks: number.format(s.thick_trunks) })}</p>
        <p>{t("A different formula, used in <a>an earlier study of Berlin</a>, gives {second_tonnes} t. For a single tree, an error of a quarter or more is normal.", { a: (text) => <a href="https://doi.org/10.3390/rs61110636" target="_blank" rel="noreferrer">{text}</a>, second_tonnes: about(s.second_tonnes) })}</p>
        <p>{t("Not included: roots, soil, dead wood, shrubs, and how much carbon is added each year. {without} trees have no trunk or height in the register and get no value.", { without: s.without })}</p>
      </details>
    </>
  );
}

function CoolingNotes({ stats: s }: { stats: Benefits["stats"]["cooling"] }) {
  return (
    <>
      <p className="note"><strong>{t("Estimated, not measured.")}</strong>{t(" Leaves cool the air by evaporating water. On an average day from mid-May to October, all {canopy_ha} ha of tree canopy give off roughly {m3_day} m³ of water. That takes {mwh_day} MWh of heat out of the air and the crowns.", { canopy_ha: s.canopy_ha, m3_day: span(s.m3_day), mwh_day: span(s.mwh_day) })}</p>
      <p className="note">{t("This counts heat, not degrees. How much cooler it feels also depends on shade, wind and the streets around. \"Surface heat, measured\" under \"Shade and summer heat\" shows the temperature difference.")}</p>
      <details>
        <summary>{t("How it is estimated")}</summary>
        <p>{t("Studies found {litres_per_m2} to {litres_per_m22} litres a day per m² of crown: <a>lime trees on streets in Munich</a> at the low end, <a2>beech forests in Luxembourg and Germany</a2> above. No measurement from the Tiergarten itself was found. Evaporating one litre takes {kwh_per_litre} kWh.", { litres_per_m2: s.litres_per_m2[0], litres_per_m22: s.litres_per_m2[1], a: (text) => <a href="https://doi.org/10.1007/s11252-019-00853-x" target="_blank" rel="noreferrer">{text}</a>, a2: (text) => <a href="https://doi.org/10.5194/hess-20-2063-2016" target="_blank" rel="noreferrer">{text}</a>, kwh_per_litre: s.kwh_per_litre })}</p>
        <p>{t("The total uses the canopy seen from the air in August 2020, 5 m or taller, so it also includes trees that the register leaves out.")}</p>
        <p>{t("The circles use the crown width from the register, known for {trees} trees. For the others it is estimated from the trunk. Among trees where both are known, most crowns lie between {low_percent}% narrower and {high_percent}% wider than that estimate. All species count the same, because too few have been measured, so the colours show crown size.", { trees: number.format(s.crown_fit.trees), low_percent: -s.crown_fit.low_percent, high_percent: s.crown_fit.high_percent })}</p>
        <p>{t("For comparison, the city's water balance for 2022 lets {evaporates_mm_year} litres per m² evaporate in the park each year, from trees, lawns and soil together. In summer the air could take up at most {possible_mm_day} litres a day. The range used here stays below that.", { evaporates_mm_year: s.official.evaporates_mm_year, possible_mm_day: s.official.possible_mm_day })}</p>
        <p>{t("Dry summers lower the cooling when trees run short of water. That is not included.")}</p>
      </details>
    </>
  );
}

export function BenefitsBar({ data, view, onClose }: { data: Benefits; view: "carbon" | "cooling"; onClose: () => void }) {
  const { carbon, cooling } = data.stats;
  const classes = data.stats[view].classes;
  return (
    <section className="climatebar float" aria-label={t(VIEWS[view])}>
      <header>
        <h2>{t(VIEWS[view])}</h2>
        <button id="close-benefits" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <ul className="climate-key">
        {classes.map((c) => <li key={c.label}><i className="point" style={{ background: c.colour }} />{t(c.label)}</li>)}
        <li><i className="point" style={{ background: UNKNOWN }} />{t("No estimate")}</li>
      </ul>
      {view === "carbon"
        ? <p className="note">{t("Tonnes of carbon per tree, estimated. All registered trees: about {tonnes} t ({least_tonnes} to {most_tonnes} t). Tap a tree for its value.", { tonnes: about(carbon.tonnes), least_tonnes: about(carbon.least_tonnes), most_tonnes: about(carbon.most_tonnes) })}</p>
        : <p className="note">{t("Crown area per tree, partly estimated. All canopy, average summer day: {mwh_day} MWh of heat taken up. Tap a tree for its value.", { mwh_day: span(cooling.mwh_day) })}</p>}
    </section>
  );
}

/** The estimate for one tree, above the register's own facts, so that a phone shows it without scrolling. */
export function TreeBenefitLines({ data, view, index, crownRecorded }: { data: Benefits; view: "carbon" | "cooling"; index: number; crownRecorded: boolean }) {
  const tree = treeBenefit(data, index);
  if (view === "carbon") {
    return tree.carbonKg === null ? <p className="note">{t("No carbon estimate: the register has no trunk or height for this tree.")}</p> : (
      <>
        <dl>
          <div><dt>{t("Carbon above ground, estimated")}</dt><dd>{t("about {carbonKg} kg", { carbonKg: about(tree.carbonKg) })}</dd></div>
          <div><dt>{t("The same as CO₂")}</dt><dd>{t("about {co2Kg} kg", { co2Kg: about(tree.co2Kg!) })}</dd></div>
        </dl>
        <p className="note">{tree.thicker ? t("This trunk is thicker than any tree behind the formula, so it counts as the thickest of those. The real value may be higher.") : t("The real value can easily be a quarter higher or lower.")}</p>
      </>
    );
  }
  return tree.crownM === null ? <p className="note">{t("No cooling estimate: the register has no crown or trunk for this tree.")}</p> : (
    <>
      <dl>
        {!crownRecorded && <div><dt>{t("Crown width, estimated from the trunk")}</dt><dd>{t("about {crownM} m", { crownM: Math.round(tree.crownM) })}</dd></div>}
        <div><dt>{t("Water given off, average summer day, estimated")}</dt><dd>{t("{litres} litres", { litres: span(tree.litres!) })}</dd></div>
        <div><dt>{t("Heat this takes up")}</dt><dd>{t("{n} kWh", { n: span(tree.kwh!) })}</dd></div>
      </dl>
    </>
  );
}
