/** The parts of the interface that belong to the iNaturalist sightings: its panel, the bar on the map and the panel for a tap. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { HitLine, HitList, seenLine } from "../ui/Hits.tsx";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { locale, number, t } from "../i18n/language.ts";
import {
  ALL_TIME, GROUPS, GROUP_IDS, type GroupId, type Range, type SightingsFile, type SightingsView, countOf, licenceUrl, loadSightings, namesInOrder, sightingAt, yearRange,
} from "./sightings.ts";
import { countKinds, rowsOf, searchKinds, tally } from "./speciesHistory.ts";
import { type Props as Time } from "../ui/TimeSliders.tsx";
import { AroundDate, InSeasonNow, SeasonOf } from "./Wildlife.tsx";
import "./sightings.css";

export const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
export const link = (href: string, text: string) => <a className={text.startsWith("CC") ? "whole" : undefined} href={href} target="_blank" rel="noreferrer">{text}</a>;

/** `day` is the day of the year that the map shows. */
export function useSightings(day: number) {
  const [on, setOn] = useState(false);
  const [file, setFile] = useState<SightingsFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [groups, setGroups] = useState<ReadonlySet<GroupId>>(new Set(GROUP_IDS.filter((id) => id !== "fungi")));
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [species, setSpecies] = useState<number | null>(null);   // one kind alone on the map
  const [dates, setDates] = useState<Range>(ALL_TIME);
  const [byDate, setByDate] = useState(false);
  const range = useMemo<Range>(() => (byDate ? { ...dates, around: day } : dates), [dates, byDate, day]);
  const [opened, setOpened] = useState<{ all: number[]; position: number; tour: boolean } | null>(null);

  useEffect(() => {
    if (!on || file) return;
    setFailed(false);
    loadSightings().then(setFile, (problem) => {
      console.error(problem);
      setFailed(true);
    });
  }, [on, file]);

  const chosen = opened ? opened.all[opened.position] : null;
  const view = useMemo<SightingsView | null>(() => (on && file ? { file, groups, unconfirmed, range, species, chosen } : null), [on, file, groups, unconfirmed, range, species, chosen]);
  // An opened series belongs to the old date
  useEffect(() => { if (byDate) setOpened(null); }, [byDate, day]);
  const open = useCallback((all: number[]) => setOpened(all.length ? { all, position: 0, tour: false } : null), []);

  return {
    on, failed, file, groups, unconfirmed, range, species, view, opened, open,
    /** Hands over the file if something else has loaded it, without switching the layer on. */
    take(loaded: SightingsFile) { setFile(loaded); },
    show(next: boolean) { setOn(next); if (!next) setOpened(null); },
    toggleGroup(id: GroupId) {
      const next = new Set(groups);
      if (!next.delete(id)) next.add(id);
      setGroups(next);
      setOpened(null);
    },
    toggleUnconfirmed() { setUnconfirmed(!unconfirmed); setOpened(null); },
    during({ from, until }: Range) { setDates({ from, until }); setOpened(null); },
    /** Only sightings from around the day of the year that the map shows. */
    byDate(next: boolean) { setByDate(next); setOpened(null); },
    /** Null shows all groups again. */
    pick(kind: number | null) { setSpecies(kind); setOpened(null); },
    /** Opens all sightings of one kind as a series, starting at one of them. The map follows. */
    tour(all: number[], position: number) { setOpened({ all, position, tour: true }); },
    turn(by: number) { setOpened((now) => now && { ...now, position: now.position + by }); },
  };
}
export type SightingsTool = ReturnType<typeof useSightings>;

const RESULTS = 8;
const plural = (n: number) => n === 1 ? t("1 sighting") : t("{n} sightings", { n: number.format(n) });
const namesFor = (file: SightingsFile, kind: number) => namesInOrder(file.species[kind][0], file.species[kind][1], file.species[kind][2]);
const labelOf = (file: SightingsFile, kind: number) => namesFor(file, kind)[0];

interface Find {
  tool: SightingsTool;
  onSpecies: (group: GroupId, kind: number | null) => void;
  /** Show one kind alone, or all again. */
  onPick: (kind: number | null) => void;
  onTour: (all: number[], position: number) => void;
}

