/** The parts of the interface that belong to walking: the choice, the map layer, the bar and the panel about one spot. */
import { type Map as MapLibre, Marker } from "maplibre-gl";
import { useCallback, useEffect, useState } from "react";
import { type AccessView, type Answer, BENCH, type Drawing, NO_WAY, PACES, type Pace, type Stand, TIME_COLOURS,
  ask, bandsFor, benchUnder, colourWays, drawAccess, drawRoute, easy, loadNetwork, standAt } from "./access.ts";
import { useLoaded } from "../data/useLoaded.ts";
import { osmLink } from "../data/data.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { locale, t } from "../i18n/language.ts";
import { sightingsAt } from "../sightings/sightings.ts";
import { Switch } from "../ui/panels.tsx";
import { PARK_BOUNDS } from "../places/places.ts";

const VIEWS: Record<AccessView, string> = {
  off: "Off",
  times: "Walking times",
  ways: "Paved and gentle ways",
  benches: "Benches in summer shade",
};
const SURFACES: Record<string, string> = { paving_stones: "Paving stones", paved: "Paved", gravel: "Gravel", unpaved: "Unpaved", dirt: "Dirt" };

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" });
const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** All state of this tool in one place, so that App only has to switch it on and off. */
export function useAccess() {
  const [view, setView] = useState<AccessView>("off");
  const { data: net, failed } = useLoaded(loadNetwork, view !== "off");
  const [pace, setPace] = useState<Pace>("usual");
  const [easyOnly, setEasyOnly] = useState(false);
  const [start, setStart] = useState<Stand | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [nowhere, setNowhere] = useState(false);

  const choose = useCallback((next: AccessView) => {
    setView(next);
    setAnswer(null);
    setNowhere(false);
  }, []);
  const close = useCallback(() => { setAnswer(null); setNowhere(false); }, []);
  return { view, choose, net, failed, pace, setPace, easyOnly, setEasyOnly, start, setStart, answer, setAnswer, nowhere, setNowhere, close };
}
export type Access = ReturnType<typeof useAccess>;

export function AccessChoice({ access, view }: { access: Access; view: AccessView }) {
  const stats = access.net?.stats;
  return (
    <fieldset>
      <legend>{t("Walking and resting")}</legend>
      {(Object.entries(VIEWS) as [AccessView, string][]).filter(([key]) => key !== "off").map(([key, label]) => (
        <label key={key} className="layer">
          <input type="radio" id={`access-${key}`} name="access" checked={view === key} onChange={() => access.choose(key)} />
          {t(label)}
        </label>
      ))}
      {view !== "off" && access.failed && <p className="note" role="alert">{t("The network of ways could not be loaded. Turn it off and choose it again to retry.")}</p>}
      {view !== "off" && stats && (
        <details className="note">
          <summary>{t("How far to trust it")}</summary>
          <p>{t("The ways come from OpenStreetMap. Walks follow mapped ways only and cross large streets only at mapped crossings. Short cuts over the grass and waiting at traffic lights are not included. An entrance is a place where a way open to the public crosses the park's outer edge.")}</p>
          <p>{t("Slopes are calculated from the city's 1 m terrain, over at least {slope_over_m} m. {same_class_percent}% of the ways keep their class when the heights are varied by their stated error. Kerbs, single steps, sideways slope, path width and damage are not in the data, and bridges are shown as not known.", { slope_over_m: stats.slope_over_m, same_class_percent: stats.same_class_percent })}</p>
          <p>{t("The limits follow the German standard DIN 18040-3: up to {slope_limits}%, or up to {slope_limits2}% with level places to rest. Whether such places exist is not recorded. \"Paved\" can include rough cobbles, and firm gravel may be usable too. So this is a first look, not a statement that a way is accessible.", { slope_limits: stats.slope_limits[0], slope_limits2: stats.slope_limits[1] })}</p>
          <p>{t("Bench shade is modelled for {day} without clouds, from the 2020 vegetation heights. Only benches in OpenStreetMap are shown, and there may be more.", { day: day(stats.day) })}</p>
        </details>
      )}
    </fieldset>
  );
}

