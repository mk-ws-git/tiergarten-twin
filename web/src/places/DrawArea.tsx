/** Drawing an area on the map, corner by corner. The panel about it is the same as for a pond (PlaceInfo). */
import type { GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { useEffect } from "react";
import { t } from "../i18n/language.ts";
import { Icon } from "../ui/icons.tsx";
import { crosses } from "./area.ts";

export type Corner = [number, number];
const SOURCE = "drawn-area";
const layers = [
  { id: "drawn-fill", type: "fill", source: SOURCE, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#0b57d0", "fill-opacity": 0.14 } },
  { id: "drawn-line", type: "line", source: SOURCE, filter: ["!=", ["geometry-type"], "Point"], paint: { "line-color": "#0b57d0", "line-width": 2.5 } },
  { id: "drawn-corners", type: "circle", source: SOURCE, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#ffffff", "circle-stroke-color": "#0b57d0", "circle-stroke-width": 3 } },
] as unknown as LayerSpecification[];

/** Shows the corners so far. It draws nothing itself. */
export function DrawnCorners({ map, corners }: { map: MapLibre; corners: Corner[] }) {
  useEffect(() => {
    map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    for (const layer of layers) map.addLayer(layer);
    map.doubleClickZoom.disable();   // two quick corners are no wish to zoom
    map.getCanvas().style.cursor = "crosshair";
    return () => {
      if (!map.getSource(SOURCE)) return;   // the map is gone
      for (const { id } of layers) map.removeLayer(id);
      map.removeSource(SOURCE);
      map.doubleClickZoom.enable();
      map.getCanvas().style.cursor = "";
    };
  }, [map]);
  useEffect(() => {
    const shape = corners.length > 2 ? { type: "Polygon" as const, coordinates: [[...corners, corners[0]]] } : { type: "LineString" as const, coordinates: corners };
    map.getSource<GeoJSONSource>(SOURCE)!.setData({ type: "FeatureCollection", features: [
      ...(corners.length > 1 ? [{ type: "Feature" as const, properties: {}, geometry: shape }] : []),
      ...corners.map((at) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: at } })),
    ] });
  }, [map, corners]);
  return null;
}

export function DrawBar({ corners, problem, onChange, onDone, onCancel }: {
  corners: Corner[];
  /** Why the last area could not be read. */
  problem: string | null;
  onChange: (corners: Corner[]) => void; onDone: () => void; onCancel: () => void;
}) {
  const crossed = crosses(corners);
  const left = 3 - corners.length;
  return (
    <section className="climatebar float" aria-label={t("Draw an area")}>
      <header>
        <h2>{t("Draw an area")}</h2>
        <button id="draw-cancel" className="iconic" aria-label={t("Cancel")} onClick={onCancel}><Icon name="close" /></button>
      </header>
      <p className="note" role="status">{problem ?? (crossed ? t("Two sides cross. Undo the last corner and set it elsewhere.")
        : !corners.length ? t("Tap the map at each corner, going round the area.")
        : left > 0 ? t("Tap {which}.", { which: left === 1 ? t("one more corner") : t("{left} more corners", { left }) }) : t("Add more corners, or finish."))}</p>
      <div className="row draw-row">
        <button id="draw-undo" className="quiet" disabled={!corners.length} onClick={() => onChange(corners.slice(0, -1))}>{t("Undo")}</button>
        <button id="draw-done" className="solid" disabled={left > 0 || crossed} onClick={onDone}>{t("Show this area")}</button>
      </div>
    </section>
  );
}