export function SightingsPanel({ walking, time, ...find }: Find & { walking: boolean; time: Time }) {
  const { tool, onSpecies } = find;
  const { file, groups, unconfirmed, range, species } = tool;
  const counts = useMemo(() => file && tally(file, range), [file, range]);
  if (tool.failed) return <p className="note" role="alert">{t("The sightings could not be loaded. <button>Try again</button>", { button: (text) => <button id="sightings-retry" className="link" onClick={() => { tool.show(false); requestAnimationFrame(() => tool.show(true)); }}>{text}</button> })}</p>;
  return (
    <div className="sightings">
      <p className="on-map">
        <span>{tool.on ? <strong>{t("On the map")}</strong> : t("Not on the map")}</span>
        <button id="sightings" className={tool.on ? "quiet" : "solid"} aria-pressed={tool.on} onClick={() => tool.show(!tool.on)}>{tool.on ? t("Turn off") : t("Show on the map")}</button>
      </p>
      {!file && tool.on && <p className="note" role="status">{t("Loading the sightings…")}</p>}
      {file && counts && (
        <>
          {walking && <p className="note">{t("They show in the Map, 3D and Terrain views, not on foot.")}</p>}
          {species === null ? <KindSearch {...find} file={file} /> : <OneKind key={species} {...find} file={file} kind={species} />}
          <TimeRange tool={tool} name="sightings" />
          <AroundDate tool={tool} id="around-date" {...time} />
          {species === null && range.around !== undefined && <InSeasonNow tool={tool} day={range.around} onPick={find.onPick} />}
          {species === null && (
            <fieldset>
              <legend>{t("Groups on the map")}</legend>
              {GROUP_IDS.map((id, n) => (
                <div key={id} className="sightings-group"><label className="layer">
                  <input type="checkbox" id={`sightings-${id}`} checked={groups.has(id)} onChange={() => tool.toggleGroup(id)} />
                  <i className="point" style={{ background: GROUPS[id].colour }} />
                  {t(GROUPS[id].label)}<b>{number.format(counts.groups[n].sightings)}</b>
                </label><button id={`list-${id}`} className="link" onClick={() => onSpecies(id, null)}>{t("{species} species", { species: number.format(counts.groups[n].species) })}</button></div>
              ))}
            </fieldset>
          )}
          <label className="layer sightings-open">
            <input type="checkbox" id="sightings-unconfirmed" checked={unconfirmed} onChange={tool.toggleUnconfirmed} />
            <i className="point ring" />
            {t("Also unconfirmed ones{extra}", { extra: species === null && <b>{number.format(counts.unconfirmed)}</b> })}
          </label>
          {unconfirmed && <p className="note">{t("A question mark on a pin, or a ring: the name is one person's guess, or others disagree. It can be wrong.")}</p>}
      <p className="note"><strong>{t("Dots show where people looked, not how common something is.")}</strong>{t(" An empty spot does not mean that nothing lives there. Tap a dot for its photo.")}</p>
      <details>
        <summary>{t("Where the sightings come from")}</summary>
        <p>{t("{sightings} sightings of {species} kinds by {observers} people on {link}. Only those whose name others on iNaturalist confirmed and whose licence is open, as republished by {link2}, version of {register_updated}. The unconfirmed ones come from iNaturalist itself, read on {downloaded}, also with an open licence only. New sightings do not appear by themselves.", { sightings: number.format(file.stats.sightings), species: number.format(file.stats.species), observers: number.format(file.stats.observers), link: link("https://www.inaturalist.org/", "iNaturalist"), link2: link("https://doi.org/10.15468/ab3s5x", "GBIF"), register_updated: day(file.stats.register_updated), downloaded: day(file.stats.unconfirmed.downloaded) })}</p>
        <p>{t("Left out: {blurred} whose position iNaturalist blurs, to protect the species or because the observer asked for it, and {inaccurate} that may be more than {accuracy_m} m off. {accuracy_unknown} of those shown do not say how accurate they are.", { blurred: number.format(file.stats.left_out.blurred), inaccurate: number.format(file.stats.left_out.inaccurate), accuracy_m: file.stats.accuracy_m, accuracy_unknown: number.format(file.stats.accuracy_unknown) })}</p>
      </details>
        </>
      )}
    </div>
  );
}

function KindSearch({ tool, file, onPick }: Find & { file: SightingsFile }) {
  const { range, unconfirmed } = tool;
  const [search, setSearch] = useState("");
  const kinds = useMemo(() => countKinds(file, range, unconfirmed), [file, range, unconfirmed]);
  const found = searchKinds(file, kinds, search);
  const typed = search.trim() !== "";
  return (
    <section className={typed ? "kind-search typed" : "kind-search"}>
      <label htmlFor="sightings-search">{t("Find a species")}</label>
      <input type="search" id="sightings-search" placeholder={t("Such as Mandarin Duck or Eiche")} autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
      <h3 role="status">{!typed ? t("Seen most often") : found.length ? t("{length} found", { length: number.format(found.length) }) : t("Nothing by this name in the chosen time")}</h3>
      <HitList>
        {found.slice(0, typed ? RESULTS : 4).map(({ index, sightings }) => (
          <HitLine key={index} id={`kind-${index}`} {...seenLine(file, index)} count={sightings} go={() => onPick(index)} />
        ))}
      </HitList>
      {typed && found.length > RESULTS && <p className="note">{t("Type more to narrow it down.")}</p>}
    </section>
  );
}

