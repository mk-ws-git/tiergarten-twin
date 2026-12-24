/** The page behind the sightings: every species of a group, how reports went over the years, and the first ones. Loaded only when opened. */
import { useEffect, useMemo, useRef, useState } from "react";
import { language, number, t } from "../i18n/language.ts";
import { GROUPS, GROUP_IDS, type GroupId, type Range, type SightingsFile, namesInOrder, sightingAt } from "./sightings.ts";
import { Photo, type SightingsTool, TimeRange, day, link } from "./Sightings.tsx";
import { SORTS, type Kind, type Sort, type Year, axisTop, listed, nameOf, overviewOf } from "./speciesHistory.ts";
import "./species.css";

const MEASURES = { sightings: "Sightings", species: "Species", people: "People" } as const;
type Measure = keyof typeof MEASURES;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FEW = 10;
const seen = (n: number) => n === 1 ? t("1 sighting") : t("{n} sightings", { n: number.format(n) });
/** Spelled out, such as "2,091 sightings of 55 species by 251 people". */
const inWords = (y: Year, one: boolean) => {
  const people = y.people === 1 ? t("1 person") : t("{n} people", { n: number.format(y.people) });
  return one ? t("{sightings} by {people}", { sightings: seen(y.sightings), people })
    : t("{sightings} of {species} species by {people}", { sightings: seen(y.sightings), species: number.format(y.species), people });
};

export function Species({ tool, file, start, onMap, onClose }: {
  tool: SightingsTool; file: SightingsFile; start: { group: GroupId; kind: number | null }; onMap: (kind: number) => void; onClose: () => void;
}) {
  const [group, setGroup] = useState(start.group);
  const [kind, setKind] = useState(start.kind);
  const page = useRef<HTMLDivElement>(null);
  const place = useRef(0);   // where the list was scrolled to before a species opened
  const { range } = tool;
  const ever = useMemo(() => overviewOf(file, group, kind), [file, group, kind]);
  const shown = useMemo(() => overviewOf(file, group, kind, range), [file, group, kind, range]);
  const one = kind === null ? null : ever.kinds[0];

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [onClose]);
  useEffect(() => { page.current?.focus(); }, []);

  function open(next: number) {
    place.current = page.current!.scrollTop;
    setKind(next);
    requestAnimationFrame(() => page.current?.scrollTo(0, 0));
  }
  function back() {
    setKind(null);
    requestAnimationFrame(() => page.current?.scrollTo(0, place.current));
  }

  return (
    <section className="species" role="dialog" aria-modal="true" aria-label={t("Species seen in the park")}>
      <header>
        <h2>{t("Species seen in the park")}</h2>
        <button id="species-close" className="quiet" onClick={onClose}>{t("Back to the map")}</button>
      </header>
      <div className="species-page" ref={page} tabIndex={-1}>
        <nav aria-label={t("Groups")}>
          {GROUP_IDS.map((id) => (
            <button key={id} id={`species-${id}`} aria-pressed={id === group} onClick={() => { setGroup(id); setKind(null); page.current?.scrollTo(0, 0); }}>
              <i className="point" style={{ background: GROUPS[id].colour }} />{t(GROUPS[id].label)}
            </button>
          ))}
        </nav>

        <div className="species-title">
          {one && <button id="species-back" className="quiet" onClick={back}>{t("All {label}", { label: language() === "de" ? t(GROUPS[group].label) : GROUPS[group].label.toLowerCase() })}</button>}
          <h3>{one ? nameOf(one) : t(GROUPS[group].label)}{one && <span>{namesInOrder(one.scientific, one.en, one.de).slice(1).join(", ")}</span>}</h3>
          {one && <button id="species-map" className="solid" onClick={() => onMap(one.index)}>{t("Show on the map")}</button>}
        </div>
        <TimeRange tool={tool} name="species" />
        {shown.sightings === 0 && <p role="status">{t("No confirmed sightings in this time.")}</p>}
        {shown.sightings > 0 && <dl className="species-facts">
          <div><dt>{t("Sightings")}</dt><dd>{number.format(shown.sightings)}</dd></div>
          {!one && <div><dt>{t("Species")}</dt><dd>{number.format(shown.species)}</dd></div>}
          <div><dt>{t("People who reported")}</dt><dd>{number.format(shown.people)}</dd></div>
          <div><dt>{t("Earliest sighting")}</dt><dd>{day(file.sightings[shown.rows[0]][3])}</dd></div>
          {one && <div><dt>{t("Latest sighting")}</dt><dd>{day(shown.kinds[0].last)}</dd></div>}
        </dl>}

        <div className={one ? "species-columns single" : "species-columns"}>
          <Years key={`years-${group}-${kind}`} years={ever.years} range={range} one={one !== null} until={file.sightings.filter((row) => !row[11]).at(-1)![3]} />
          {shown.sightings > 0 && <>
            {!one && <List key={group} kinds={shown.kinds} species={shown.species} onOpen={open} />}
            {one && <LatestPhoto file={file} rows={shown.rows} name={nameOf(one)} />}
            <Months months={shown.months} />
            <First file={file} rows={shown.rows} named={one !== null} onOpen={open} />
          </>}
        </div>
      </div>
    </section>
  );
}

