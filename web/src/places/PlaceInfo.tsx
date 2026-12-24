/** The panel for a pond or garden, any spot or a drawn area: its sightings, trees, history, sun, heat and rain side by side. */
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { signed } from "../analysis/climate.ts";
import { genusColour } from "../analysis/kinds.ts";
import { dataUrl } from "../data/data.ts";
import { type PastView, pastViews } from "../history/pastViews.ts";
import { type OldPhoto, loadPhotos, photosNear } from "../history/photos.ts";
import { fixed, language, number, t } from "../i18n/language.ts";
import { treeName } from "../i18n/names.ts";
import { ALL_TIME, GROUPS, GROUP_IDS, type GroupId, type SightingsFile, loadSightings } from "../sightings/sightings.ts";
import { countKinds, tally } from "../sightings/speciesHistory.ts";
import { HitLine, HitList, seenLine } from "../ui/Hits.tsx";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { Switch } from "../ui/panels.tsx";
import { RADII, type Radius, type Rain, loadHollows, rainIn, spread } from "./area.ts";
import { FINE_ENOUGH_M2, type PlaceFacts, type PlacesFile, sightingsNear } from "./placeFacts.ts";
import "./placeInfo.css";

const area = (m2: number) => (m2 >= 10000 ? `${fixed(m2 / 10000, 1)} ha` : `${number.format(Math.round(m2 / 10) * 10)} m²`);

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

type Part = "sightings" | "trees" | "history" | "sun" | "heat" | "rain";
const KINDS = { pond: "Water", garden: "Garden", spot: "", area: "Drawn on the map" };
/** From here on, a hollow came back in enough runs of the rain model (sure_percent in its statistics). */
const STEADY = 80;

interface Props {
  place: PlaceFacts;
  file: PlacesFile;
  onClose: () => void;
  /** The page of a group or a kind, for the whole park. */
  onSpecies: (sightings: SightingsFile, group: GroupId, kind: number | null) => void;
  onSightings: () => void;
  onTrees: () => void;
  /** Opens the comparison of old maps at this place. */
  onPast: (year: number) => void;
  /** Opens an old photo taken on the ground here. */
  onPhoto: (id: string) => void;
  onSun: () => void;
  onHeat: () => void;
  onRain: () => void;
  /** The way here from a station or stop. */
  onWalk: () => void;
  /** Only used for a spot: how far around it to count. */
  onRadius: (radius: Radius) => void;
}

