/** What the sightings tell about seasons and habitats: the date filter, who is here on that date, and which species stand out where. */
import { useEffect, useMemo, useState } from "react";
import { type HabitatId, type HabitatView, HABITATS } from "../analysis/habitats.ts";
import { HitLine, HitList, seenLine } from "../ui/Hits.tsx";
import { number, t } from "../i18n/language.ts";
import { AROUND_DAYS, type GroupId, GROUPS, GROUP_IDS, type SightingsFile, countOf, loadSightings } from "./sightings.ts";
import type { SightingsTool } from "./Sightings.tsx";
import { type Props as Time, SeasonSlider, dayAndMonth } from "../ui/TimeSliders.tsx";
import { berlinTime } from "../live/sun.ts";
import {
  type InSeason, type Phase, type Season, type Typical, type WildSeasons, type Wildlife, acrossGap, groupsWith, inSeason, loadWildSeasons, loadWildlife,
  nextToStart, roughly, seasonWords,
} from "./wildlife.ts";
import "./wildlife.css";

const kindOf = (file: SightingsFile, scientific: string) => file.species.findIndex(([name]) => name === scientific);

/** Loads one of the two files. Undefined while it loads, null if it failed. */
function useFile<T>(load: () => Promise<T>): T | null | undefined {
  const [file, setFile] = useState<T | null>();
  useEffect(() => {
    let current = true;
    load().then((found) => { if (current) setFile(found); }, (problem) => {
      console.error(problem);
      if (current) setFile(null);
    });
    return () => { current = false; };
  }, [load]);
  return file;
}

/** Switches the date filter and moves its date, which is the date of the whole map. */
export function AroundDate({ tool, id, ...time }: Time & { tool: SightingsTool; id: string }) {
  const on = tool.range.around !== undefined;
  return (
    <div className="around-date">
      <label className="layer">
        <input type="checkbox" id={id} checked={on} onChange={() => tool.byDate(!on)} />
        <span>{t("Only around <b>{date}</b>", { b: (text) => <b>{text}</b>, date: dayAndMonth(berlinTime(time.time).date) })}</span>
      </label>
      {on && <SeasonSlider {...time} id={`${id}-day`} />}
    </div>
  );
}

const FEW = 6;
const BIRD_PHASES: Record<Phase, string> = { start: "Arriving", on: "Here", end: "Leaving", off: "Next" };
const FLOWER_PHASES: Record<Phase, string> = { start: "Starting to flower", on: "In flower", end: "Fading", off: "Next" };

/** Birds that come and go, and plants in flower, on the date of the slider. */
export function InSeasonNow({ tool, day, onPick }: { tool: SightingsTool; day: number; onPick: (kind: number) => void }) {
  const seasons = useFile<WildSeasons>(loadWildSeasons);
  if (seasons === null) return <p className="note" role="alert">{t("The seasons could not be loaded. Close this panel and open it again to retry.")}</p>;
  if (!seasons) return null;
  return (
    <>
      <SeasonList id="birds" title={t("Birds that come and go")} all={seasons.birds} phases={BIRD_PHASES} {...{ tool, day, onPick }} />
      <SeasonList id="flowers" title={t("Plants in flower")} all={seasons.plants} phases={FLOWER_PHASES} {...{ tool, day, onPick }} />
      <details>
        <summary>{t("How these dates were found")}</summary>
        <p>{t("<strong>Estimated from sightings in all of Berlin</strong>, because the park alone has too few. Listed are species confirmed in the park. The numbers count its own sightings within {AROUND_DAYS} days of the date.", { strong: (text) => <strong>{text}</strong>, AROUND_DAYS })}</p>
        <p>{t("A bird's season holds the middle 90% of its reports, a flower's the middle 80% of the photos marked as in flower. Each week is measured against all birds or flowers reported in it, because far more people report in late April. The counts are weekly, so a date can be off by a week or more, and years differ.")}</p>
        <p>{t("Only birds that hardly anyone reports in winter, or in summer, are listed. Some may be here and go unnoticed: a Nightingale stops singing long before it leaves, and Goldcrests are easy to miss in summer. Birds need {min_birds} reports, flowers {min_flowers}. For rarer ones there is no date.", { min_birds: seasons.stats.min_birds, min_flowers: seasons.stats.min_flowers })}</p>
      </details>
    </>
  );
}

