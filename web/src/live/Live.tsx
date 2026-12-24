/** The parts of the interface that belong to live trains and buses: the switches under "Layers" and the panel for a tap. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { clock } from "../ui/TimeSliders.tsx";
import { type Kinds, type Live, type Moving, Traffic } from "./liveLayer.ts";
import { type Calling, type Product, askRadar } from "./radar.ts";
import { berlinTime } from "./sun.ts";
import { COLOURS, loadTracks, trainLength } from "./trains.ts";

const EVERY = 30_000;   // the service keeps each answer for 30 seconds
const PRODUCTS: Record<Product, { name: string; colour: string }> = {
  suburban: { name: "S-Bahn", colour: COLOURS.suburban }, regional: { name: "Regional trains", colour: COLOURS.regional },
  express: { name: "Long-distance trains", colour: COLOURS.express }, bus: { name: "Buses", colour: "#efc50f" },
};
const time = (at: number | null) => (at === null ? null : clock(berlinTime(new Date(at)).minutes));

export function useLive() {
  const [kinds, setKinds] = useState<Kinds>({ trains: true, buses: true });
  const [traffic, setTraffic] = useState<Traffic | null>(null);
  const [heard, setHeard] = useState<number | null>(null);   // time of the last answer
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const on = kinds.trains || kinds.buses;

  useEffect(() => {
    if (!on || traffic) return;
    loadTracks().then((file) => setTraffic(new Traffic(file)), (problem) => { console.error(problem); setFailed(true); });
  }, [on, traffic]);

  useEffect(() => {
    if (!on || !traffic) return;
    let [current, asked] = [true, 0];
    const ask = () => {
      if (document.hidden || Date.now() - asked < EVERY / 2) return;
      asked = Date.now();
      askRadar().then((vehicles) => {
        if (!current) return;
        traffic.update(vehicles, Date.now());
        setHeard(Date.now());
        setFailed(false);
      }, (problem) => {
        console.warn(problem);
        if (current) setFailed(true);
      });
    };
    ask();
    const timer = setInterval(ask, EVERY);
    document.addEventListener("visibilitychange", ask);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [on, traffic]);

  const choose = useCallback((id: string | null) => setChosen(id), []);
  const running = useMemo((): Live | null => (on && traffic ? { traffic, kinds, chosen } : null), [on, traffic, kinds, chosen]);
  return { kinds, heard, failed, choose, running, toggle(kind: keyof Kinds) { setKinds({ ...kinds, [kind]: !kinds[kind] }); setChosen(null); } };
}
export type LiveTool = ReturnType<typeof useLive>;

/** Everything that moves at this moment, looked up again every second. */
function useMoving(live: Live | null): Moving {
  const [moving, setMoving] = useState<Moving>({ trains: [], buses: [] });
  useEffect(() => {
    if (!live) {
      setMoving({ trains: [], buses: [] });
      return;
    }
    const look = () => setMoving(live.traffic.at(Date.now(), live.kinds));
    look();
    const timer = setInterval(look, 1000);
    return () => clearInterval(timer);
  }, [live]);
  return moving;
}

const Source = () => <>{t("Times and delays: VBB, through <a>transport.rest</a>.", { a: (text) => <a href="https://v6.vbb.transport.rest/" target="_blank" rel="noreferrer">{text}</a> })}</>;

export function LiveChoice({ tool }: { tool: LiveTool }) {
  const { kinds, heard, failed, running, toggle } = tool;
  const { trains, buses } = useMoving(running);
  const near: Calling[] = [...trains.filter(({ vehicle, track, s }) => {
    const half = trainLength(vehicle) / 2;
    return s + half > track.from && s - half < track.to;
  }), ...buses];
  return (
    <fieldset>
      <legend>{t("Live")}</legend>
      <label className="layer"><input type="checkbox" id="trains" checked={kinds.trains} onChange={() => toggle("trains")} />{t("Trains between Zoo and Friedrichstraße")}</label>
      <label className="layer"><input type="checkbox" id="buses" checked={kinds.buses} onChange={() => toggle("buses")} />{t("Buses around the park")}</label>
      {(kinds.trains || kinds.buses) && (
        <>
          {near.length > 0 && (
            <ul className="legend">
              {(Object.keys(PRODUCTS) as Product[]).filter((product) => (product === "bus" ? kinds.buses : kinds.trains)).map((product) => (
                <li key={product}><i className="line" style={{ background: PRODUCTS[product].colour }} />{t(PRODUCTS[product].name)}<b>{near.filter(({ vehicle }) => vehicle.product === product).length}</b></li>
              ))}
            </ul>
          )}
          <p className="note" role="status">
            {heard === null ? (failed ? t("The live service can't be reached now. The map keeps trying.") : t("Asking for trains and buses…"))
              : t("{which}Last news {heard}.{which2}", { which: near.length ? "" : t("Nothing runs here now. "), heard: time(heard), which2: failed ? t(" The service does not answer now, the map keeps trying.") : "" })}
          </p>
          <p className="note"><strong>{t("Positions are estimated")}</strong>{t(" from departure times and reported delays. Nobody publishes measured ones. They always follow the real time, also when you preview another hour. {source}", { source: <Source /> })}</p>
        </>
      )}
    </fieldset>
  );
}

const late = (seconds: number | null) => {
  if (seconds === null) return <em>{t("No live report, timetable only")}</em>;
  const minutes = Math.round(seconds / 60);
  return minutes > 0 ? t("{minutes} min late", { minutes }) : minutes < 0 ? t("{minutes} min early", { minutes: -minutes }) : t("On time");
};

export function VehicleInfo({ live, onClose }: { live: Live & { chosen: string }; onClose: () => void }) {
  const { trains, buses } = useMoving(live);
  const one: Calling | undefined = [...trains, ...buses].find(({ vehicle }) => vehicle.id === live.chosen);
  const { vehicle, standing, next } = one ?? {};
  const bus = vehicle?.product === "bus";
  const nextTime = next && time(next.arrival ?? next.departure);
  return (
    <aside className="info" aria-label={t("Train or bus")}>
      <header>
        <h2>{vehicle ? <>{bus && t("Bus ")}{vehicle.line.replace(/^Train\b/, (word) => t(word))}{vehicle.towards && t(" to {towards}", { towards: vehicle.towards })}<span>{vehicle.operator ?? t(PRODUCTS[vehicle.product].name)}</span></> : t("Out of sight")}</h2>
        <button id="close-vehicle" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {!vehicle ? <p className="note">{t("It has left the area around the park.")}</p> : (
        <>
          <dl>
            {standing && <div><dt>{t("Now at")}</dt><dd>{standing.name}</dd></div>}
            {standing && standing.departure !== null && <div><dt>{t("Leaves")}</dt><dd>{time(standing.departure)}</dd></div>}
            {next && <div><dt>{t("Next stop")}</dt><dd>{next.name}{nextTime && `, ${nextTime}`}</dd></div>}
            <div><dt>{t("Delay")}</dt><dd>{late((next ?? standing)?.delay ?? null)}</dd></div>
          </dl>
          <p className="note">{t("The position is estimated from these times, not measured. Length and look are typical for this kind of {which}. {source}", { which: bus ? t("bus") : t("train"), source: <Source /> })}</p>
        </>
      )}
    </aside>
  );
}
