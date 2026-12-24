import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { dataUrl, load } from "../data/data.ts";
import { t } from "../i18n/language.ts";
import { type HistoryData, type Look, type Period, type Size, limit, pan, start, zoom } from "../map/look.ts";
import { lookOf } from "../places/placeFacts.ts";
import { Icon } from "../ui/icons.tsx";
import { PastSwitch } from "./PhotoView.tsx";
import "./history.css";

const PATHS = "#e4572e";
const WATER = "#1f7bff";

async function picture(id: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = dataUrl(`history/${id}.jpg`);
  await image.decode();
  return image;
}

/** Where and with which year the comparison opens. Without it, the whole park and the newest old photo. */
export interface PastStart { year: number; look: [x: number, y: number, width: number] }

/** Lays an old plan or photo over today's aerial photo. One plain canvas, redrawn only when something changes. */
export function History({ at, onGround, onClose }: { at: PastStart | null; onGround: () => void; onClose: () => void }) {
  const [data, setData] = useState<HistoryData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    load<HistoryData>("history/history.json").then(setData, () => setFailed(true));
  }, []);
  useEffect(() => {
    const close = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <section className="history" role="dialog" aria-modal="true" aria-label={t("The park through time")}>
      <header>
        <h2>{t("The park through time")}</h2>
        <PastSwitch onGround={onGround} />
        <button id="close-history" className="quiet" autoFocus onClick={onClose}>{t("Back to the map")}</button>
      </header>
      {data ? <Compare data={data} at={at} /> : <p className="message">{failed ? t("The old maps could not be loaded.") : t("Loading the old maps…")}</p>}
    </section>
  );
}