export function PlaceInfo({ place, file, onClose, onSpecies, onSightings, onTrees, onPast, onPhoto, onSun, onHeat, onRain, onWalk, onRadius }: Props) {
  const [part, setPart] = useState<Part>("sightings");
  const [picked, setPicked] = useState(0);   // on a phone, choosing a part slides the panel up
  const [all, setAll] = useState<SightingsFile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (all || failed) return;
    loadSightings().then(setAll, (problem) => { console.error(problem); setFailed(true); });
  }, [all, failed]);
  const near = useMemo(() => all && sightingsNear(all, place), [all, place]);
  const groups = useMemo(() => near && tally(near, ALL_TIME).groups, [near]);
  const [rain, setRain] = useState<Rain | null | "failed">(null);
  useEffect(() => {
    let wanted = true;
    setRain(null);
    loadHollows().then((hollows) => { if (wanted) setRain(rainIn(hollows, spread(place.zone))); },
      (problem) => { console.error(problem); if (wanted) setRain("failed"); });
    return () => { wanted = false; };
  }, [place]);
  const around = place.kind === "pond" || place.kind === "garden" ? t("up to {n} m from the edge", { n: file.around_m }) : place.radius ? t("up to {n} m from the spot", { n: place.radius }) : t("inside your area");
  const seen = groups?.reduce((sum, group) => sum + group.sightings, 0);
  const { trees, heat, history } = place;

  const tiles: Record<Part, [figure: string, about: string]> = {
    sightings: [seen === undefined ? (failed ? "–" : "…") : number.format(seen), t(seen === 1 ? "sighting" : "sightings")],
    trees: [number.format(trees.count), t(trees.gap_percent >= 10 ? "registered trees, with gaps" : trees.count === 1 ? "registered tree" : "registered trees")],
    history: history.seen.length ? [String(history.seen[0][0]), t("oldest of {n} pictures", { n: history.seen.length })] : ["1765", t("to 2025, from above")],
    sun: heat.sun_hours === null ? ["–", t("no value for sun")] : [`${fixed(heat.sun_hours, 1)} h`, t(place.kind === "pond" ? "sun on its banks, 21 June" : "direct sun on 21 June")],
    heat: heat.measured === null ? ["–", t("no summer heat value")]
      : [`${signed(heat.measured)} °C`, t("vs the park in summer")],
    rain: rain === null ? ["…", t("lies in a hollow")] : rain === "failed" ? ["–", t("rain not loaded")] : [share(rain.percent), t("lies in a hollow")],
  };

  return (
    <InfoSheet className="place" raised={picked}>
      <header>
        <h2>{t(place.name)}<span>{[place.ground ? capital(t(place.ground)) : t(KINDS[place.kind]), area(place.area_m2)].filter(Boolean).join(", ")}{language() === "en" && place.name_de !== place.name && `, ${place.name_de}`}</span></h2>
        <button id="close-place" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {place.radius && <Switch className="reach" legend={t("Metres around the spot")} name="reach" value={String(place.radius)} onChange={(next) => onRadius(Number(next) as Radius)} options={Object.fromEntries(RADII.map((r) => [r, `${r} m`]))} />}
      <div className="place-tiles" role="tablist" aria-label={t("About {name}", { name: t(place.name) })}>
        {(Object.entries(tiles) as [Part, [string, string]][]).map(([id, [figure, about]]) => (
          <button key={id} id={`place-tab-${id}`} role="tab" aria-selected={part === id} aria-controls="place-part" onClick={() => { setPart(id); setPicked(picked + 1); }}>
            <b>{figure}</b><span>{t(about)}</span>
          </button>
        ))}
      </div>
      {place.beyond_park && <p className="note">{t("Part of this lies outside the park, where the trees and hollows are not in the data.")}</p>}
      <p><button id="place-walk" className="link" onClick={onWalk}>{t("Walk here from a station or bus stop")}</button></p>
      <div id="place-part" role="tabpanel" aria-labelledby={`place-tab-${part}`}>
        {part === "sightings" && (failed ? <p className="note" role="alert">{t("The sightings could not be loaded. <button>Try again</button>", { button: (text) => <button className="link" onClick={() => setFailed(false)}>{text}</button> })}</p>
          : near && groups ? <Seen near={near} groups={groups} around={around} onSpecies={(group, kind) => onSpecies(all!, group, kind)} onMap={onSightings} />
          : <p className="note" role="status">{t("Loading the sightings…")}</p>)}
        {part === "trees" && <Trees trees={trees} around={around} onMap={onTrees} />}
        {part === "history" && (history.seen.length ? <Past place={place} file={file} onPast={onPast} /> : <PastOfSpot place={place} onPast={onPast} />)}
        {part === "history" && <FromTheGround place={place} onPhoto={onPhoto} />}
        {part === "sun" && <Sun hours={heat.sun_hours} pond={place.kind === "pond"} onMap={onSun} />}
        {part === "heat" && <Heat place={place} onMap={onHeat} />}
        {part === "rain" && <InRain rain={rain} onMap={onRain} />}
      </div>
      {!place.named && <p className="note">{t("The map data has no name for this water, so this name only describes where it lies.")}</p>}
    </InfoSheet>
  );
}

const MOST = 5;

function Seen({ near, groups, around, onSpecies, onMap }: {
  near: SightingsFile; groups: { sightings: number; species: number }[]; around: string;
  onSpecies: (group: GroupId, kind: number | null) => void; onMap: () => void;
}) {
  const most = useMemo(() => countKinds(near, ALL_TIME, false).slice(0, MOST), [near]);
  if (!most.length) return <p>{t("Nobody has reported a confirmed sighting here yet. That says little about what lives here.")}</p>;
  return (
    <>
      <ul className="legend">
        {GROUP_IDS.map((id, n) => groups[n].sightings > 0 && (
          <li key={id}><i className="point" style={{ background: GROUPS[id].colour }} />{t("{label}, {species} species", { label: t(GROUPS[id].label), species: groups[n].species })}<b>{number.format(groups[n].sightings)}</b></li>
        ))}
      </ul>
      <h3>{t("Most often reported here")}</h3>
      <HitList>
        {most.map(({ index, sightings }) => (
          <HitLine key={index} id={`place-kind-${index}`} {...seenLine(near, index)} count={sightings} go={() => onSpecies(GROUP_IDS[near.species[index][3]], index)} />
        ))}
      </HitList>
      <p><button id="place-sightings" className="link" onClick={onMap}>{t("Show the sightings on the map")}</button></p>
      <p className="note">{t("Confirmed iNaturalist sightings of all years, {around}. They show where people looked, not how much lives here. A position can be up to {accuracy_m} m off, so some belong next door.", { around, accuracy_m: near.stats.accuracy_m })}</p>
    </>
  );
}