/** Draws on the map and listens for taps. It shows nothing itself. */
export function AccessLayer({ map, access, active }: { map: MapLibre; access: Access; active: boolean }) {
  const { view, net, pace, easyOnly, start, answer, setAnswer, setNowhere } = access;
  const on = active && net !== null;

  useEffect(() => {
    drawAccess(map, on ? { view, net, pace, easyOnly, start, answer } : null);
    if (on) colourWays(map, { view, net, pace, easyOnly, start, answer } satisfies Drawing);
  // The answer has its own effect: redrawing thousands of ways for each tap would be slow
  }, [map, on, view, net, pace, easyOnly, start]);

  useEffect(() => {
    // A tap has zoomed a phone in. Times from there are about the whole park again
    if (on && start && window.innerWidth <= 760) map.fitBounds(PARK_BOUNDS, { padding: { top: 60, left: 8, right: 8, bottom: 250 }, duration: 700 });
  }, [map, on, start]);

  useEffect(() => {
    if (!on) return;
    drawRoute(map, answer);
    if (!answer || window.innerWidth > 760) return;
    // On a phone the panel covers the lower half, so the walk moves into the upper one
    const line = answer.entrance?.route ?? [answer.stand.at];
    const [lngs, lats] = [line.map((p) => p[0]), line.map((p) => p[1])];
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: { top: 40, left: 40, right: 60, bottom: 0.4 * map.getContainer().clientHeight + 30 }, maxZoom: 16, duration: 700 });
  }, [map, on, answer]);

  useEffect(() => {
    if (!on) return;
    const tap = (event: { lngLat: { lng: number; lat: number }; point: { x: number; y: number } }) => {
      if (sightingsAt(map, event.point).length) return;   // the dot on top answers
      const bench = benchUnder(map, net, event.point);
      const stand = bench ? { at: bench.at, edge: bench.edge, along: bench.along, off: bench.off } : standAt(net, [event.lngLat.lng, event.lngLat.lat]);
      setNowhere(!stand);
      setAnswer(stand && ask(net, stand, bench));
    };
    map.on("click", tap);
    map.getCanvas().style.cursor = "crosshair";
    return () => { map.off("click", tap); map.getCanvas().style.cursor = ""; };
  }, [map, on, net, setAnswer, setNowhere]);

  const pin = (on && (answer?.stand ?? (view === "times" ? start : null))) || null;
  useEffect(() => {
    if (!pin) return;
    const element = document.createElement("div");
    element.className = "pivot";
    const marker = new Marker({ element }).setLngLat(pin.at).addTo(map);
    return () => { marker.remove(); };
  }, [map, pin]);
  return null;
}

export function AccessBar({ access }: { access: Access }) {
  const { view, net, pace, easyOnly, start } = access;
  const stats = net?.stats;
  const limits = bandsFor(start !== null);
  const bands = [...limits.map((m, i) => t("{from} to {to}", { from: i ? limits[i - 1] : 0, to: m })), t("Over {n} min", { n: limits.at(-1) })];
  return (
    <section className="climatebar float" aria-label={t(VIEWS[view])}>
      <header>
        <h2>{t(VIEWS[view])}</h2>
        <button id="close-access" className="iconic" aria-label={t("Close")} onClick={() => access.choose("off")}><Icon name="close" /></button>
      </header>
      {!stats && <p className="note" role="status">{access.failed ? t("The network of ways could not be loaded. Close this and try again.") : t("Loading the ways…")}</p>}
      {stats && view === "times" && (
        <>
          <div className="row access-row">
            <Switch legend={t("Pace")} name="pace" value={pace} onChange={access.setPace} options={{ usual: PACES.usual.label, slow: PACES.slow.label }} />
            <label className="layer"><input type="checkbox" id="easy-only" checked={easyOnly} onChange={() => access.setEasyOnly(!easyOnly)} />{t("Only paved, gentle")}</label>
          </div>
          <Key items={[...bands.map((label, i) => ({ label, colour: TIME_COLOURS[i] })), ...(easyOnly ? [{ label: "Not reached this way", colour: NO_WAY }] : [])]} />
          <p className="note">{start
            ? <>{t("Minutes from the place you chose. <button>Back to the entrances</button>", { button: (text) => <button id="from-entrances" className="link" onClick={() => access.setStart(null)}>{text}</button> })}</>
            : <>{t("Minutes from the nearest of {entrances} entrances, the white dots. No way in the park is more than {farthest_m} m from one. Tap the map for a spot.", { entrances: stats.entrances, farthest_m: Math.ceil(stats.farthest_m / 50) * 50 })}</>}{easyOnly && t(" Gentle means up to {slope_limits}% slope and no steps.", { slope_limits: stats.slope_limits[1] })}</p>
          {start && easyOnly && !easy(net!.edges[start.edge]) && <p className="note" role="status"><strong>{t("The place you chose is not on a paved, gentle way, so nothing is reached.")}</strong></p>}
        </>
      )}
      {stats && view === "ways" && (
        <>
          <Key items={stats.classes} />
          <p className="note">{t("Shares of {ways_km} km of ways. {paved_linked_percent}% of the paved ways can be reached from an entrance without leaving paved ways of up to {slope_limits}% slope.", { ways_km: stats.ways_km, paved_linked_percent: stats.paved_linked_percent, slope_limits: stats.slope_limits[1] })}</p>
        </>
      )}
      {stats && view === "benches" && (
        <>
          <Key items={BENCH.map((b, i) => ({ ...b, count: stats.benches[i] }))} />
          <p className="note">{t("Modelled at the full hours from {hot_hours} to {hot_hours2} on {day}, for {benches} mapped benches. Tap a bench for its day.", { hot_hours: hour(stats.hot_hours[0]), hot_hours2: hour(stats.hot_hours[1]), day: day(stats.day), benches: stats.benches.reduce((a, b) => a + b) })}</p>
        </>
      )}
      {access.nowhere && <p className="note" role="status"><strong>{t("There is no mapped way within 60 m of that spot.")}</strong></p>}
    </section>
  );
}

