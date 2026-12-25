import { type Map as MapLibre, Marker, type PaddingOptions, ScaleControl } from "maplibre-gl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessLayer } from "../analysis/Access.tsx";
import { type Spot, spotAt } from "../analysis/climate.ts";
import { type HabitatHit, habitatAt } from "../analysis/habitats.ts";
import { kindAreaAt, treeKindColour } from "../analysis/kinds.ts";
import { hollowAt } from "../analysis/rain.ts";
import { TOLERANCE, areaAt, toleranceOf } from "../analysis/resilience.ts";
import { riskAt } from "../analysis/risk.ts";
import type { Analyses } from "../analysis/useAnalyses.ts";
import type { Meta, Selection } from "../data/data.ts";
import type { OldPhoto, PhotosFile } from "../history/photos.ts";
import { PhotoView } from "../history/PhotoView.tsx";
import { t } from "../i18n/language.ts";
import { type Live, runLive, vehicleAt } from "../live/liveLayer.ts";
import { type Snow, whiteness } from "../live/snow.ts";
import { type Corner, DrawnCorners } from "../places/DrawArea.tsx";
import { type PlaceFacts, placeAt, showPlace } from "../places/placeFacts.ts";
import { PARK_BOUNDS, type Visit, lookAt, lookAtAll, lookAtSpot, overview, sheetLift } from "../places/places.ts";
import type { Hit, Light, ParkScene } from "../scene/scene.ts";
import { css, skyColours } from "../scene/sky.ts";
import { type SightingsView, showSightings, sightingsAt } from "../sightings/sightings.ts";
import type { WalkWorld } from "../walk/walk.ts";
import { Walk } from "../walk/Walk.tsx";
import { showWalk } from "../walk/walks.ts";
import { createMap } from "./createMap.ts";
import type { LayerId, OverlayId, TreeColour } from "./layers.ts";
import { startOrbit } from "./orbit.ts";
import { openGroup } from "./pins.ts";
import { useAnalysisLayers } from "./useAnalysisLayers.ts";
import { useBaseLayers } from "./useBaseLayers.ts";
import { ViewControls } from "./ViewControls.tsx";

const CLICK_ORDER: LayerId[] = ["bus_stops", "trees", "furniture", "lamps", "flower_beds", "paths", "water", "vegetation"];

const solidSelection = (hit: Hit): Selection =>
  ({ layer: ({ tree: "trees", building: "buildings_3d", monument: "monuments", bed: "flower_beds", railway: "railway" } as const)[hit.kind], featureId: hit.index, properties: hit.properties });

/** What the open panel hides of the map. A walk also keeps clear of the compass, since both its ends matter. */
const covered = (walk: boolean) => window.innerWidth <= 760
  ? { bottom: document.querySelector<HTMLElement>(".info")?.offsetHeight ?? 0, right: 0 } : { bottom: walk ? 120 : 0, right: 310 };

/** What the header, the menu and an open panel cover of the map. They float on it, and its middle is the middle of the part that stays free. */
function insets(container: HTMLElement): PaddingOptions {
  const [all, free] = [container, container.parentElement!].map((element) => element.getBoundingClientRect());
  // The same above and below: MapLibre draws the horizon as if the middle of the view had not moved up or down
  const ends = Math.max(free.top - all.top, all.bottom - free.bottom);
  return { top: ends, right: all.right - free.right, bottom: ends, left: free.left - all.left };
}

/** The park is almost flat, so 3D heights are stretched. The interface says so. */
export const HEIGHT_FACTOR = 5;

export type View = "2d" | "3d" | "walk" | "terrain";
export type Background = "drawn" | "aerial" | "satellite";
const EVENING = ["dusk", "street-glow", "lamp-glow"];