function Columns({ values, labels, outside, chosen, onChoose, describe }: {
  values: number[]; labels: string[]; outside?: boolean[]; chosen: number | null; onChoose: (n: number | null) => void; describe: string;
}) {
  const top = axisTop(Math.max(...values));
  return (
    <div className="columns-chart" role="img" aria-label={describe} onPointerLeave={(e) => { if (e.pointerType === "mouse") onChoose(null); }}>
      {[top, top / 2, 0].map((tick) => <span key={tick} className="tick" style={{ bottom: `calc(20px + (100% - 32px) * ${tick / top})` }}><em>{number.format(tick)}</em></span>)}
      <div className="columns-plot">
        {values.map((value, n) => (
          <div key={n} className={[n === chosen && "chosen", outside?.[n] && "outside"].filter(Boolean).join(" ")} onPointerEnter={() => onChoose(n)} onPointerDown={() => onChoose(n)}>
            <b style={{ height: `${(100 * value) / top}%` }} />
            <small>{labels[n]}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function Years({ years, range, one, until }: { years: Year[]; range: Range; one: boolean; until: string }) {
  const [measure, setMeasure] = useState<Measure>("sightings");
  const [chosen, setChosen] = useState<number | null>(null);
  const every = years.length > 12 ? 5 : years.length > 7 ? 2 : 1;
  const last = years.length - 1;
  const outside = years.map(({ year }) => (range.from !== "" && year < Number(range.from.slice(0, 4))) || (range.until !== "" && year > Number(range.until.slice(0, 4))));
  const said = chosen ?? Math.max(outside.lastIndexOf(false), 0);
  const label = (n: number) => n === last ? t("{year}, up to {day}", { year: years[n].year, day: day(until).replace(/ \d{4}$/, "") }) : String(years[n].year);
  return (
    <section className="years">
      <h4>{t("Over the years")}</h4>
      <fieldset className="switch">
        <legend>{t("Count")}</legend>
        {(Object.entries(MEASURES) as [Measure, string][]).filter(([id]) => !one || id !== "species").map(([id, name]) => (
          <label key={id}><input type="radio" id={`years-${id}`} name="years" checked={measure === id} onChange={() => setMeasure(id)} /><span>{t(name)}</span></label>
        ))}
      </fieldset>
      <p className="said" role="status"><b>{label(said)}:</b> {inWords(years[said], one)}</p>
      <Columns values={years.map((y) => y[measure])} outside={outside} chosen={chosen} onChoose={setChosen}
        labels={years.map(({ year }) => ((years[last].year - year) % every === 0 ? String(year) : ""))}
        describe={t("{measures} for each year from {year} to {year2}. The table below has the numbers.", { measures: t(MEASURES[measure]), year: years[0].year, year2: years[last].year })} />
      <p className="note"><strong>{t("A rise does not mean that there are more of them.")}</strong>{t(" Many more people use iNaturalist now. Compare with \"People\".{extra}", { extra: outside.includes(true) && t(" This chart always shows whole years. The pale ones are outside the time you chose.") })}</p>
      <details>
        <summary>{t("All years as a table")}</summary>
        <table>
          <thead><tr><th>{t("Year")}</th><th>{t("Sightings")}</th>{!one && <th>{t("Species")}</th>}<th>{t("People")}</th></tr></thead>
          <tbody>{years.filter((y) => y.sightings > 0).reverse().map((y) => (
            <tr key={y.year}><td>{y.year}</td><td>{number.format(y.sightings)}</td>{!one && <td>{number.format(y.species)}</td>}<td>{number.format(y.people)}</td></tr>
          ))}</tbody>
        </table>
        <p className="note">{t("Years without a row have no sighting. The year is when it was seen, which can be long before someone uploaded it.")}</p>
      </details>
    </section>
  );
}

function Months({ months }: { months: number[] }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const said = chosen ?? months.indexOf(Math.max(...months));
  return (
    <section className="months">
      <h4>{t("Through the year")}</h4>
      <p className="said" role="status"><b>{t(MONTHS[said])}:</b> {seen(months[said])}</p>
      <Columns values={months} labels={MONTHS.map((m) => t(m)[0])} chosen={chosen} onChoose={setChosen}
        describe={t("Sightings by month: {months}.", { months: months.map((n, i) => `${t(MONTHS[i])} ${n}`).join(", ") })} />
    </section>
  );
}

function List({ kinds, species, onOpen }: { kinds: Kind[]; species: number; onOpen: (kind: number) => void }) {
  const [sort, setSort] = useState<Sort>("most");
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const found = listed(kinds, sort, search);
  const shown = all || search ? found : found.slice(0, FEW);
  const extra = kinds.length - species;
  return (
    <section className="list">
      <h4>{t("Which species")}</h4>
      <div className="list-tools">
        <input type="search" id="species-search" aria-label={t("Search a species")} placeholder={t("English, German or Latin name")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select id="species-sort" aria-label={t("Sort by")} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
        </select>
      </div>
      {found.length === 0 && <p className="note" role="status">{t("No name in this group contains \"{search}\".", { search })}</p>}
      <ul>
        {shown.map((k) => (
          <li key={k.index}>
            <button onClick={() => onOpen(k.index)}>
              <span className="who">{nameOf(k)}<small>{namesInOrder(k.scientific, k.en, k.de).slice(1).join(", ")}</small></span>
              {k.perYear.length > 1 ? <Spark values={k.perYear} /> : <span />}
              <span className="much"><b>{number.format(k.sightings)}</b><small>{k.first.slice(0, 4)}{k.last.slice(0, 4) !== k.first.slice(0, 4) && t(" to {n}", { n: k.last.slice(0, 4) })}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {!search && found.length > FEW && <button id="species-all" className="quiet" onClick={() => setAll(!all)}>{all ? t("Show only the first {FEW}", { FEW }) : t("Show all {species} species", { species: number.format(species) })}</button>}
      {extra > 0 && <p className="note">{t("Not counted as species: {extra} more. Their name covers a whole genus or family, or a form of a species already counted.", { extra: number.format(extra) })}</p>}
    </section>
  );
}

/** The years at a glance. Each has its own scale, so it shows when, not how much. */
function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values);
  return <span className="spark" aria-hidden>{values.map((v, i) => <i key={i} style={{ height: v ? `${Math.max(12, (100 * v) / top)}%` : 0 }} />)}</span>;
}

function LatestPhoto({ file, rows, name }: { file: SightingsFile; rows: number[]; name: string }) {
  const latest = rows.map((i) => sightingAt(file, i)).filter((s) => s.photo).at(-1);
  if (!latest?.photo) return null;
  return (
    <section className="latest">
      <h4>{t("Latest photo")}</h4>
      <Photo key={latest.photo.url} url={latest.photo.url} name={name} by={latest.photo.by} licence={latest.photo.licence} />
      <p className="note">{day(latest.date)}. {link(latest.page, t("Open on iNaturalist"))}</p>
    </section>
  );
}

function First({ file, rows, named, onOpen }: { file: SightingsFile; rows: number[]; named: boolean; onOpen: (kind: number) => void }) {
  return (
    <section className="first">
      <h4>{t("Earliest sightings")}</h4>
      <ol>
        {rows.slice(0, 5).map((i) => {
          const s = sightingAt(file, i);
          return (
            <li key={i}><b>{day(s.date)}</b><span>{!named && <><button className="link" onClick={() => onOpen(file.sightings[i][2])}>{namesInOrder(s.scientific, s.en, s.de)[0]}</button>, </>}{s.observer}, {link(s.page, "iNaturalist")}</span></li>
          );
        })}
      </ol>
      <p className="note">{t("The earliest in the time shown. iNaturalist began in 2008, and people add older photos later. They say nothing about when a species first lived here.")}</p>
    </section>
  );
}
