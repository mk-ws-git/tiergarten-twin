/** The panel for the way from a station or bus stop to a pond, garden or any spot. */
import { useEffect, useMemo, useState } from "react";
import { PACES, type Pace } from "../analysis/access.ts";
import { language, number, t } from "../i18n/language.ts";
import type { PlaceFacts } from "../places/placeFacts.ts";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { Switch } from "../ui/panels.tsx";
import { type Walk, type WalkNet, WISHES, type Wish, endsOf, loadWalks, stopId, stopsBy, walkTo } from "./walks.ts";

const minutes = (metres: number, pace: Pace) => Math.max(1, Math.round(metres / PACES[pace].speed));
const length = (metres: number) => `${number.format(Math.round(metres / 10) * 10)}\u00a0m`;
const hour = (h: number) => `${h}:00`;

interface Props {
  to: PlaceFacts;
  places: PlaceFacts[];
  /** A stop by its id (stopId), or null for the nearest station. */
  from: string | null;
  onFrom: (stop: string) => void;
  onTo: (place: PlaceFacts) => void;
  onRoute: (route: [number, number][] | null) => void;
  /** Back to everything about the place. */
  onBack: () => void;
  onClose: () => void;
}

export function WalkInfo({ to, places, from, onFrom, onTo, onRoute, onBack, onClose }: Props) {
  const [net, setNet] = useState<WalkNet | null>(null);
  const [failed, setFailed] = useState(false);
  const [wish, setWish] = useState<Wish>("short");
  const [pace, setPace] = useState<Pace>("usual");
  useEffect(() => {
    if (net || failed) return;
    loadWalks().then(setNet, (problem) => { console.error(problem); setFailed(true); });
  }, [net, failed]);

  const ends = useMemo(() => net && endsOf(net, to), [net, to]);
  const stops = useMemo(() => (net && ends ? stopsBy(net, ends) : []), [net, ends]);
  const isBus = ({ stop }: (typeof stops)[number]) => stop.kinds[0] === "bus";
  const chosen = stops.find(({ stop }) => stopId(stop) === from) ?? stops.find((found) => !isBus(found)) ?? stops[0];
  const walks = useMemo(() => (net && ends && chosen ? Object.fromEntries((Object.keys(WISHES) as Wish[]).map((key) => [key, walkTo(net, chosen.stop, ends, key)])) as Record<Wish, Walk | null> : null), [net, ends, chosen?.stop]);
  const walk = walks?.[wish];
  useEffect(() => onRoute(walk?.route ?? null), [walk, onRoute]);
  useEffect(() => () => onRoute(null), [onRoute]);

  const option = ({ stop, metres }: (typeof stops)[number]) => <option key={stopId(stop)} value={stopId(stop)}>{t("{name}, {metres} min", { name: stop.name, metres: minutes(metres, pace) })}</option>;
  const same = walk && walks && wish !== "short" && walks.short && Math.abs(walk.metres - walks.short.metres) < 5;
  return (
    <InfoSheet className="place">
      <header>
        <h2>{t("Walk to {which}", { which: to.kind === "spot" ? t("this spot") : to.kind === "area" ? t("your area") : t(to.name) })}<span><button id="walk-back" className="link" onClick={onBack}>{t("Back to everything here")}</button></span></h2>
        <button id="close-way" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {!net && (failed ? <p className="note" role="alert">{t("The ways could not be loaded. <button>Try again</button>", { button: (text) => <button className="link" onClick={() => setFailed(false)}>{text}</button> })}</p> : <p className="note" role="status">{t("Loading the ways…")}</p>)}
      {chosen && (
        <>
          <p className="way-ends">
            <label>{t("From")}<select id="way-from" value={stopId(chosen.stop)} onChange={(e) => onFrom(e.target.value)}>
              <optgroup label={t("S-Bahn and U-Bahn stations")}>{stops.filter((found) => !isBus(found)).map(option)}</optgroup>
              <optgroup label={t("Bus stops")}>{stops.filter(isBus).map(option)}</optgroup>
            </select></label>
            <label>{language() === "de" ? "Nach" : "To"}<select id="way-to" value={to.id} onChange={(e) => onTo(places.find((place) => place.id === e.target.value)!)}>
              {!places.includes(to) && <option value={to.id}>{t(to.name)}</option>}
              {places.map((place) => <option key={place.id} value={place.id}>{t(place.name)}</option>)}
            </select></label>
          </p>
          <div className="place-tiles" role="group" aria-label={t("Kind of walk")}>
            {(Object.entries(WISHES) as [Wish, string][]).map(([key, label]) => (
              <button key={key} id={`way-${key}`} aria-pressed={wish === key} onClick={() => setWish(key)}>
                <b>{walks?.[key] ? t("{n} min", { n: minutes(walks[key].metres, pace) }) : "–"}</b><span>{t(label)}{walks?.[key] && `, ${length(walks[key].metres)}`}</span>
              </button>
            ))}
          </div>
          {!walk && <p>{t("No mapped way leads there.")}</p>}
          {walk && (
            <>
              {same && <p>{t("The shortest walk is also the {wishes} one.", { wishes: t(WISHES[wish].toLowerCase()) })}</p>}
              <dl>
                <div><dt>{t("In shade on a clear 21 June, {hot_hours} to {hot_hours2}, inside the park (modelled)", { hot_hours: hour(net!.hot_hours[0]), hot_hours2: hour(net!.hot_hours[1]) })}</dt><dd>{walk.shaded === null || walk.park_m < 20 ? <em>{t("Not known")}</em> : t("{n}%", { n: Math.round(walk.shaded) })}</dd></div>
                <div><dt>{t("Paved, up to {slope_limits}% slope", { slope_limits: net!.slope_limits[0] })}</dt><dd>{t("{n}%", { n: Math.round(walk.easy) })}</dd></div>
                <div><dt>{t("Slope or surface not known")}</dt><dd>{t("{n}%", { n: Math.round(walk.unclear) })}</dd></div>
                <div><dt>{t("Steps on the way")}</dt><dd>{walk.steps ? t("Yes") : t("None mapped")}</dd></div>
              </dl>
            </>
          )}
          <Switch legend={t("Pace")} name="way-pace" value={pace} onChange={setPace} options={{ usual: t(PACES.usual.label), slow: t(PACES.slow.label) }} />
          <p className="note">{t("A guide, not a statement that a way is accessible. The walk begins at the mapped middle of the station or stop, not at an exit, and ends at {which}. Waiting at lights is not counted. Shade is known only inside the park, slopes only there and just around it. \"Gentle\" avoids steps and prefers paved, level ways. \"Shaded\" takes up to three metres of shade for one of sun.", { which: to.kind === "spot" ? t("the nearest mapped way") : t("the edge") })}</p>
          <p className="note">{t("Ways and stops: OpenStreetMap. Slope: Berlin terrain model.")}</p>
        </>
      )}
    </InfoSheet>
  );
}
