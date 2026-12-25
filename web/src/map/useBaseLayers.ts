/** The layers of the map that are not part of an analysis. */
import type { Map as MapLibre, ExpressionSpecification } from "maplibre-gl";
import { useEffect } from "react";
import { type Meta, dataUrl } from "../data/data.ts";
import { fill } from "./createMap.ts";
import { type LayerId, ON_DEMAND, OVERLAYS, type OverlayId, THEME_LAYERS, surfaceColour } from "./layers.ts";
import type { Background } from "./MapView.tsx";

/** A colour on the way from one to another, `share` from 0 to 1. */
function mixed(from: string, to: string, share: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(part(from, i) + share * (part(to, i) - part(from, i)))).join(",")})`;
}

/** Shows what is chosen under "Layers", and paints the ground for the flat map or for the 3D scene. `white` is how much of it lies under snow, 0 to 1. */
export function useBaseLayers(map: MapLibre | null, { meta, visible, background, bySurface, overlays, wants3d, white }: {
  meta: Meta; visible: Record<LayerId, boolean>; background: Background; bySurface: boolean; overlays: Record<OverlayId, boolean>; wants3d: boolean; white: number;
}): void {
  useEffect(() => {
    if (!map) return;
    for (const { id } of THEME_LAYERS) map.setLayoutProperty(id, "visibility", visible[id] ? "visible" : "none");
  }, [map, visible]);

  useEffect(() => {
    if (!map) return;
    if (background === "aerial" && !map.getLayer("aerial_0.jpg")) {
      for (const { file, corners } of meta.rasters.aerial) {   // 5 MB, so only when asked for
        map.addSource(file, { type: "image", url: dataUrl(file), coordinates: corners });
        map.addLayer({ id: file, type: "raster", source: file, paint: { "raster-fade-duration": 0 } }, "satellite");
      }
    }
    for (const { file } of meta.rasters.aerial) {
      if (map.getLayer(file)) map.setLayoutProperty(file, "visibility", background === "aerial" ? "visible" : "none");
    }
    if (background === "satellite") fill(map, "satellite");
    map.setLayoutProperty("satellite", "visibility", background === "satellite" ? "visible" : "none");
    const [park, vegetation, water] = { drawn: [1, 0.92, 1], satellite: [0, 0.3, 0.5], aerial: [0, 0, 0] }[background];
    map.setPaintProperty("park", "fill-opacity", park);
    map.setPaintProperty("vegetation", "fill-opacity", vegetation);
    map.setPaintProperty("water", "fill-opacity", water);
  }, [map, meta, background]);

  useEffect(() => {
    if (!map) return;
    const painted = wants3d && background === "drawn";
    // Sand colour between the painted lawns. Feet and wheels keep paths and roads greyer than the snow around them
    const plain = painted ? mixed("#cfc2a4", "#d9d9d8", white) : "#fffdf6";
    map.setPaintProperty("ground", "background-color", painted ? mixed("#cbc8b8", "#f1f4f8", white) : "#ebe7dc");
    map.setPaintProperty("context_green", "fill-color", painted ? mixed("#93a266", "#e9edf0", white) : "#dde2c9");
    map.setPaintProperty("context_roads", "line-color", painted ? mixed("#aeaca6", "#cfd1d4", white) : "#fbf9f3");
    map.setPaintProperty("paths", "line-color", bySurface ? (surfaceColour as unknown as ExpressionSpecification) : plain);
    map.setPaintProperty("paths", "line-width",
      ["interpolate", ["exponential", 1.6], ["zoom"], 13, bySurface ? 2 : 0.9, 18, 9]);
  }, [map, bySurface, wants3d, background, white]);

  useEffect(() => {
    if (!map) return;
    for (const { id } of OVERLAYS) {
      if (overlays[id] && id in ON_DEMAND) fill(map, id as keyof typeof ON_DEMAND);
      map.setLayoutProperty(id, "visibility", overlays[id] ? "visible" : "none");
    }
  }, [map, overlays]);
}
