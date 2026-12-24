import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { type Chart, drawChart, type Frame, fromFrame, toFrame } from "./chart.ts";
import type { Spot } from "./walk.ts";
import "./keymap.css";

const CLOSE = 2.4;    // metres per point on the small map
const WHOLE = 4;      // the large map shows the whole park, but never smaller than this: a phone scrolls it sideways
const MARGIN = 60;    // metres around the park

interface Props { chart: Chart; at: Spot; heading: number; place: string }

/** The walker: a dot with a beam in the direction of view. North is always up. */
const Walker = ({ spot: [u, v], heading }: { spot: Spot; heading: number }) => (
  <svg className="walker" width="64" height="64" viewBox="-32 -32 64 64" style={{ left: u, top: v }} aria-hidden="true">
    <g transform={`rotate(${heading})`}>
      <path d="M0 0L-15 -26A30 30 0 0 1 15 -26Z" fill="#0b57d0" opacity=".32" />
      <path d="M0 -12L5 -4H-5Z" fill="#0b57d0" />
    </g>
    <circle r="6" fill="#0b57d0" stroke="#fff" strokeWidth="2" />
  </svg>
);

function Drawing({ chart, frame, names }: { chart: Chart; frame: Frame; names: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height, metres } = frame;
  useLayoutEffect(() => {
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    const element = canvas.current!;
    const size = [Math.round(width * sharp), Math.round(height * sharp)];
    if (element.width !== size[0]) element.width = size[0];
    if (element.height !== size[1]) element.height = size[1];
    drawChart(element.getContext("2d")!, chart, { x, y, width, height, metres }, sharp, names);
  }, [chart, x, y, width, height, metres, names]);
  return <canvas ref={canvas} style={{ width, height }} aria-hidden="true" />;
}

/** A small map around the walker. It opens the whole park. */
export function KeyMap({ chart, at, heading, place, onOpen }: Props & { onOpen: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState<Spot>([118, 118]);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => setSize([button.current!.clientWidth, button.current!.clientHeight]));
    watch.observe(button.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <button ref={button} id="key-map" className="float" onClick={onOpen} aria-label={t("Key map: {place}. Open the whole park", { place })} title={t("Open the whole park")}>
      <Drawing chart={chart} frame={{ x: at[0], y: at[1], width: size[0], height: size[1], metres: CLOSE }} names={false} />
      <Walker spot={[size[0] / 2, size[1] / 2]} heading={heading} />
      <span className="north" aria-hidden="true">N</span>
    </button>
  );
}

/** The whole park with names. A tap walks on from there. */
export function ParkMap({ chart, at, heading, place, onGo, onClose }: Props & { onGo: (spot: Spot) => void; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [w, s, e, n] = chart.bounds;
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => setRoom(sheet.current!.clientWidth));
    watch.observe(sheet.current!);
    return () => watch.disconnect();
  }, []);
  const [long, tall] = [e - w + 2 * MARGIN, n - s + 2 * MARGIN];
  const metres = Math.min(WHOLE, long / (room || 1));
  const frame: Frame = { x: (w + e) / 2, y: (s + n) / 2, width: Math.round(long / metres), height: Math.round(tall / metres), metres };
  const spot = toFrame(at, frame);
  const middle = useRef(0);
  middle.current = spot[0];
  useEffect(() => { if (room) sheet.current!.scrollLeft = middle.current - room / 2; }, [room]);
  return (
    <section className="parkmap float" aria-label={t("Map of the whole park")} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
      <header>
        <p><b>{place}</b><span>{t("You are the blue dot. Tap the map to walk on from there.")}</span></p>
        <button className="iconic" autoFocus aria-label={t("Close the map")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <div ref={sheet} className="sheet">
        {room > 0 && (
          <div style={{ width: frame.width, height: frame.height }} onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            onGo(fromFrame([event.clientX - box.left, event.clientY - box.top], frame));
          }}>
            <Drawing chart={chart} frame={frame} names />
            <Walker spot={spot} heading={heading} />
          </div>
        )}
      </div>
    </section>
  );
}