function SeasonList({ id, title, all, phases, tool, day, onPick }: {
  id: string; title: string; all: Record<string, Season>; phases: Record<Phase, string>; tool: SightingsTool; day: number; onPick: (kind: number) => void;
}) {
  const [whole, setWhole] = useState(false);
  const now = useMemo(() => inSeason(all, day), [all, day]);
  const next = useMemo(() => nextToStart(all, day), [all, day]);
  const file = tool.file!;
  const line = ({ name, season, phase }: InSeason) => {
    const kind = kindOf(file, name);
    if (kind < 0) return null;
    const { title: called, dot } = seenLine(file, kind);
    const about = phase === "off" ? t("Next, from {date}", { date: roughly(season.from) }) : t("{phase}, usually {season}", { phase: t(phases[phase]), season: seasonWords(season) });
    return <HitLine key={name} id={`${id}-${kind}`} title={called} about={about} dot={dot} count={phase === "off" ? undefined : countOf(file, kind, false, tool.range)} go={() => onPick(kind)} />;
  };
  return (
    <section className="in-season">
      <h3>{t(title)}</h3>
      {now.length === 0 && <p className="note">{t("None at this time.")}</p>}
      <HitList>{now.slice(0, whole ? undefined : FEW).map(line)}{next && line(next)}</HitList>
      {now.length > FEW && <button id={`${id}-more`} className="link" onClick={() => setWhole(!whole)}>{whole ? t("Show fewer") : t("Show all {length}", { length: now.length })}</button>}
    </section>
  );
}

/** One line about a species that has a season, for its own page in the panel. */
export function SeasonOf({ scientific }: { scientific: string }) {
  const seasons = useFile<WildSeasons>(loadWildSeasons);
  const bird = seasons?.birds[scientific], flower = seasons?.plants[scientific];
  if (bird) return <p className="note">{t("In Berlin usually reported from {bird}.", { bird: seasonWords(bird) })}</p>;
  if (flower) return <p className="note">{t("In Berlin usually in flower from {flower}.", { flower: seasonWords(flower) })}</p>;
  return null;
}

const PLACE: Record<HabitatId, string> = {
  woodland: "in woodland", meadow: "within 20 m of a meadow", meadow_lawn: "within 20 m of a meadow or species-rich lawn", ponds: "within 20 m of water",
};
const OTHERS: Record<GroupId, string> = { plants: "other plants", birds: "other birds", insects: "other insects", animals: "other animals", fungi: "other fungi" };
const names = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")}${t(" and ")}${list.at(-1)}`);

/** Which species stand out in the chosen habitat, and whether its gaps are in their way. */
export function HabitatSpecies({ id, view, onPick }: { id: HabitatId; view: HabitatView | null; onPick: (file: SightingsFile, kind: number) => void }) {
  const wildlife = useFile<Wildlife>(loadWildlife);
  const file = useFile<SightingsFile>(loadSightings);
  if (wildlife === null || file === null) return <p className="note" role="alert">{t("The species could not be loaded. Turn the analysis off and on again to retry.")}</p>;
  if (!wildlife || !file) return <p id="habitat-species" className="note" role="status">{t("Loading the species…")}</p>;
  const { stats, habitats: { [id]: found } } = wildlife;
  const shares = (s: Pick<Typical, "records" | "here" | "others_percent">, group: number) => t("{here}% {place}, {others} {others_percent}%",
    { here: Math.round((100 * s.here) / s.records), place: t(PLACE[id]), others: t(OTHERS[GROUP_IDS[group]]), others_percent: s.others_percent });
  return (
    <section className="habitat-species" id="habitat-species">
      <h4>{t("Seen here more than elsewhere")}</h4>
      {found.species.length === 0 && found.orders.length === 0 && <p className="note">{t("Nothing stands out. {tested} species had enough sightings to test. That does not make the habitat unimportant: meadows are small and rare here, and few people report the insects that live in them.", { tested: found.tested })}</p>}
      <HitList>
        {found.species.map((s) => {
          const kind = kindOf(file, s.name);
          if (kind < 0) return null;
          const { title, dot } = seenLine(file, kind);
          return <HitLine key={s.name} id={`typical-${kind}`} title={title} dot={dot} about={shares(s, file.species[kind][3])} go={() => onPick(file, kind)} />;
        })}
      </HitList>
      {found.orders.length > 0 && (
        <>
          <p className="note">{t("As whole groups:")}</p>
          <ul className="wider">
            {found.orders.map((s) => <li key={s.name}><i className="point" style={{ background: GROUPS[GROUP_IDS[s.group]].colour }} /><span>{t(s.name)}<small>{shares(s, s.group)}</small></span></li>)}
          </ul>
        </>
      )}
      {view && <Gaps id={id} view={view} species={found.species} file={file} amphibians={stats.amphibians} />}
      <details>
        <summary>{t("How the species were found")}</summary>
        <p>{t("{used} of the {confirmed} confirmed sightings have a position accurate to {accuracy_m} m or better. Only these count. Each species is compared with others of its group, because people like to watch at ponds and along paths. Several reports of a species by one person on one day count once, and a plant counts once per 50 m square.", { used: number.format(stats.used), confirmed: number.format(stats.confirmed), accuracy_m: stats.accuracy_m })}</p>
        <p>{t("{tested} species had at least {min_records} such records by {min_people} people in 5 places. Listed are those whose lead is unlikely to be chance (at most 5% false finds expected), also without the person who reported them most.", { tested: found.tested, min_records: stats.min_records, min_people: stats.min_people })}</p>
        <p>{t("This is a link, not a cause. A leafhopper may be there for a shrub planted by the pond.")}</p>
      </details>
    </section>
  );
}