function Key({ items }: { items: { label: string; colour: string; percent?: number; count?: number }[] }) {
  return (
    <ul className="climate-key">
      {items.map((item) => (
        <li key={item.label}><i className="area" style={{ background: item.colour }} />{t(item.label)}{item.percent !== undefined && <b>{t("{n}%", { n: Math.round(item.percent) })}</b>}{item.count !== undefined && <b>{item.count}</b>}</li>
      ))}
    </ul>
  );
}

export function AccessSpot({ access }: { access: Access }) {
  const { answer, net, pace } = access;
  if (!answer || !net) return null;
  const { bench, stand } = answer;
  const { from_hour, hot_hours: [first, last], slope_limits, day: date } = net.stats;
  const walk = (found: { metres: number } | null) => {
    if (!found) return <em>{t("None found")}</em>;
    const minutes = Math.round(found.metres / PACES[pace].speed);
    return `${minutes ? `${minutes} min` : t("Under 1 min")}, ${Math.round(found.metres / 10) * 10} m`;
  };
  return (
    <InfoSheet>
      <header>
        <h2>{bench ? t("Bench") : t("This spot")}<span>{t("Walking at {label}", { label: t(PACES[pace].label) })}</span></h2>
        <button id="close-access-spot" className="iconic" aria-label={t("Close")} onClick={access.close}><Icon name="close" /></button>
      </header>
      {bench && (
        <figure className="shade-day">
          <figcaption>{t("Shade on {date}, modelled", { date: day(date) })}</figcaption>
          <div role="img" aria-label={t("In shade at {n}", { n: [...bench.shaded].flatMap((s, i) => (s === "1" ? [hour(from_hour + i)] : [])).join(", ") || t("no hour") })}>
            {[...bench.shaded].map((s, i) => <i key={i} title={`${hour(from_hour + i)}: ${s === "1" ? t("shade") : t("sun")}`} style={{ background: s === "1" ? BENCH[0].colour : BENCH[2].colour }} />)}
          </div>
          <p><span>{hour(from_hour)}</span><span>{hour(from_hour + bench.shaded.length - 1)}</span></p>
          <p className="climate-key"><span><i className="area" style={{ background: BENCH[0].colour }} />{t(" Shade")}</span><span><i className="area" style={{ background: BENCH[2].colour }} />{t(" Sun")}</span></p>
        </figure>
      )}
      <dl>
        <div><dt>{t("Nearest entrance")}</dt><dd>{walk(answer.entrance)}</dd></div>
        <div><dt>{t("Nearest one by paved ways up to {slope_limits}% slope", { slope_limits: slope_limits[1] })}</dt><dd>{walk(answer.easyEntrance)}</dd></div>
        <div><dt>{bench ? t("Next bench in shade from {first} to {last}", { first: hour(first), last: hour(last) }) : t("Nearest bench in shade from {first} to {last}", { first: hour(first), last: hour(last) })}</dt><dd>{walk(answer.shadedBench)}</dd></div>
        <div><dt>{t("Way here")}</dt><dd>{answer.steps ? t("Steps") : <>{t(SURFACES[answer.surface] ?? "Surface not recorded")}, {answer.slope < 0 ? t("slope not known") : t("{which}% slope", { which: answer.slope < 1 ? t("under 1") : Math.round(answer.slope) })}</>}</dd></div>
      </dl>
      <button id="times-from-here" className="quiet" onClick={() => {
        access.choose("times");
        access.setStart(stand);
      }}>{t("Show times from here")}</button>
      <p className="note">{t("The dark line is the way to the nearest entrance. Distances and slope are calculated. {extra}", { extra: bench && <a href={osmLink(bench.osm_id)} target="_blank" rel="noreferrer">{t("OpenStreetMap record")}</a> })}</p>
    </InfoSheet>
  );
}