function OneKind({ tool, file, kind, onPick, onTour, onSpecies }: Find & { file: SightingsFile; kind: number }) {
  const [all, setAll] = useState(false);
  const { range, unconfirmed, opened } = tool;
  const rows = useMemo(() => rowsOf(file, kind, range, unconfirmed), [file, kind, range, unconfirmed]);
  const [name, ...others] = namesFor(file, kind);
  const group = file.species[kind][3];
  return (
    <section className="one-kind">
      <button id="sightings-all" className="link" onClick={() => onPick(null)}>{t("All species")}</button>
      <h3>{name}<small>{others.join(", ")}</small></h3>
      <SeasonOf scientific={file.species[kind][0]} />
      <div className="row">
        {rows.length > 0 && <button id="sightings-tour" className="solid" onClick={() => onTour(rows, 0)}>{rows.length === 1 ? t("Go there") : t("Go through all")}</button>}
        <button id="sightings-page" className="quiet" onClick={() => onSpecies(GROUP_IDS[group], kind)}>{t("Over the years")}</button>
      </div>
      <p className="note" role="status">{rows.length ? t("{length}. Tap one to go there.", { length: plural(rows.length) }) : t("None in this time.")}</p>
      <ul className="kind-list">
        {rows.slice(0, all ? undefined : RESULTS).map((row, position) => (
          <li key={row}><button aria-current={opened?.all[opened.position] === row} onClick={() => onTour(rows, position)}>
            <span>{day(file.sightings[row][3])}<small>{file.people[file.sightings[row][4]]}{file.sightings[row][11] === 1 && t(", unconfirmed")}</small></span>
          </button></li>
        ))}
      </ul>
      {!all && rows.length > RESULTS && <button id="sightings-more" className="link" onClick={() => setAll(true)}>{t("Show all {length}", { length: number.format(rows.length) })}</button>}
    </section>
  );
}

/** Lies on the map while the sightings do: explains the colours, switches groups, and names a chosen species. */
export function SightingsBar({ tool, onPick, onTour, onFind, time }: Omit<Find, "onSpecies"> & { onFind: () => void; time: Time }) {
  const { file, groups, range, unconfirmed, species } = tool;
  const rows = useMemo(() => (file && species !== null ? rowsOf(file, species, range, unconfirmed) : []), [file, species, range, unconfirmed]);
  if (!file) return null;
  return (
    <section className="sightingsbar float" aria-label={t("Sightings on the map")}>
      <header>
        {species === null
          ? <button id="find-species" className="quiet" onClick={onFind}><Icon name="search" />{t("Find a species")}</button>
          : <strong><i className="point" style={{ background: GROUPS[GROUP_IDS[file.species[species][3]]].colour }} />{labelOf(file, species)}</strong>}
        <button id="close-sightings" className="iconic" aria-label={t("Take the sightings off the map")} onClick={() => tool.show(false)}><Icon name="close" /></button>
      </header>
      {species === null ? (
        <div className="keys">
          {GROUP_IDS.map((id) => (
            <button key={id} id={`key-${id}`} aria-pressed={groups.has(id)} onClick={() => tool.toggleGroup(id)}><i className="point" style={{ background: GROUPS[id].colour }} />{t(SHORT[id])}</button>
          ))}
        </div>
      ) : (
        <div className="row">
          {rows.length === 0 && <span>{t("None in this time")}</span>}
          {rows.length > 0 && <button id="tour" className="solid" onClick={() => onTour(rows, 0)}>{rows.length === 1 ? t("Go to the only one") : t("Go through all {length}", { length: number.format(rows.length) })}</button>}
          <button id="all-species" className="quiet" onClick={() => onPick(null)}>{t("All species")}</button>
        </div>
      )}
      <AroundDate tool={tool} id="bar-around-date" {...time} />
    </section>
  );
}
const SHORT: Record<GroupId, string> = { plants: "Plants", birds: "Birds", insects: "Insects", animals: "Other animals", fungi: "Fungi" };