function Trees({ trees, around, onMap }: { trees: PlaceFacts["trees"]; around: string; onMap: () => void }) {
  return (
    <>
      {!trees.count && <p>{t("The register lists no tree here.")}</p>}
      {trees.gap_percent >= 10 && <p className="place-gap"><b>{t("Incomplete")}</b>{t(" {gap_percent}% of this ground is woodland where the register lists no tree, so many more stand here than it counts.", { gap_percent: trees.gap_percent })}</p>}
      <ul className="legend">
        {trees.top.map(([species, n]) => (
          <li key={species}><i className="point" style={{ background: genusColour(species.split(" ")[0]) }} />{treeName(species)}<b>{number.format(n)}</b></li>
        ))}
      </ul>
      <dl>
        {trees.tallest_m !== undefined && <div><dt>{t("Tallest")}</dt><dd>{t("{n} m", { n: trees.tallest_m })}</dd></div>}
        {trees.planted_median !== undefined && <div><dt>{t("Middle planting year, of {planted_known} with a year", { planted_known: number.format(trees.planted_known!) })}</dt><dd>{trees.planted_median}</dd></div>}
      </dl>
      <p><button id="place-trees" className="link" onClick={onMap}>{t("Colour the trees by kind on the map")}</button></p>
      <p className="note">{t("Berlin tree register, trees of {species} species, {around}. The register has gaps in the park, and early planting years are doubtful.", { species: trees.species, around })}</p>
    </>
  );
}

function Past({ place, file, onPast }: { place: PlaceFacts; file: PlacesFile; onPast: (year: number) => void }) {
  const { fact, seen } = place.history;
  const source = fact && file.sources[fact.source];
  const picture = (year: number) => dataUrl(`places/${place.id}_${year}.jpg`);
  return (
    <>
      {fact && <p>{t(fact.text)} <a href={source!.url} target="_blank" rel="noreferrer">{t(source!.name)}</a></p>}
      <ol className="place-years">
        {seen.map(([year, text]) => (
          <li key={year}><button id={`place-year-${year}`} onClick={() => onPast(year)} aria-label={t("{year}: {text} Compare with today", { year, text: t(text) })}>
            <img src={picture(year)} alt="" width={360} height={270} loading="lazy" /><b>{YEARS[year] ? t(YEARS[year]) : year}</b>
          </button><p>{t(text)}</p></li>
        ))}
        <li><img src={picture(2025)} alt={t("{name} from the air in 2025", { name: t(place.name) })} width={360} height={270} loading="lazy" /><b>2025</b></li>
      </ol>
      <p className="note">{t("Blue is today's outline. Tap a picture to compare it with today. The descriptions are our own reading of the plans and photos. The old plans can be several metres off, so small shifts mean nothing.")}</p>
    </>
  );
}
/** Old photos taken in or of this place, if there are any. */
function FromTheGround({ place, onPhoto }: { place: PlaceFacts; onPhoto: (id: string) => void }) {
  const [near, setNear] = useState<OldPhoto[]>([]);
  useEffect(() => { loadPhotos().then((file) => setNear(photosNear(file, place)), console.error); }, [place]);
  if (!near.length) return null;
  return (
    <>
      <h3>{t("Seen from the ground")}</h3>
      <ul className="legend">{near.map(({ id, year, title }) => (
        <li key={id}><button id={`place-photo-${id}`} className="link" onClick={() => onPhoto(id)}>{t(title)}</button><b>{year}</b></li>
      ))}</ul>
    </>
  );
}

/** Written as in the comparison of old maps. */
const YEARS: Record<number, string> = { 1835: "1835–37", 1928: "c. 1928" };