interface Props {
  meta: Meta;
  visible: Record<LayerId, boolean>;
  background: Background;
  bySurface: boolean;
  overlays: Record<OverlayId, boolean>;
  analyses: Analyses;
  onHabitat: (hit: HabitatHit | null) => void;
  sightings: SightingsView | null;   // null while switched off
  /** The sightings under a tap, newest first. Empty for a tap beside them. */
  onSightings: (found: number[]) => void;
  /** Null while switched off or not loaded. */
  live: Live | null;
  onVehicle: (id: string | null) => void;
  trees: TreeColour;
  /** Ponds and gardens that open a panel. Empty until loaded. */
  ponds: PlaceFacts[];
  /** The open one. */
  place: PlaceFacts | null;
  onPlace: (place: PlaceFacts) => void;
  /** A tap on ground without a record of its own. `ground` is what grows there, if the map knows. */
  onGround: (at: Corner, ground?: string) => void;
  /** The corners of an area being drawn. Null while nobody draws, else each tap adds one. */
  corners: Corner[] | null;
  onCorner: (at: Corner) => void;
  /** The walk from a stop. */
  route: Corner[] | null;
  view: View;
  onSpot: (spot: Spot | null) => void;
  light: Light;
  /** Day of the year in Berlin. */
  day: number;
  snow: Snow;
  selection: Selection | null;
  /** `at` is the tapped point. */
  onSelect: (selection: Selection | null, at?: Corner) => void;
  onView: (view: View) => void;
  /** The last place chosen from the list. */
  visit: Visit | null;
  /** An old photo, shown over the view on foot from the same spot. */
  past: { file: PhotosFile; photo: OldPhoto } | null;
  onPast: (id: string) => void;
  /** Leaves the photo for a walk, for the old plans, or for the view from before. */
  onPastEnd: (to: "walk" | "above" | "back") => void;
  /** Date and time, shown in the bar for walking. */
  clock: ReactNode;
}

/**
 * MapLibre keeps its own state, so React must not re-create the map.
 * One effect builds it; the others only pass on what changed.
 */
