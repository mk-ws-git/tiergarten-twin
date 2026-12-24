/** The layers of the analyses. */
import { type Map as MapLibre, type ExpressionSpecification, Marker } from "maplibre-gl";
import { useEffect } from "react";
import { benefitColour, tellTrees, treeRadius } from "../analysis/benefits.ts";
import { showClimate } from "../analysis/climate.ts";
import { showDrought } from "../analysis/drought.ts";
import { showHabitats } from "../analysis/habitats.ts";
import { kindColours, kindOrder, kindOutline, kindRadius, showKindAreas } from "../analysis/kinds.ts";
import { showRain } from "../analysis/rain.ts";
import { dotColours, showAreas } from "../analysis/resilience.ts";
import { showRisk } from "../analysis/risk.ts";
import { showPhoto, sinceColours, tellSince } from "../analysis/since1953.ts";
import type { Analyses } from "../analysis/useAnalyses.ts";
import type { Meta } from "../data/data.ts";
import { type TreeColour, treeColour } from "./layers.ts";

/** Puts the chosen analysis on the map. `trees` colours the tree dots while no analysis does. */
export function useAnalysisLayers(map: MapLibre | null, meta: Meta, analyses: Analyses, trees: TreeColour): void {
  const { climate, rain, drought, benefits, habitats, risk } = analyses;
  const { resilience: { rated: resilience }, kinds: { view: kinds }, since: { view: since } } = analyses;

  useEffect(() => {
    if (map) showRain(map, rain.on ? rain.stats : null, rain.on && rain.stats !== null);
  }, [map, rain.on, rain.stats]);

  useEffect(() => {
    if (map) showHabitats(map, habitats.view);
  }, [map, habitats.view]);

  // An analysis of single trees paints the dots. Otherwise they have the colours chosen under "Layers"
  useEffect(() => {
    if (!map) return;
    const shown = benefits.data ? benefits.view : "off";
    if (benefits.data && shown !== "off") tellTrees(map, benefits.data);
    if (since) tellSince(map, since.stats);
    map.setPaintProperty("trees", "circle-color", benefits.data && shown !== "off" ? benefitColour(shown, benefits.data)
      : resilience ? dotColours(resilience.stats) : kinds ? kindColours(kinds) : since ? sinceColours : treeColour[trees] as ExpressionSpecification);
    map.setPaintProperty("trees", "circle-radius", kinds ? kindRadius(kinds) : treeRadius(shown));
    map.setPaintProperty("trees", "circle-stroke-width", kindOutline(kinds));
    map.setLayoutProperty("trees", "circle-sort-key", kinds ? kindOrder(kinds) : undefined);
  }, [map, trees, benefits.view, benefits.data, resilience, kinds, since]);

  useEffect(() => {
    if (map) showRisk(map, risk.view?.mode ?? "off");
  }, [map, risk.view]);

  useEffect(() => {
    if (map) showPhoto(map, since);
  }, [map, since]);

  useEffect(() => {
    if (map) showAreas(map, resilience?.view === "areas");
  }, [map, resilience]);

  useEffect(() => {
    if (map) showKindAreas(map, kinds?.mode === "areas");
  }, [map, kinds]);

  useEffect(() => {
    if (map) showDrought(map, drought.stats, drought.view);
  }, [map, drought.stats, drought.view]);

  useEffect(() => {
    if (!map) return;
    map.getCanvas().style.cursor = "";
    showClimate(map, meta, climate.view, climate.hour);
  }, [map, meta, climate.view, climate.hour]);

  useEffect(() => {
    if (!map || !climate.spot) return;
    const element = document.createElement("div");
    element.className = "pivot";
    const marker = new Marker({ element }).setLngLat(climate.spot.at).addTo(map);
    return () => { marker.remove(); };
  }, [map, climate.spot]);
}
