import type { Map as MapLibre } from "maplibre-gl";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { t } from "../i18n/language.ts";
import { Icon, Needle } from "../ui/icons.tsx";
import type { View } from "./MapView.tsx";

/** Zoom, compass, tilt and orbit. The compass opens the buttons for turning and tilting. */
export function ViewControls({ map, view, orbit, onOrbit }: {
  map: MapLibre; view: View; orbit: boolean; onOrbit: (on: boolean) => void;
}) {
  const [{ bearing, pitch }, setCamera] = useState({ bearing: map.getBearing(), pitch: map.getPitch() });
  const [open, setOpen] = useState(false);
  const drag = useRef<{ angle: number; bearing: number; moved: boolean } | null>(null);

  useEffect(() => {
    const read = () => setCamera({ bearing: map.getBearing(), pitch: map.getPitch() });
    read();
    map.on("rotate", read);
    map.on("pitch", read);
    return () => { map.off("rotate", read); map.off("pitch", read); };
  }, [map]);

  const turn = (by: number) => map.easeTo({ bearing: map.getBearing() + by, duration: 500 });

  /** Where the pointer is around the middle of the compass, in degrees. */
  const angleOf = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return (Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2) * 180) / Math.PI;
  };

  return (<>
    <div className="camera" role="group" aria-label={t("Camera")}>
      <div className={`dial float${open ? " open" : ""}`}>
        <div className="turning">
          <button aria-label={t("Turn the map left")} title={t("Turn left")} onClick={() => turn(45)}><Icon name="turnLeft" /></button>
          <button className="compass" aria-label={t("Turn north up")} title={t("Drag to turn. Click for north up.")}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { angle: angleOf(e), bearing: map.getBearing(), moved: false }; }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const by = angleOf(e) - drag.current.angle;
              if (Math.abs(by) > 4) drag.current.moved = true;
              if (drag.current.moved) map.jumpTo({ bearing: drag.current.bearing - by });
            }}
            onPointerCancel={() => { drag.current = null; }}
            onClick={() => {
              const moved = drag.current?.moved;
              drag.current = null;
              if (!moved) map.easeTo({ bearing: 0, duration: 600 });
            }}>
            <span style={{ transform: `rotate(${-bearing}deg)` }}>N</span>
            <Needle bearing={bearing} />
          </button>
          <button aria-label={t("Turn the map right")} title={t("Turn right")} onClick={() => turn(-45)}><Icon name="turnRight" /></button>
        </div>
        {view !== "2d" && (
          <label className="tilt">
            <span>{t("From above")}</span><span>{t("Level")}</span>
            <input type="range" id="tilt" aria-label={t("Tilt")} min={0} max={map.getMaxPitch()} step={1} value={Math.round(pitch)}
              aria-valuetext={t("{pitch} degrees", { pitch: Math.round(pitch) })} onChange={(e) => map.jumpTo({ pitch: Number(e.target.value) })} />
          </label>
        )}
        <div className="zooming">
          <button aria-label={t("Zoom out")} title={t("Zoom out")} onClick={() => map.zoomOut()}><Icon name="minus" /></button>
          <button aria-label={t("Zoom in")} title={t("Zoom in")} onClick={() => map.zoomIn()}><Icon name="plus" /></button>
        </div>
      </div>
      {view === "3d" && (
        <button id="orbit" className="float" aria-pressed={orbit} title={t("Drag to swing around one point")} onClick={() => onOrbit(!orbit)}><Icon name="orbit" />{t("Orbit")}</button>
      )}
      <div className="quick float">
        <button aria-label={t("Zoom in")} title={t("Zoom in")} onClick={() => map.zoomIn()}><Icon name="plus" /></button>
        <button aria-label={t("Zoom out")} title={t("Zoom out")} onClick={() => map.zoomOut()}><Icon name="minus" /></button>
        <button id="camera-more" aria-label={t("Turn, tilt and zoom")} title={t("Turn, tilt and zoom")} aria-expanded={open} onClick={() => setOpen(!open)}><Needle bearing={bearing} /></button>
      </div>
    </div>
    {view === "3d" && orbit && <p className="hint float" role="status">{t("Drag to orbit. Tap anything to turn around it.")}</p>}
  </>);
}