export function MapView({ meta, visible, background, bySurface, overlays, analyses, onHabitat, sightings, onSightings, live, onVehicle, trees, view, onSpot, light, day, snow, selection, onSelect, ponds, place, onPlace, onGround, corners, onCorner, route, onView, visit, past, onPast, onPastEnd, clock }: Props) {
  const { access, drought, resilience: { rated: resilience }, kinds: { view: kinds }, risk, since } = analyses;
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [scene, setScene] = useState<ParkScene | null>(null);
  const sceneRef = useRef<ParkScene | null>(null);
  const [world, setWorld] = useState<WalkWorld | null>(null);
  const [start, setStart] = useState<{ at: [number, number]; heading: number } | null>(null);
  const [orbit, setOrbit] = useState(false);
  const orbiting = useRef(false);
  const probing = useRef(false);   // with shade or heat on the map, a tap asks about the spot
  probing.current = analyses.climate.view !== "off";
  const measuring = useRef(false);
  measuring.current = access.on;
  const linking = useRef(false);   // with habitats on the map, a tap asks about a patch or a line
  linking.current = analyses.habitats.view !== null;
  const opened = useRef(place);
  opened.current = place;
  const stayed = useRef<Visit | null>(null);
  const drawing = useRef(false);
  drawing.current = corners !== null;
  const known = useRef(ponds);
  known.current = ponds;
  const [error, setError] = useState<string | null>(null);
  const wants3d = view === "3d" || view === "walk";
  const white = whiteness(snow.depth);

  useEffect(() => {
    let instance: MapLibre;
    try {
      instance = createMap(container.current!, meta);
    } catch {
      setError("This browser could not start WebGL, which the map needs.");
      return;
    }
    instance.setPadding(insets(container.current!));
    instance.fitBounds(PARK_BOUNDS, { padding: 24, duration: 0 });
    instance.addControl(new ScaleControl({ maxWidth: 120 }), "bottom-left");
    instance.on("error", (event) => {
      console.error(event.error);
      setError("Part of the map data could not be loaded. Reload the page to try again.");
    });
    instance.on("style.load", () => setMap(instance));   // "load" would also wait for every file of the flat map

    const featureAt = (point: { x: number; y: number }) => {
      // In 3D the trees are picked in the scene, not by their dots
      const layers = CLICK_ORDER.filter((id) => !(sceneRef.current && id === "trees") && instance.getLayoutProperty(id, "visibility") !== "none");
      const area: [[number, number], [number, number]] = [[point.x - 5, point.y - 5], [point.x + 5, point.y + 5]];
      return instance.queryRenderedFeatures(area, { layers })
        .sort((a, b) => layers.indexOf(a.layer.id as LayerId) - layers.indexOf(b.layer.id as LayerId))[0];
    };
    /** The pond or garden meant by a tap. Close up, single things in a garden go first; no tree stands in a pond.
     *  Zoomed out, a pond is narrower than a finger, so it also counts when it lies right beside the tap. */
    const placeFor = ({ point: { x, y } }: { point: { x: number; y: number } }, hit?: string) => {
      const look = (dx: number, dy: number) => placeAt(known.current, instance.unproject([x + dx, y + dy]).toArray());
      const beside = () => [[-9, 0], [9, 0], [0, -9], [0, 9]].map(([dx, dy]) => look(dx, dy)).find((place) => place?.kind === "pond") ?? null;
      const found = look(0, 0) ?? (instance.getZoom() < 16 ? beside() : null);
      return found?.kind === "garden" && instance.getZoom() >= 16 && hit && ["trees", "furniture", "flower_beds"].includes(hit) ? null : found;
    };
    instance.on("click", (event) => {
      if (orbiting.current) {
        const { x, y } = event.point;
        instance.easeTo({ center: sceneRef.current?.pivotAt(x, y) ?? event.lngLat, duration: 700 });
        return;
      }
      const at: Corner = [event.lngLat.lng, event.lngLat.lat];
      if (drawing.current) return onCorner(at);
      if (openGroup(instance, event.point)) return;
      const seen = sightingsAt(instance, event.point);
      onSightings(seen);
      if (seen.length) {
        // As with habitats: on a phone the dot moves above the panel
        if (sheetLift(instance)) instance.easeTo({ center: event.lngLat, offset: [0, -sheetLift(instance)], duration: 500 });
        return;
      }
      const vehicle = sceneRef.current ? sceneRef.current.pickVehicle(event.point.x, event.point.y) : vehicleAt(instance, event.point);
      onVehicle(vehicle);
      if (vehicle) return;
      if (measuring.current) return;
      if (probing.current) {
        spotAt(at).then((found) => { if (probing.current) onSpot(found); }, (problem) => {
          console.error(problem);
          setError("The values for this spot could not be loaded. Tap again to retry.");
        });
        return;
      }
      if (linking.current) {
        const found = habitatAt(instance, event.point);
        onHabitat(found);
        // On a phone the panel covers the lower half, so the tapped place moves above it
        if (found && sheetLift(instance)) instance.easeTo({ center: event.lngLat, offset: [0, -sheetLift(instance)], duration: 500 });
        return;
      }
      // Dots that somebody switched on lie on top of the scene
      const dot = sceneRef.current && featureAt(event.point);
      const solid = dot && ["furniture", "lamps"].includes(dot.layer.id) ? null : sceneRef.current?.pick(event.point.x, event.point.y);
      if (solid) {
        onSelect(solidSelection(solid), at);
        return;
      }
      const area = areaAt(instance, event.point) ?? kindAreaAt(instance, event.point) ?? riskAt(instance, event.point);
      if (area) {
        onSelect(area);
        return;
      }
      const hit = featureAt(event.point);
      const hollow = hollowAt(instance, event.point);
      // Zoomed out, a finger always touches some path or tree too, so the hollow wins. Close up, single things do
      if (hollow && !(hit && instance.getZoom() >= 16 && ["trees", "furniture", "lamps"].includes(hit.layer.id))) {
        onSelect(hollow, at);
        return;
      }
      const found = placeFor(event, hit?.layer.id);
      if (found) {
        onPlace(found);
        if (sheetLift(instance)) instance.easeTo({ center: event.lngLat, offset: [0, -sheetLift(instance)], duration: 500 });
        return;
      }
      if (hit && hit.layer.id !== "vegetation") onSelect({ layer: hit.layer.id as LayerId, featureId: hit.id as number, properties: hit.properties }, at);
      else onGround(at, hit?.properties.class);
    });
    instance.on("mousemove", (event) => {
      if (orbiting.current || drawing.current) return;
      if (sightingsAt(instance, event.point).length || vehicleAt(instance, event.point)) {
        instance.getCanvas().style.cursor = "pointer";
        return;
      }
      if (measuring.current) {
        instance.getCanvas().style.cursor = "crosshair";
        return;
      }
      if (linking.current) {
        instance.getCanvas().style.cursor = habitatAt(instance, event.point) ? "pointer" : "";
        return;
      }
      instance.getCanvas().style.cursor = probing.current ? "crosshair" : featureAt(event.point) || hollowAt(instance, event.point) || areaAt(instance, event.point) || kindAreaAt(instance, event.point) || riskAt(instance, event.point) || placeAt(known.current, [event.lngLat.lng, event.lngLat.lat]) ? "pointer" : "";
    });
    return () => {
      sceneRef.current = null;
      setScene(null);
      setMap(null);
      instance.remove();
    };
  }, [meta, onSelect, onSpot, onHabitat, onSightings, onVehicle, onPlace, onGround, onCorner]);

  useBaseLayers(map, { meta, visible, background, bySurface, overlays, wants3d, white });
  useAnalysisLayers(map, meta, analyses, trees);

  const surveying = useRef(false);
  surveying.current = analyses.flat;
  const current = useRef(view);
  const lastView = useRef<View | null>(null);
  useEffect(() => {
    if (!map) return;
    const before = lastView.current;
    lastView.current = view;
    if (view === "walk") {
      const { lng, lat } = map.getCenter();
      map.stop();
      map.setTerrain(null);
      setStart({ at: [lng, lat], heading: map.getBearing() });
      return;
    }
    setStart(null);
    if (before === "walk" && view === "3d") return;   // the walk's end sets the camera
    map.setTerrain(view === "terrain" ? { source: "ground", exaggeration: HEIGHT_FACTOR } : null);
    if (view === "2d" && surveying.current && before === "3d") map.fitBounds(PARK_BOUNDS, { pitch: 0, bearing: 0, padding: 12, duration: 900 });
    // Only the first view is a fixed one. After that, a change of view keeps the place someone was looking at
    else if (view === "3d" && !before) map.jumpTo(overview());   // at once, so that only the tiles of this view load
    else if (view === "3d") map.easeTo({ zoom: Math.max(map.getZoom(), 15.2), pitch: 71, duration: 900 });
    else map.easeTo({ pitch: view === "2d" ? 0 : 60, bearing: view === "2d" ? 0 : -18, duration: 900 });
  }, [map, view]);

  current.current = view;
  // Its bar covers the lower edge, so the park moves up when the layer opens. Must run after the change of view above
  const droughtOpen = drought.view !== "off" && drought.stats !== null;
  useEffect(() => {
    if (!map || !droughtOpen) return;
    const bar = document.querySelector<HTMLElement>(".droughtbar")?.offsetHeight ?? 220;
    const flat = current.current === "2d";
    map.fitBounds(PARK_BOUNDS, { pitch: flat ? 0 : map.getPitch(), bearing: flat ? 0 : map.getBearing(), padding: { top: 16, left: 12, right: 12, bottom: bar + 24 }, duration: 900 });
  }, [map, droughtOpen]);
  // The same for the analyses of trees, but in 3D the camera stays where it is
  const treesOpen = kinds ? "kinds" : risk.view ? "risk" : since.view ? "since" : null;
  useEffect(() => {
    if (!map || !treesOpen || current.current !== "2d") return;
    if (visit?.stay && stayed.current !== visit) {   // asked for around one place, which is in view already
      stayed.current = visit;
      return;
    }
    const bar = window.innerWidth <= 760 ? document.querySelector<HTMLElement>(".climatebar")?.offsetHeight ?? 220 : 0;
    map.fitBounds(PARK_BOUNDS, { pitch: 0, bearing: 0, padding: { top: 16, left: 12, right: 12, bottom: bar + 24 }, duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens, not at each visit
  }, [map, treesOpen]);

  useEffect(() => {
    if (!map || !visit || current.current === "walk") return;
    if (visit.spot) lookAtSpot(map, visit.spot, current.current);
    else if (visit.all) lookAtAll(map, visit.all, current.current, opened.current ? covered(!visit.place) : undefined);
    else lookAt(map, visit.place, current.current === "3d");
  }, [map, visit]);

  // Opening a panel moves the middle of the free part, but never cuts a flight short
  useEffect(() => {
    if (!map) return;
    const fit = () => {
      const [now, next] = [map.getPadding(), insets(container.current!)];
      if ((["top", "right", "bottom", "left"] as const).some((side) => Math.abs((now[side] ?? 0) - next[side]!) > 1)) map.easeTo({ padding: next, duration: 300 });
    };
    const watch = new ResizeObserver(() => { if (map.isMoving()) map.once("moveend", fit); else fit(); });
    watch.observe(container.current!.parentElement!);
    return () => { watch.disconnect(); map.off("moveend", fit); };
  }, [map]);

  // The name of what someone searched for stands at the place until the next tap on the map
  const onFoot = view === "walk";
  useEffect(() => {
    if (!map || onFoot || !visit?.name || !visit.place) return;   // on foot the map below stands still, and so would the sign
    const element = document.createElement("div");
    element.className = "found";
    element.textContent = t(visit.name);
    const sign = new Marker({ element, anchor: "bottom", offset: [0, -6] }).setLngLat(visit.place.target).addTo(map);
    const remove = () => { sign.remove(); };
    map.once("click", remove);
    return () => { map.off("click", remove); remove(); };
  }, [map, visit, onFoot]);

  // The 3D scene is large, so it loads the first time someone opens the 3D view
  useEffect(() => {
    if (!wants3d || scene) return;   // it does not wait for the map, so that both load side by side
    let current = true;
    import("../scene/scene.ts").then(async ({ ParkScene }) => {
      const next = new ParkScene();
      await next.prepare();
      if (current) setScene(next);
    }).catch((problem) => {
      console.error(problem);
      if (current) setError("The 3D scene could not be loaded. Reload the page to try again.");
    });
    return () => { current = false; };
  }, [scene, wants3d]);

  useEffect(() => {
    if (!map || !scene || !wants3d) return;
    map.addLayer(scene);
    for (const { layer, before } of scene.grounds) map.addLayer(layer, before);
    sceneRef.current = scene;
    for (const id of ["trees", "bus_stops"]) {
      map.setPaintProperty(id, "circle-opacity", 0);
      map.setPaintProperty(id, "circle-stroke-opacity", 0);
    }
    for (const id of EVENING) map.setLayoutProperty(id, "visibility", "visible");
    return () => {
      sceneRef.current = null;
      if (!map.getLayer("scene")) return;
      for (const { layer } of scene.grounds) map.removeLayer(layer.id);
      map.removeLayer("scene");
      for (const id of ["trees", "bus_stops"]) {
        map.setPaintProperty(id, "circle-opacity", 1);
        map.setPaintProperty(id, "circle-stroke-opacity", 1);
      }
      for (const id of EVENING) map.setLayoutProperty(id, "visibility", "none");
    };
  }, [map, scene, wants3d]);

  useEffect(() => {
    if (map && live && (scene || !wants3d)) return runLive(map, wants3d ? scene : null, live);
  }, [map, scene, wants3d, live]);

  // Both after the effect above, because the 3D scene would otherwise lie on top of the outline and the dots
  useEffect(() => {
    if (map) showPlace(map, place);
  }, [map, place, scene, wants3d]);
  useEffect(() => {
    if (map) showWalk(map, route);
  }, [map, route, place, scene, wants3d]);
  useEffect(() => {
    if (map) showSightings(map, sightings);
  }, [map, sightings, place, scene, wants3d]);

  useEffect(() => {
    if (!map || !scene || !wants3d) return;
    const { elevation, cloud } = light;
    const night = 1 - Math.min(1, Math.max(0, (elevation + 5) / 8));
    const { day, low, top, horizon, film } = skyColours(light);
    scene.setLight(light);
    map.setPaintProperty("dusk", "background-opacity", 0.12 * cloud + 0.14 * low * day + 0.74 * (1 - day));
    map.setPaintProperty("street-glow", "line-opacity", 0.4 * night);
    map.setPaintProperty("lamp-glow", "circle-opacity", 0.75 * night);
    map.setPaintProperty("dusk", "background-color", css(film));
    map.setSky({ "sky-color": css(top), "horizon-color": css(horizon), "sky-horizon-blend": 0.8, "atmosphere-blend": 0 });
  }, [map, scene, wants3d, light]);

  useEffect(() => {
    if (!scene || view !== "walk" || world) return;
    let current = true;
    scene.prepareWalk().then((next) => { if (current) setWorld(next); }, (problem) => {
      console.error(problem);
      if (current) setError("The ground for walking could not be loaded. Reload the page to try again.");
    });
    return () => { current = false; };
  }, [scene, view, world]);

  useEffect(() => {
    if (!map || !orbit || view !== "3d") return;
    orbiting.current = true;
    map.getCanvas().style.cursor = "";
    const stop = startOrbit(map);
    return () => {
      orbiting.current = false;
      if (map.getLayer("trees")) stop();   // a removed map has cleaned up after itself
    };
  }, [map, orbit, view]);

  useEffect(() => scene?.setDay(day), [scene, day]);

  useEffect(() => scene?.setFlowers(visible.flower_beds), [scene, visible.flower_beds]);

  useEffect(() => scene?.setBusStops(visible.bus_stops), [scene, visible.bus_stops]);

  useEffect(() => scene?.setSnow(white, snow.crowns), [scene, white, snow.crowns]);

  useEffect(() => scene?.setCover(background === "drawn", visible.vegetation, visible.water), [scene, background, visible.vegetation, visible.water]);

  useEffect(() => {
    scene?.setTrees(visible.trees, trees, resilience ? (tree) => TOLERANCE[toleranceOf(resilience.stats, tree.species)].colour
      : kinds && ((tree) => treeKindColour(kinds, tree)));
  }, [scene, visible.trees, trees, resilience, kinds]);

  useEffect(() => {
    const kind = selection?.layer === "trees" ? "tree" : selection?.layer === "buildings_3d" ? "building" : selection?.layer === "monuments" ? "monument" : selection?.layer === "railway" ? "railway" : null;
    scene?.choose(kind && selection ? { kind, index: selection.featureId, properties: selection.properties } : null);
  }, [scene, selection]);

  useEffect(() => {
    if (!map || !selection || selection.layer === "buildings_3d" || selection.layer === "monuments" || selection.layer === "railway") return;
    const target = { source: selection.layer, id: selection.featureId };
    map.setFeatureState(target, { selected: true });
    return () => {
      if (map.getSource(selection.layer)) map.removeFeatureState(target, "selected");   // the trees also keep their carbon and crown there
    };
  }, [map, selection]);

  return (
    <>
      <div ref={container} className="map" role="region" aria-label={t("Map of Großer Tiergarten")} />
      {map && corners && <DrawnCorners map={map} corners={corners} />}
      {map && <AccessLayer map={map} access={access} active={access.on} />}
      {map && view !== "walk" && <ViewControls map={map} view={view} orbit={orbit} onOrbit={setOrbit} />}
      {past && (
        <PhotoView file={past.file} photo={past.photo} scene={world && scene} problem={error} onPhoto={onPast}
          onAbove={() => onPastEnd("above")} onClose={() => onPastEnd("back")}
          onWalk={() => { setStart({ at: past.photo.from, heading: past.photo.camera.heading }); onPastEnd("walk"); }} />
      )}
      {map && scene && world && start && view === "walk" && !past && (
        <Walk scene={scene} world={world} start={start} visit={visit} clock={clock} onLeave={() => onView("3d")}
          onPick={(x, y) => {
            const vehicle = scene.pickVehicle(x, y);
            onVehicle(vehicle);
            const hit = vehicle ? null : scene.pick(x, y);
            onSelect(hit && solidSelection(hit));
          }}
          onEnd={(center, bearing) => map.jumpTo({ center, bearing, zoom: 17.4, pitch: 72 })} />
      )}
      {wants3d && !error && (!scene || (view === "walk" && !world)) && <p className="loading" role="status">{t("Loading buildings and trees…")}</p>}
      {error && <p className="map-error" role="alert">{t(error)}</p>}
    </>
  );
}