function Compare({ data, at }: { data: HistoryData; at: PastStart | null }) {
  const today = data.periods.at(-1)!;
  const old = data.periods.slice(0, -1);
  const [period, setPeriod] = useState<Period>(() => old.find((p) => p.id === `y${at?.year}`) ?? old.at(-1)!);
  const [shown, setShown] = useState<{ period: Period; image: HTMLImageElement } | null>(null);
  const [now, setNow] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [split, setSplit] = useState(0.5);
  const [lines, setLines] = useState(false);
  const [screen, setScreen] = useState<Size | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drawn = useMemo(() => ({ paths: new Path2D(data.today.paths), water: new Path2D(data.today.water) }), [data]);

  useEffect(() => { picture(today.id).then(setNow, () => setFailed(true)); }, [today]);
  useEffect(() => {
    let wanted = true;   // a slow picture must not replace one chosen later
    setFailed(false);
    picture(period.id).then((image) => { if (wanted) setShown({ period, image }); }, () => { if (wanted) setFailed(true); });
    return () => { wanted = false; };
  }, [period]);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const size = { width: entry.contentRect.width, height: entry.contentRect.height };
      setScreen(size);
      setLook((look) => look ? limit(look, size, data.size_m) : at ? limit(lookOf(at.look, size), size, data.size_m) : start(size, data.size_m));
    });
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, [data, at]);

  useEffect(() => {
    const element = canvas.current!;
    const wheel = (e: WheelEvent) => {   // React's own wheel handler cannot stop the page from zooming
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), { x: e.offsetX, y: e.offsetY });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  });

  useEffect(() => {
    if (!screen || !look) return;
    const frame = requestAnimationFrame(() => {
      const element = canvas.current;
      if (!element) return;   // the page was closed before this frame
      const dense = Math.min(devicePixelRatio, 2);
      const [width, height] = [Math.round(screen.width * dense), Math.round(screen.height * dense)];
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
      const pen = element.getContext("2d")!;
      const k = look.scale * dense;
      const place = () => pen.setTransform(k, 0, 0, k, width / 2 - look.x * k, height / 2 - look.y * k);
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, width, height);
      const half = (from: number, to: number, draw: () => void) => {
        pen.save();
        pen.beginPath();
        pen.rect(from, 0, to - from, height);
        pen.clip();
        place();
        draw();
        pen.restore();
      };
      const edge = Math.round(split * width);
      if (now) half(edge, width, () => pen.drawImage(now, 0, 0, ...data.size_m));
      if (shown) half(0, edge, () => {
        pen.drawImage(shown.image, 0, 0, ...data.size_m);
        if (!lines) return;
        pen.lineWidth = 1.5 * dense / k;
        pen.strokeStyle = PATHS;
        pen.stroke(drawn.paths);
        pen.lineWidth = 2 * dense / k;
        pen.strokeStyle = WATER;
        pen.stroke(drawn.water);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [screen, look, split, shown, now, lines, data, drawn]);

  function zoomBy(factor: number, at?: { x: number; y: number }) {
    if (screen) setLook((look) => look && limit(zoom(look, factor, at ?? { x: screen.width / 2, y: screen.height / 2 }, screen), screen, data.size_m));
  }

  function spot(e: PointerEvent) {
    const box = stage.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  function press(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, spot(e));
  }

  function move(e: PointerEvent) {
    const all = fingers.current;
    const before = all.get(e.pointerId);
    if (!before || !screen || all.size > 2) return;
    const after = spot(e);
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, after);
    const share = other ? 0.5 : 1;   // with two fingers the picture follows the point between them
    const [dx, dy] = [(after.x - before.x) * share, (after.y - before.y) * share];
    setLook((look) => {
      if (!look) return look;
      let next = pan(look, dx, dy);
      if (other) {
        const apart = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
        next = zoom(next, apart(after) / apart(before), { x: (after.x + other.x) / 2, y: (after.y + other.y) / 2 }, screen);
      }
      return limit(next, screen, data.size_m);
    });
  }

  const lift = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };

  const slide = (to: number) => setSplit(Math.min(1, Math.max(0, to)));

  function slideKey(e: KeyboardEvent) {
    const to = { ArrowLeft: split - 0.05, ArrowRight: split + 0.05, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    slide(to);
  }

  const loading = !failed && (!now || shown?.period !== period);

  return (
    <>
      <div className="stage" ref={stage}>
        <canvas ref={canvas} role="img" aria-label={t("{title}, {label}, next to the park in {label2}", { title: t(period.title), label: t(period.label), label2: t(today.label) })}
          onPointerDown={press} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} />
        <div className="divider" id="history-divider" role="slider" tabIndex={0} aria-label={t("Show more of {label} or of {label2}", { label: t(period.label), label2: t(today.label) })}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)} style={{ left: `${split * 100}%` }}
          onKeyDown={slideKey} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => { if (screen && e.currentTarget.hasPointerCapture(e.pointerId)) slide(spot(e).x / screen.width); }}>
          <b className="before">{shown && t(shown.period.label)}</b><b className="after">{t(today.label)}</b><span aria-hidden="true" />
        </div>
        <div className="zoom">
          <button id="history-in" aria-label={t("Zoom in")} onClick={() => zoomBy(1.5)}><Icon name="plus" /></button>
          <button id="history-out" aria-label={t("Zoom out")} onClick={() => zoomBy(1 / 1.5)}><Icon name="minus" /></button>
        </div>
        {(loading || failed) && <p className="state" role="status">{failed ? t("This picture could not be loaded.") : t("Loading {label}…", { label: t(period.label) })}</p>}
      </div>

      <footer>
        <fieldset className="switch">
          <legend>{t("Compare today with")}</legend>
          {old.map((p) => (
            <label key={p.id}><input type="radio" id={`history-${p.id}`} name="period" checked={p === period} onChange={() => { setPeriod(p); setSplit(p.split ?? 0.5); }} /><span>{t(p.label)}</span></label>
          ))}
        </fieldset>
        <div className="about">
          <div>
            <h3>{t(period.title)}</h3>
            <p>{t(period.note)} {period.fact_source && <a href={period.fact_source} target="_blank" rel="noreferrer">{t("Wikipedia")}</a>}</p>
          </div>
          <div>
            <label className="layer">
              <input type="checkbox" id="history-lines" checked={lines} onChange={() => setLines(!lines)} />
              {t("Draw today’s {mark} paths and {mark2} water on it", { mark: <i className="line" style={{ background: PATHS }} />, mark2: <i className="line" style={{ background: WATER }} /> })}
            </label>
            <p className="note">
              {t("{kind}. {extra}<a>{credit}</a>. {licence}. Right side: {credit2}.", { kind: t(period.kind), extra: period.accuracy && <>{t("Its position is typically {typical_m} m off, at worst {worst_m} m, checked at {points} places. ", { typical_m: period.accuracy.typical_m, worst_m: period.accuracy.worst_m, points: period.accuracy.points })}</>, a: (text) => <a href={period.source} target="_blank" rel="noreferrer">{text}</a>, credit: t(period.credit), licence: t(period.licence), credit2: t(today.credit) })}
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