/** All years, one year, or any two dates. The map and the species page share it. */
export function TimeRange({ tool, name }: { tool: SightingsTool; name: string }) {
  const { file, range, during } = tool;
  const [dates, setDates] = useState(false);
  const first = Number(file!.sightings[0][3].slice(0, 4)), last = Number(file!.sightings.at(-1)![3].slice(0, 4));
  const years = Array.from({ length: last - first + 1 }, (_, n) => String(last - n));
  const year = years.find((y) => yearRange(y).from === range.from && yearRange(y).until === range.until);
  const choice = dates ? "dates" : year ?? (range.from || range.until ? "dates" : "all");
  return (
    <div className="time-range">
      <label htmlFor={`${name}-when`}>{t("Seen in")}</label>
      <select id={`${name}-when`} value={choice} onChange={({ target: { value } }) => {
        setDates(value === "dates");
        if (value !== "dates") during(value === "all" ? ALL_TIME : yearRange(value));
      }}>
        <option value="all">{t("All years")}</option>
        <option value="dates">{t("Between two dates")}</option>
        {years.map((y) => <option key={y}>{y}</option>)}
      </select>
      {choice === "dates" && (
        <div className="time-dates">
          <label>{t("From")}<input type="date" id={`${name}-from`} min={`${first}-01-01`} max={range.until || `${last}-12-31`} value={range.from} onChange={(e) => during({ ...range, from: e.target.value })} /></label>
          <label>{t("To")}<input type="date" id={`${name}-until`} min={range.from || `${first}-01-01`} max={`${last}-12-31`} value={range.until} onChange={(e) => during({ ...range, until: e.target.value })} /></label>
        </div>
      )}
      {range.from && range.until && range.from > range.until && <p className="note" role="alert">{t("The first date is after the second, so nothing shows.")}</p>}
    </div>
  );
}

export function SightingInfo({ tool, onSpecies }: { tool: SightingsTool; onSpecies: (group: GroupId, kind: number | null) => void }) {
  const { file, opened } = tool;
  if (!file || !opened) return null;
  const s = sightingAt(file, opened.all[opened.position]);
  const kind = file.sightings[opened.all[opened.position]][2];
  const known = countOf(file, kind, false);
  const portrait = s.unconfirmed ? null : file.species[kind][4];
  const [name, ...others] = namesInOrder(s.scientific, s.en, s.de);
  return (
    <InfoSheet className="sighting">
      <header>
        <h2>{name}{others.length > 0 && <span>{others.join(", ")}</span>}</h2>
        <button id="close-sighting" className="iconic" aria-label={t("Close")} onClick={() => tool.open([])}><Icon name="close" /></button>
      </header>
      {s.unconfirmed && <p className="unsure"><b>{t("Unconfirmed")}</b>{t(" The name may be wrong.")}</p>}
      {opened.all.length > 1 && (
        <div className="row sighting-turn">
          <button id="sighting-newer" className="quiet" disabled={opened.position === 0} onClick={() => tool.turn(-1)}>{t("Newer")}</button>
          <span>{opened.tour ? t("{position} of {length}", { position: number.format(opened.position + 1), length: number.format(opened.all.length) })
            : t("{position} of {length} here", { position: number.format(opened.position + 1), length: number.format(opened.all.length) })}</span>
          <button id="sighting-older" className="quiet" disabled={opened.position === opened.all.length - 1} onClick={() => tool.turn(1)}>{t("Older")}</button>
        </div>
      )}
      {s.photo && <Photo key={s.page} url={s.photo.url} name={name} by={s.photo.by} licence={s.photo.licence} />}
      {!s.photo && <p className="note sighting-bare">{t("No photo with an open licence. The record on iNaturalist may hold a sound instead.")}</p>}
      {portrait && portrait[0] !== file.sightings[opened.all[opened.position]][8] && <p className="note pin-credit">{t("Photo on the pin, usually taken elsewhere: {people}, {licences}.", { people: file.people[portrait[2]], licences: link(licenceUrl(file.licences[portrait[1]]), file.licences[portrait[1]]) })}</p>}
      <dl>
        <div><dt>{t("Seen on")}</dt><dd>{day(s.date)}</dd></div>
        <div><dt>{t("Reported by")}</dt><dd>{s.observer}</dd></div>
        <div><dt>{t("Position")}</dt><dd>{s.accuracy === null ? <em>{t("Accuracy not recorded")}</em> : t("Within about {n} m", { n: Math.max(1, s.accuracy) })}</dd></div>
      </dl>
      {known > 0 && <p><button id="sighting-history" className="link" onClick={() => onSpecies(s.group, kind)}>{known === 1 ? t("The only confirmed sighting: its page") : t("All {known} confirmed sightings over the years", { known: number.format(known) })}</button></p>}
      <p className="note">{t("{page}. Record licence {licence}.", { page: link(s.page, t("Open on iNaturalist")), licence: link(licenceUrl(s.licence), s.licence) })}</p>
    </InfoSheet>
  );
}

export function Photo({ url, name, by, licence }: { url: string; name: string; by: string; licence: string }) {
  const [gone, setGone] = useState(false);
  if (gone) return <p className="note">{t("The photo could not be loaded.")}</p>;
  return (
    <figure>
      <img src={url} alt={t("{name}, photographed in the park", { name })} onError={() => setGone(true)} />
      <figcaption>{t("Photo: {by}, {licence}", { by, licence: link(licenceUrl(licence), licence) })}</figcaption>
    </figure>
  );
}