/** Any spot has no descriptions, because nobody has looked at it in the old pictures. */
function PastOfSpot({ place: { history: { look }, outline }, onPast }: { place: PlaceFacts; onPast: (year: number) => void }) {
  const [views, setViews] = useState<PastView[]>([]);
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");
  useEffect(() => {
    let wanted = true;
    setViews([]);
    setState("loading");
    pastViews(look, outline, (view) => { if (wanted) setViews((before) => [...before, view]); }, () => wanted)
      .then(() => { if (wanted) setState("done"); }, (problem) => { console.error(problem); if (wanted) setState("failed"); });
    return () => { wanted = false; };
  }, [look, outline]);
  const nothing = views.filter((view) => !view.picture);
  return (
    <>
      <ol className="place-years">
        {views.map(({ year, label, kind, picture }) => picture && (
          <li key={year}>{year === 2025 ? <img src={picture} alt={t("Here from the air in 2025")} width={360} height={270} />
            : <button id={`place-year-${year}`} onClick={() => onPast(year)} aria-label={t("{label}, {kind}. Compare with today", { label: t(label), kind: t(kind) })}><img src={picture} alt="" width={360} height={270} /></button>}<b>{t(label)}</b></li>
        ))}
      </ol>
      {state === "loading" && <p className="note" role="status">{t("Cutting out the old plans and photos…")}</p>}
      {state === "failed" && <p className="note" role="alert">{t("Not all old pictures could be loaded.")}</p>}
      {nothing.length > 0 && <p className="note">{t("{nothing}: the plan shows nothing here.", { nothing: nothing.map((view) => t(view.label)).join(t(" and ")) })}</p>}
      <p className="note">{t("Blue is the ground you chose. Tap a picture to compare it with today. The old plans can be several metres off, so small shifts mean nothing.")}</p>
    </>
  );
}

function Sun({ hours, pond, onMap }: { hours: number | null; pond: boolean; onMap: () => void }) {
  return (
    <>
      <p>{hours === null ? t("The model has no value here.") : t("On a clear 21 June, the ground {which} gets {hours} hours of direct sun on average.", { which: pond ? t("on its banks") : t("here"), hours: fixed(hours, 1) })}{pond && t(" The model has no values on the water.")}</p>
      <p><button id="place-sun" className="link" onClick={onMap}>{t("Show the hours of sun on the map")}</button></p>
      <p className="note">{t("Modelled from tree and building heights of 2020. Trees that grew or fell since then are not in it.")}</p>
    </>
  );
}

const share = (percent: number) => (percent > 0 && percent < 1 ? t("under 1%") : t("{n}%", { n: Math.round(percent) }));

function InRain({ rain, onMap }: { rain: Rain | null | "failed"; onMap: () => void }) {
  if (rain === null) return <p className="note" role="status">{t("Loading the hollows…")}</p>;
  if (rain === "failed") return <p className="note" role="alert">{t("The hollows could not be loaded.")}</p>;
  const { percent, deepest } = rain;
  return (
    <>
      <p>{deepest ? t("{percent} of this ground lies in a hollow, where water would stand if no rain soaked in.", { percent: share(percent) }) : t("No hollow was found here, so rain would run off or soak in.")}</p>
      {deepest && (
        <dl>
          <div><dt>{t("Deepest hollow here")}</dt><dd>{t("{n} cm", { n: number.format(deepest.depth_cm) })}</dd></div>
          <div><dt>{t("Its area when full")}</dt><dd>{area(deepest.area_m2)}</dd></div>
          <div><dt>{t("Rain to fill it, if none soaked in")}</dt><dd>{t("{n} mm", { n: number.format(deepest.fill_mm) })}</dd></div>
          <div><dt>{t("Found again with height errors")}</dt><dd>{t("{agree_percent}% of runs", { agree_percent: deepest.agree_percent })}</dd></div>
        </dl>
      )}
      {deepest && deepest.agree_percent < STEADY && <p>{t("It is so shallow that errors in the terrain heights could have made it up.")}</p>}
      <p><button id="place-rain" className="link" onClick={onMap}>{t("Show where rain would collect on the map")}</button></p>
      <p className="note">{t("Modelled from the shape of the ground, not a flood forecast. The soil is sand, so most rain should soak in where it falls. Drains and pipes are not included.")}</p>
    </>
  );
}

function Heat({ place: { heat, area_m2 }, onMap }: { place: PlaceFacts; onMap: () => void }) {
  const none: ReactNode = <em>{t("No value here")}</em>;
  return (
    <>
      <dl>
        <div><dt>{t("Surface against the park's average (measured)")}</dt><dd>{heat.measured === null ? none : t("{n} °C", { n: signed(heat.measured) })}</dd></div>
        <div><dt>{t("Surface at 14:00 on a hot 21 June (modelled)")}</dt><dd>{heat.model === null ? none : t("{n} °C", { n: Math.round(heat.model) })}</dd></div>
      </dl>
      {area_m2 < FINE_ENOUGH_M2 && <p>{t("The satellite sees about 100 m at once. This is smaller, so the measured value is that of its neighbourhood.")}</p>}
      <p><button id="place-heat" className="link" onClick={onMap}>{t("Show the measured heat on the map")}</button></p>
      <p className="note">{t("Measured by Landsat 8 on ten clear summer days, 2018 to 2021. Modelled by the city's climate analysis. These are surface temperatures, not air. The methods differ, so the two heat values can disagree.")}</p>
    </>
  );
}