function Gaps({ id, view, species, file, amphibians }: { id: HabitatId; view: HabitatView; species: Typical[]; file: SightingsFile; amphibians: number }) {
  const { reached } = view;
  const groups = reached.groups.length;
  const called = (some: Typical[]) => names(some.map((s) => seenLine(file, kindOf(file, s.name)).title));
  const flying = species.filter((s) => s.moves === "flies"), walking = species.filter((s) => s.moves === "on_foot");
  return (
    <>
      <h4>{t("Do the gaps matter to them?")}</h4>
      {groups === 1 && <p>{t("At {which} distance there are none: all patches are linked.", { which: HABITATS[id].onFoot ? t("this") : t("the chosen") })}</p>}
      {groups > 1 && id === "woodland" && <p>{t("Hardly. Nearly all of the woodland is one network, and the {groups} other {which} small. {extra}", { groups: groups - 1, which: groups === 2 ? t("group is") : t("groups are"), extra: flying.length > 0 && t("{flying} fly.", { flying: called(flying) }) })}</p>}
      {groups > 1 && (id === "meadow" || id === "meadow_lawn") && <p>{t("Probably to small insects that fly short distances, such as wild bees. The sightings cannot show it: too few bees were reported near the meadows. Butterflies and moths do stand out once species-rich lawns are counted, so those lawns are worth keeping between the meadows.")}</p>}
      {groups > 1 && id === "ponds" && (
        <>
          <p>{t("Not to most of these: {flying} fly over the roads.", { flying: called(flying) })}</p>
          {walking.map((s) => <p key={s.name}>{t("The {n} swims and walks. It was seen in {s} of the {groups} groups. {extra}", { n: called([s]), s: groupsWith(s, reached), groups, extra: s.name === "Trachemys scripta" && t("It comes from North America and gets here as a released pet, so it says little about the links.") })}</p>)}
          {amphibians === 0 && <p>{t("They would matter most to frogs, toads and newts, which walk between ponds. <strong>None has a confirmed, openly licensed sighting here.</strong> That may mean that there are few, or that nobody looked at night in spring. A survey could tell.", { strong: (text) => <strong>{text}</strong> })}</p>}
        </>
      )}
      <p className="note">{t("Tap a red gap on the map to see which species were seen on each side.")}</p>
    </>
  );
}

/** For the panel of a gap: who was seen on both sides, and who on one only. */
export function GapSpecies({ view, index }: { view: HabitatView; index: number }) {
  const wildlife = useFile<Wildlife>(loadWildlife);
  const file = useFile<SightingsFile>(loadSightings);
  if (!wildlife || !file) return null;
  const { both, one } = acrossGap(wildlife.habitats[view.id].species, view.reached, view.network.lines.features[index].properties);
  const list = (some: Typical[]) => names(some.map((s) => seenLine(file, kindOf(file, s.name)).title));
  if (!both.length && !one.length) return <p className="note">{t("None of the animals that stand out in this habitat was reported in either group.")}</p>;
  return (
    <dl className="gap-species">
      {both.length > 0 && <div><dt>{t("Seen in both groups")}</dt><dd>{list(both)}</dd></div>}
      {one.length > 0 && <div><dt>{t("Seen in one of them only")}</dt><dd>{list(one)}</dd></div>}
    </dl>
  );
}
