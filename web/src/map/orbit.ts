/**
 * Orbiting as in SketchUp: a drag swings the viewer around a fixed point, the pivot.
 * MapLibre always turns around the middle of the screen, so the pivot is kept in the middle.
 */
import { type Map as MapLibre, Marker } from "maplibre-gl";
import { swing } from "./swing.ts";

/** Switches the map from panning to orbiting. Returns the way back. */
export function startOrbit(map: MapLibre): () => void {
  const surface = map.getCanvasContainer();
  const pointers = new Set<number>();
  let last: { x: number; y: number } | null = null;

  const sign = document.createElement("div");
  sign.className = "pivot";
  const marker = new Marker({ element: sign }).setLngLat(map.getCenter()).addTo(map);
  const follow = () => marker.setLngLat(map.getCenter());

  const down = (event: PointerEvent) => {
    pointers.add(event.pointerId);
    // A second finger zooms, which MapLibre does itself. The right mouse button turns as before.
    last = pointers.size === 1 && event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  };
  const move = (event: PointerEvent) => {
    if (!last || !pointers.has(event.pointerId)) return;
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    last = { x: event.clientX, y: event.clientY };
    if (dx || dy) map.jumpTo(swing({ bearing: map.getBearing(), pitch: map.getPitch() }, dx, dy, map.getMaxPitch()));
  };
  const up = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    last = null;
  };

  map.dragPan.disable();
  map.scrollZoom.disable();   // an enabled handler ignores new options
  map.scrollZoom.enable({ around: "center" });
  map.touchZoomRotate.enable({ around: "center" });
  map.doubleClickZoom.disable();   // it would move the pivot away
  surface.classList.add("orbiting");
  surface.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  map.on("move", follow);
  return () => {
    map.off("move", follow);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    surface.removeEventListener("pointerdown", down);
    surface.classList.remove("orbiting");
    marker.remove();
    map.doubleClickZoom.enable();
    map.touchZoomRotate.enable();
    map.scrollZoom.disable();
    map.scrollZoom.enable();
    map.dragPan.enable();
  };
}
