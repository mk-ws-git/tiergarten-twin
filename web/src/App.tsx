import type { FeatureCollection, Point } from "geojson";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { AccessView } from "./analysis/access.ts";
import { AccessSpot } from "./analysis/Access.tsx";
import { AnalysisPanel } from "./analysis/Analysis.tsx";
import { AnalysisBars } from "./analysis/AnalysisBars.tsx";
import { TreeBenefitLines } from "./analysis/BenefitPanels.tsx";
import type { Spot } from "./analysis/climate.ts";
import type { HabitatHit, HabitatId } from "./analysis/habitats.ts";
import { HabitatInfo } from "./analysis/Habitats.tsx";
import type { KindsMode } from "./analysis/kinds.ts";
import { KindAreaInfo, TreeKind } from "./analysis/Kinds.tsx";
import { AreaInfo, TreeRating } from "./analysis/Resilience.tsx";
import { RiskInfo, isRisk } from "./analysis/Risk.tsx";
import { ClimateSpot } from "./analysis/ShadeHeat.tsx";
import { TreeSince } from "./analysis/Since1953.tsx";
import { ANALYSIS_WORDS, type Choose, analysisTopics } from "./analysis/topics.tsx";
import { useAnalyses } from "./analysis/useAnalyses.ts";
import { type Meta, type Selection, load, loadMeta } from "./data/data.ts";
import type { PastStart } from "./history/History.tsx";
import { type PhotosFile, loadPhotos, photoLight, photoSnow } from "./history/photos.ts";
import { setLanguage, t, useLanguage } from "./i18n/language.ts";
import { LiveChoice, VehicleInfo, useLive } from "./live/Live.tsx";
import { dayOfYear } from "./live/seasons.ts";
import { berlinTime, dayParts, fromBerlin } from "./live/sun.ts";
import { useConditions } from "./live/useConditions.ts";
import { SKIES } from "./live/weather.ts";
import { type LayerId, OVERLAYS, type OverlayId, THEME_LAYERS, type TreeColour } from "./map/layers.ts";
import { type Background, HEIGHT_FACTOR, MapView, type View } from "./map/MapView.tsx";
import { type Ask, type Radius, type Tree, askArea, askSpot, factsFor, inPark } from "./places/area.ts";
import { type Corner, DrawBar } from "./places/DrawArea.tsx";
import { FindPanel, type Tool } from "./places/Find.tsx";
import { BedInfo } from "./places/FlowerBeds.tsx";
import { type PlaceFacts, type PlacesFile, factsNamed, loadPlaceFacts, outlinePoints, viewOf } from "./places/placeFacts.ts";
import { PlaceInfo } from "./places/PlaceInfo.tsx";
import type { Visit } from "./places/places.ts";
import { WeatherEffect } from "./scene/WeatherEffect.tsx";
import { ALL_TIME, type GroupId, type SightingsFile, loadSightings } from "./sightings/sightings.ts";
import { SightingInfo, SightingsBar, SightingsPanel, useSightings } from "./sightings/Sightings.tsx";
import { rowsOf } from "./sightings/speciesHistory.ts";
import { loadWildlife } from "./sightings/wildlife.ts";
import { Icon, type IconName } from "./ui/icons.tsx";
import { AboutPanel, Info, LayersPanel, LanguageSwitch, LightPanel, Panel, ParkPanel, Switch } from "./ui/panels.tsx";
import { TimeBar, clock } from "./ui/TimeSliders.tsx";
import { WalkInfo } from "./walk/WalkInfo.tsx";
import { busStopId } from "./walk/walks.ts";

const Species = lazy(() => import("./sightings/Species.tsx").then((m) => ({ default: m.Species })));
const History = lazy(() => import("./history/History.tsx").then((m) => ({ default: m.History })));   // loaded only when opened
const initial = Object.fromEntries(THEME_LAYERS.map((l) => [l.id, l.visible])) as Record<LayerId, boolean>;
const initialOverlays = Object.fromEntries(OVERLAYS.map((o) => [o.id, o.visible])) as Record<OverlayId, boolean>;

/**
 * The menu, in order. A new tool gets an entry here, an icon of the same name and its panel below.
 * History opens a page of its own instead. A phone has room for seven.
 */
const MENU = {
  search: "Search",
  sightings: "Sightings",
  layers: "Layers",
  analysis: "Analysis",
  history: "History",
  light: "Light",
  about: "About",
} satisfies Partial<Record<IconName, string>>;
type MenuId = keyof typeof MENU;
/** "Beobachtungen" and "Geschichte" are wider than the menu. */
const NARROW: Partial<Record<MenuId, string>> = { sightings: "Funde", history: "Früher" };
type PanelId = Exclude<MenuId, "history">;
const PANEL_TITLES: Record<PanelId, string> = { search: "Search the park", sightings: "Sightings", layers: "Layers", analysis: "Analysis", light: "Light and weather", about: "The park and its data" };
const VIEWS: Record<View, string> = { "2d": "Map", "3d": "3D", walk: "Walk", terrain: "Terrain" };

const NO_PLACES: PlaceFacts[] = [];
const isPhone = () => window.innerWidth <= 760;
/** The menu's panel and the one for a tap would leave no map between them. */
const oneSheet = () => window.innerWidth <= 1080;

export function App() {
  const chosen = useLanguage();   // every text below follows it
  useEffect(() => {
    document.documentElement.lang = chosen;
    document.title = t("Tiergarten Digital Twin");
  }, [chosen]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [failed, setFailed] = useState(false);
  const [credits, setCredits] = useState(false);   // on a narrow screen they need a tap to show in full
  const [visible, setVisible] = useState(initial);
  const [background, setBackground] = useState<Background>("drawn");
  const [bySurface, setBySurface] = useState(false);
  const [overlays, setOverlays] = useState(initialOverlays);
  const [topic, setTopic] = useState<string | null>(null);   // the open one in the Analysis panel
  const [trees, setTrees] = useState<TreeColour>("plain");
  const [view, setView] = useState<View>("3d");
  const solid = view === "3d" || view === "walk";
  const analyses = useAnalyses(solid);
  const { climate, drought, resilience: { rated }, benefits, access, habitats, kinds, risk, since } = analyses;
  const { setHit } = habitats;
  const { setSpot } = climate;
  const { close: closeAccess } = access;
  const conditions = useConditions();
  const { time, live: isNow, today, sky, light, snow, weather, setTime, previewing } = conditions;
  const [open, setOpen] = useState<PanelId | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [darkAsked, setDarkAsked] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [facts, setFacts] = useState<PlacesFile | null>(null);
  const [place, setPlace] = useState<PlaceFacts | null>(null);   // the open pond, garden, spot or drawn area
  const [going, setGoing] = useState<{ from: string | null } | null>(null);   // the way to that place is open instead
  const [route, setRoute] = useState<Corner[] | null>(null);
  const [tapPoint, setTapPoint] = useState<Corner | null>(null);
  const [tapped, setTapped] = useState<Corner | null>(null);   // the same, but only inside the park
  const radius = useRef<Radius>(50);   // stays as chosen for the next spot
  const asked = useRef<Ask | null>(null);
  const [corners, setCorners] = useState<Corner[] | null>(null);   // null while nobody draws
  const [drawProblem, setDrawProblem] = useState<string | null>(null);
  const draw = useCallback((next: Corner[] | null) => { setCorners(next); setDrawProblem(null); }, []);
  const addCorner = useCallback((at: Corner) => { setCorners((before) => before && [...before, at]); setDrawProblem(null); }, []);
  const [past, setPast] = useState(false);
  const [pastAt, setPastAt] = useState<PastStart | null>(null);   // null shows the whole park
  const closePast = useCallback(() => { setPast(false); setPastAt(null); }, []);
  const [photos, setPhotos] = useState<PhotosFile | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);   // the old photo that is open over the 3D view
  const beforePhoto = useRef<View>("3d");
  const photo = useMemo(() => photos?.photos.find(({ id }) => id === photoId) ?? null, [photos, photoId]);
  const select = useCallback((next: Selection | null, at?: Corner) => {
    asked.current = null;   // an answer still on its way comes too late
    setSelection(next);
    setTapped(null);
    setTapPoint(at ?? null);
    // Buildings and streets around the park can be tapped too, but the twin knows little about the ground there
    if (at) inPark(at).then((inside) => { if (inside) setTapped(at); }, console.error);
    setPlace(null);
    if (next && oneSheet()) setOpen(null);   // a small window has room for one of them
  }, []);
  const probe = useCallback((next: Spot | null) => {
    setSpot(next);
    setPlace(null);
    if (next && oneSheet()) setOpen(null);
  }, [setSpot]);

  useEffect(() => {
    loadMeta().then(setMeta, () => setFailed(true));
    loadPlaceFacts().then(setFacts, console.error);   // without them the map still works, only these panels are missing
  }, []);

  /** Opens an old photo taken on the ground, over the 3D view from the same spot. */
  function openPhoto(id = "y1900") {
    loadPhotos().then((file) => {
      setPhotos(file);
      closePast();
      if (!photo) beforePhoto.current = view;
      setView("walk");
      setPhotoId(id);
    }, console.error);
  }
  function endPhoto(to: "walk" | "above" | "back") {
    setPhotoId(null);
    if (to !== "walk") setView(beforePhoto.current);
    if (to === "above") setPast(true);
  }

  // While an old photo is open, the light and the season follow it instead
  const shot = useMemo(() => photo && { light: photoLight(photo), snow: photoSnow(photo) }, [photo]);

  function toggle(id: LayerId) {
    setVisible((now) => ({ ...now, [id]: !now[id] }));
    if (selection?.layer === id) setSelection(null);
  }

  const sightings = useSightings(dayOfYear(berlinTime(time).date));
  const live = useLive();
  const { choose: chooseVehicle } = live;
  const { open: openSightings } = sightings;
  const [speciesPage, setSpeciesPage] = useState<{ group: GroupId; kind: number | null } | null>(null);
  const closeSpecies = useCallback(() => setSpeciesPage(null), []);
  const showSpecies = (group: GroupId, kind: number | null) => setSpeciesPage({ group, kind });
  // While someone goes through a series, the map follows from one sighting to the next
  const { opened } = sightings;
  useEffect(() => {
    if (!opened?.tour || !sightings.file) return;
    const [lon, lat] = sightings.file.sightings[opened.all[opened.position]];
    setVisit({ place: null, spot: [lon, lat] });
  }, [opened, sightings.file]);
  const sight = useCallback((found: number[]) => {
    openSightings(found);
    if (!found.length) return;
    // The other panels for a tap would lie under this one
    chooseVehicle(null);
    setSelection(null);
    setPlace(null);
    setSpot(null);
    setHit(null);
    closeAccess();
    if (oneSheet()) setOpen(null);
  }, [openSightings, chooseVehicle, setHit, setSpot, closeAccess]);
  const board = useCallback((id: string | null) => {
    chooseVehicle(id);
    if (!id) return;
    openSightings([]);
    setSelection(null);
    setSpot(null);
    setHit(null);
    setPlace(null);
    closeAccess();
    if (oneSheet()) setOpen(null);
  }, [chooseVehicle, openSightings, setHit, setSpot, closeAccess]);
  const openPlace = useCallback((next: PlaceFacts) => {
    openSightings([]);
    chooseVehicle(null);
    setSelection(null);
    setSpot(null);
    setHit(null);
    closeAccess();
    setPlace(next);
    setGoing(null);
    if (oneSheet()) setOpen(null);
  }, [openSightings, chooseVehicle, setHit, setSpot, closeAccess]);
  /** Opens the panel for any spot or area. False if none of it lies in the park. */
  const openAsk = useCallback(async (ask: Ask) => {
    asked.current = ask;
    const found = await factsFor(ask);
    if (found && asked.current === ask) openPlace(found);
    return found !== null;
  }, [openPlace]);
  const openSpot = useCallback((at: Corner, ground?: string) => {
    select(null);
    openAsk(askSpot(at, radius.current, ground)).catch(console.error);
  }, [openAsk, select]);
  /** A tree seen from the side is tapped at its crown, so its own position counts. */
  async function openAround({ layer, featureId }: Selection, at: Corner) {
    openSpot(layer === "trees" ? (await load<FeatureCollection<Point, Tree>>("trees.json")).features[featureId].geometry.coordinates as Corner : at);
  }
  function openArea() {
    const failed = (problem: unknown) => { console.error(problem); setDrawProblem(t("The data for this area could not be loaded. Try again.")); };
    openAsk(askArea(corners!)).then((inPark) => { if (inPark) draw(null); else setDrawProblem(t("None of this lies in the park. Undo the corners and draw inside it.")); }, failed);
  }
  const showRoute = useCallback((next: Corner[] | null) => {
    setRoute(next);
    if (next) setVisit({ place: null, all: next });
  }, []);
  function goTo(next: Visit) {
    const known = next.place && view !== "walk" && factsNamed(facts, next.place.label);
    setVisit(known && !solid ? { ...next, all: outlinePoints(known) } : next);   // from above, all of it should be in view
    if (isPhone()) setOpen(null);
    if (known) openPlace(known);
    else setPlace(null);
  }
  /** Shows a pond or garden with something switched on around it. A phone has no room for its panel as well. */
  function showAround(around: PlaceFacts) {
    setVisit({ place: viewOf(around), all: outlinePoints(around), stay: true });
    if (isPhone()) setPlace(null);
  }
  /** The sightings have no place in the walk, and on a phone the panel would hide the map. */
  function toMap() {
    sightings.show(true);
    if (view === "walk") setView("2d");
    if (isPhone()) setOpen(null);
  }
  function pickSpecies(kind: number | null, file = sightings.file, range = sightings.range) {
    sightings.pick(kind);
    if (kind === null) return;
    toMap();
    if (solid) setView("2d");   // seen from the side, most of them are out of view or far away
    const all = rowsOf(file!, kind, range, sightings.unconfirmed).map((row): [number, number] => [file!.sightings[row][0], file!.sightings[row][1]]);
    if (all.length) setVisit({ place: null, all });
  }
  /** From the search over everything, which counts all years. */
  function pickFound(file: SightingsFile, kind: number) {
    if (kinds.mode !== "off") clearAnalyses();   // the coloured trees would hide a few dots among them
    sightings.during(ALL_TIME);
    pickSpecies(kind, file, ALL_TIME);
  }
  /** An iPhone opens its keyboard only if the field gets the focus during the tap itself. */
  function findSpecies() {
    flushSync(() => setOpen("sightings"));
    document.getElementById("sightings-search")?.focus();
  }
  function tourSightings(all: number[], position: number) {
    sight(all);   // closes the other panels for a tap
    sightings.tour(all, position);
    toMap();
  }
  const inspect = useCallback((next: HabitatHit | null) => {
    setHit(next);
    setPlace(null);
    if (next && oneSheet()) setOpen(null);
  }, [setHit]);

  // Green areas would tint the colours, so they step back meanwhile. Tree dots too, unless they carry the colours
  const shown = useMemo(() => analyses.shown ? { ...visible, trees: analyses.dots, vegetation: visible.vegetation && solid, flower_beds: visible.flower_beds && solid } : visible, [analyses.shown, analyses.dots, solid, visible]);

  function clearAnalyses() {
    draw(null);
    setSelection(null);
    analyses.clear();
  }

  /** Makes room on the map for one analysis. The caller then switches it on. */
  function begin(needsFlat = true) {
    clearAnalyses();
    if (needsFlat && view !== "terrain") setView("2d");
    if (isPhone()) setOpen(null);   // on a phone the panel would hide the map
  }

  function startDrawing() {
    begin();
    setPlace(null);
    openSightings([]);
    chooseVehicle(null);
    draw([]);
  }

  function startWalk(to: PlaceFacts, from: string | null = null) {
    begin();
    openPlace(to);
    setGoing({ from });
  }

  /** From a tapped bus stop: first to the pond or garden nearest to it. */
  function walkFromStop(stop: string, [lon, lat]: Corner) {
    const away = ({ centre }: PlaceFacts) => Math.hypot((centre[0] - lon) * Math.cos((lat * Math.PI) / 180), centre[1] - lat);
    startWalk(facts!.places.reduce((best, one) => (away(one) < away(best) ? one : best)), stop);
  }

  function showRain() {
    if (!analyses.rain.on) choose.rain();
    if (view !== "terrain") setView("2d");
  }

  /** Switches an analysis on, or off with "off". */
  const choosing = <View,>(put: (view: View) => void, needsFlat: (view: View) => boolean = () => true) => (next: View) => {
    if (next === "off") return clearAnalyses();
    begin(needsFlat(next));
    put(next);
  };
  const choose: Choose = {
    climate: choosing(climate.choose),
    drought: choosing(drought.choose),
    resilience: choosing(analyses.resilience.choose, (next) => next === "areas" && solid),
    risk: choosing(risk.choose),
    since: choosing(since.choose),
    benefits: choosing(benefits.choose),
    kinds: (next, pick = null) => choosing((mode: KindsMode) => kinds.choose(mode, pick), (mode) => mode === "areas" && solid)(next),
    rain() {
      clearAnalyses();
      if (!analyses.rain.on) analyses.rain.choose(true);   // it has no bar on the map, so the panel with its key stays open, also on a phone
    },
    access: choosing((next: AccessView) => {
      setPlace(null);   // this tool has a panel of its own
      access.choose(next);
    }),
    habitats: choosing((next: HabitatId) => {
      habitats.choose(next);
      // Loaded ahead, so that the list is there when someone goes to it. The panel says so if one of them fails
      Promise.all([loadWildlife(), loadSightings()]).catch(() => {});
    }),
  };

  /** Opens the Analysis panel at a topic. `control` is the first one in it. */
  function showFindings(topic: string, control: string) {
    setOpen("analysis");
    if (isPhone()) setPlace(null);
    setTopic(topic);
    setSelection(null);
    requestAnimationFrame(() => {
      const target = document.getElementById(control);
      const body = target?.closest(".body");
      // Only the panel may scroll. scrollIntoView would also push the map up on a phone
      if (target && body) body.scrollTop += target.getBoundingClientRect().top - body.getBoundingClientRect().top - 56;   // 56: the line that stays on top
    });
  }

  if (failed) return <p className="message">{t("The map data could not be loaded. Run the pipeline first, then reload.")}</p>;
  if (!meta) return <p className="message">{t("Loading the park…")}</p>;

  const { stats } = meta;
  const stopTapped = selection?.layer === "bus_stops" && selection.properties.name ? busStopId(String(selection.properties.name)) : null;
  const gardenOfBed = selection?.layer === "flower_beds" ? factsNamed(facts, String(selection.properties.name).split(",")[0]) : null;
  const { date, minutes } = berlinTime(time);
  const dark = solid && isNow && !darkAsked && light.elevation < -3;

  function show(panel: PanelId) {
    if (panel === "sightings" && open !== panel) sightings.show(true);   // whoever opens them wants to see them
    setOpen(open === panel ? null : panel);
    if (oneSheet()) {
      setPlace(null);
      setSelection(null);
      setSpot(null);
      access.close();
      setHit(null);
      openSightings([]);
      chooseVehicle(null);
    }
  }

  const topics = analysisTopics(analyses, choose, stats, pickFound);
  const tools: Tool[] = [
    ...topics.map(({ id, title, about }) => ({ id, title, about, words: ANALYSIS_WORDS[id], go: () => { setOpen("analysis"); setTopic(id); } })),
    { id: "sightings", title: "Sightings", about: "Plants and animals people saw", words: "iNaturalist birds insects Vögel Tiere Pflanzen", go: () => show("sightings") },
    { id: "history", title: "History", about: "Old plans and aerial photos", words: "past Lenné 1945 Geschichte", go: () => setPast(true) },
    { id: "photos", title: "Old photos from the ground", about: "Old photos over today's 3D view", words: "historical history past Fotos früher heute Geschichte", go: () => openPhoto() },
    { id: "light", title: "Light and weather", about: "Time of day, season, snow", words: "sun night rain Wetter Schnee Licht", go: () => show("light") },
    { id: "layers", title: "Layers", about: "Aerial photo, paths, buildings", words: "satellite Ebenen Luftbild", go: () => show("layers") },
    { id: "draw", title: "Draw an area", about: "Its trees, sightings, history and heat", words: "measure region spot Fläche zeichnen", go: startDrawing },
    ...(facts ? [{ id: "way", title: "Getting there", about: "Walks from each station and bus stop", words: "S-Bahn U-Bahn bus route shaded gentle Weg Haltestelle", go: () => startWalk(place ?? facts.places[0]) }] : []),
    { id: "walk", title: "Walk", about: "See the park on foot", words: "Spaziergang", go: () => { setView("walk"); if (isPhone()) setOpen(null); } },
    { id: "language", title: "Language", about: "English and Deutsch", words: "Sprache German Englisch", go: () => setLanguage(chosen === "de" ? "en" : "de") },
    { id: "about", title: "The park and its data", about: "Sources, figures and limits", words: "licence area Quellen Daten", go: () => show("about") },
  ];

  const timeBar = open !== "light" && !rated && !kinds.view && !(sightings.on && sightings.range.around !== undefined && view !== "walk") && <TimeBar time={time} live={isNow} onTime={setTime} />;

  return (
    <main>
      <header className="top">
        <h1 className="glass">{t("Tiergarten <span>Digital twin prototype</span>", { span: (text) => <span>{text}</span> })}</h1>
        <Switch className="views glass" legend={t("View")} name="view" value={view} onChange={setView} options={VIEWS} />
        <div className="now glass">
        <button id="status" onClick={() => show("light")}>
          {previewing && <b>{t("Preview")}</b>}
          <span>{clock(minutes)}{isNow && t(" in Berlin")}</span>
          <span>{t(SKIES[sky])}{!conditions.skyPreview && weather && weather.temperature !== null && t(", {temperature}°C", { temperature: Math.round(weather.temperature) })}</span>
        </button>
        <LanguageSwitch />
        </div>
      </header>

      <nav className="menu glass" aria-label={t("Tools")}>
        {(Object.entries(MENU) as [MenuId, string][]).map(([id, label]) => (
          <button key={id} id={`menu-${id}`} aria-expanded={id === "history" ? past : open === id} className={(id === "light" && previewing) || (id === "sightings" && sightings.on) || (id === "analysis" && topics.some((entry) => entry.on)) ? "changed" : ""} onClick={() => id === "history" ? setPast(true) : show(id)}>
            <Icon name={id} />{(chosen === "de" && NARROW[id]) || t(label)}
          </button>
        ))}
      </nav>

      <div className="stage">
        <div className="scene">
          <MapView meta={meta} analyses={analyses} onSpot={probe} onHabitat={inspect} sightings={view === "walk" ? null : sightings.view} onSightings={sight} live={live.running} onVehicle={board} visible={shown} background={background} bySurface={bySurface} overlays={overlays} trees={trees} view={view} light={shot?.light ?? light} day={photo?.season.day ?? dayOfYear(date)} snow={shot?.snow ?? snow} selection={selection} onSelect={select} ponds={facts?.places ?? NO_PLACES} place={view === "walk" ? null : place} onPlace={openPlace} onGround={openSpot} corners={view === "walk" ? null : corners} onCorner={addCorner} route={route} onView={setView} visit={visit} past={photo && photos && { file: photos, photo }} onPast={setPhotoId} onPastEnd={endPhoto} clock={timeBar} />
          {solid && !photo && <WeatherEffect sky={sky} />}

          {view === "terrain" && <p className="hint float">{t("Heights are stretched {HEIGHT_FACTOR} times. Most of the park lies between {height_p5_m} and {height_p95_m} m above sea level.", { HEIGHT_FACTOR, height_p5_m: stats.terrain.height_p5_m, height_p95_m: stats.terrain.height_p95_m })}</p>}
          <AnalysisBars analyses={analyses} choose={choose} stats={stats} onFindings={showFindings} onClose={clearAnalyses}
            on3d={() => { conditions.showSun(fromBerlin(stats.climate.shade.day, climate.hour * 60)); setView("3d"); }} />
          {corners && view !== "walk" && <DrawBar corners={corners} problem={drawProblem} onChange={draw} onDone={openArea} onCancel={() => draw(null)} />}
          {view === "3d" && timeBar}
          {sightings.view && view !== "walk" && open !== "sightings" && <SightingsBar tool={sightings} onPick={pickSpecies} onTour={tourSightings} onFind={findSpecies} time={{ time, live: isNow, onTime: setTime }} />}
          {dark && (
            <div className="dark float" role="status">
              <span>{t("It is dark in Berlin now.")}</span>
              <button id="show-daylight" className="solid" onClick={() => setTime(fromBerlin(date, dayParts(date).midday))}>{t("Show daylight")}</button>
              <button className="iconic" aria-label={t("Keep the real time")} onClick={() => setDarkAsked(true)}><Icon name="close" /></button>
            </div>
          )}
        </div>

        {open && (
          <Panel title={t(PANEL_TITLES[open])} onClose={() => setOpen(null)}>
            {open === "search" && (
              <FindPanel chosen={visit?.place} walking={view === "walk"} facts={facts} tools={tools}
                onPlace={(place) => goTo({ place })} onDraw={startDrawing}
                onNamed={({ place, all }) => goTo({ place, all, name: place.label })}
                onTree={(name) => {
                  choose.kinds("trees", name);
                  sightings.show(false);   // a search shows one thing at a time
                  if (view !== "2d") setView("2d");   // the coloured dots of the flat map show where they stand
                  goTo({ place: null });
                }}
                onSeen={pickFound} />
            )}
            {open === "layers" && (
              <LayersPanel meta={meta} solid={solid} background={background} setBackground={setBackground} visible={visible} toggle={toggle}
                trees={trees} setTrees={setTrees} bySurface={bySurface} setBySurface={setBySurface} overlays={overlays} setOverlays={setOverlays}>
                <LiveChoice tool={live} />
              </LayersPanel>
            )}
            {open === "sightings" && <SightingsPanel tool={sightings} walking={view === "walk"} onSpecies={showSpecies} onPick={pickSpecies} onTour={tourSightings} time={{ time, live: isNow, onTime: setTime }} />}
            {open === "analysis" && <AnalysisPanel topics={topics} open={topic} onOpen={setTopic} onOff={clearAnalyses} />}
            {open === "light" && (
              <>
                {!solid && <p className="note">{t("Light and weather show in the 3D and Walk views.")}</p>}
                <LightPanel time={time} live={isNow} elevation={light.elevation} onTime={setTime}
                  sky={conditions.skyPreview} onSky={conditions.setSky} weather={weather} noWeather={conditions.noWeather}
                  liveSnow={conditions.liveSnow} noSnow={conditions.noSnow} today={today} snowDepth={conditions.snowPreview} onSnow={conditions.setSnow} />
              </>
            )}
            {open === "about" && <><LanguageSwitch /><ParkPanel meta={meta} /><AboutPanel meta={meta} /></>}
          </Panel>
        )}
        {live.running?.chosen && <VehicleInfo live={{ ...live.running, chosen: live.running.chosen }} onClose={() => chooseVehicle(null)} />}
        {view !== "walk" && place && facts && going && (
          <WalkInfo to={place} places={facts.places} from={going.from} onFrom={(from) => setGoing({ from })} onTo={setPlace} onRoute={showRoute}
            onBack={() => setGoing(null)} onClose={() => setPlace(null)} />
        )}
        {view !== "walk" && place && facts && !going && (
          <PlaceInfo key={place.id} place={place} file={facts} onClose={() => setPlace(null)}
            onSpecies={(file, group, kind) => { sightings.take(file); showSpecies(group, kind); }}
            onSightings={() => { sightings.during(ALL_TIME); sightings.pick(null); sightings.show(true); showAround(place); }}
            onTrees={() => { choose.kinds("trees"); showAround(place); }}
            onPast={(year) => { setPastAt({ year, look: place.history.look }); setPast(true); }}
            onPhoto={openPhoto}
            onSun={() => { choose.climate("sun"); showAround(place); }}
            onHeat={() => { choose.climate("measured"); showAround(place); }}
            onRain={() => { showRain(); showAround(place); }}
            onWalk={() => startWalk(place)}
            onRadius={(next) => { radius.current = next; openAsk(askSpot(place.centre, next, place.ground)).catch(console.error); }} />
        )}
        {view !== "walk" && <SightingInfo tool={sightings} onSpecies={showSpecies} />}
        {climate.spot && <ClimateSpot spot={climate.spot} onClose={() => setSpot(null)} />}
        {access.on && <AccessSpot access={access} />}
        {habitats.view && habitats.hit && <HabitatInfo view={habitats.view} hit={habitats.hit} reach={habitats.reach} onClose={() => setHit(null)} />}
        {selection?.layer === "resilience_areas" && <AreaInfo selection={selection} onClose={() => setSelection(null)} />}
        {selection && isRisk(selection) && risk.stats && <RiskInfo selection={selection} stats={risk.stats} onClose={() => setSelection(null)} />}
        {selection?.layer === "flower_beds" && <BedInfo selection={selection} day={dayOfYear(date)} onClose={() => setSelection(null)} onGarden={gardenOfBed && view !== "walk" ? () => openPlace(gardenOfBed) : undefined} />}
        {selection?.layer === "tree_kind_areas" && <KindAreaInfo selection={selection} onClose={() => setSelection(null)} />}
        {selection && !isRisk(selection) && !["resilience_areas", "tree_kind_areas", "flower_beds"].includes(selection.layer) && (
          <Info selection={selection} treesRevised={meta.trees_revised} onClose={() => setSelection(null)}
            onAround={view !== "walk" && tapped ? () => openAround(selection, tapped) : undefined}
            extra={selection.layer === "trees" && (rated ? <TreeRating rating={rated.stats.ratings[selection.properties.species]} />
              : kinds.view && <TreeKind view={kinds.view} selection={selection} onChoose={choose.kinds} />)}>
            {selection.layer === "trees" && since.view && <TreeSince stats={since.view.stats} index={selection.featureId} />}
            {stopTapped && facts && tapPoint && view !== "walk" && (
              <p><button id="stop-walk" className="link" onClick={() => walkFromStop(stopTapped, tapPoint)}>{t("Walk from here to a pond or garden")}</button></p>
            )}
            {selection.layer === "trees" && benefits.view !== "off" && benefits.data && (
              <TreeBenefitLines data={benefits.data} view={benefits.view} index={selection.featureId} crownRecorded={selection.properties.crown_m !== undefined} />
            )}
          </Info>
        )}
      </div>

      <button className="credits" aria-expanded={credits} onClick={() => setCredits(!credits)}>
        {t("Geoportal Berlin. {attribution}. {extra}{extra2}{extra3}{extra4}{extra5}", { attribution: meta.sources.find((s) => s.licence.startsWith("ODbL"))!.attribution, extra: background === "satellite" && `${meta.sources.at(-1)!.attribution}.`, extra2: climate.view === "measured" && t(" Landsat 8 courtesy of the U.S. Geological Survey."), extra3: drought.view !== "off" && drought.stats && ` ${drought.stats.attribution}. ${t(drought.stats.rain_attribution)}.`, extra4: live.running && live.heard && t(" Trains and buses: VBB times, positions estimated."), extra5: sightings.view && view !== "walk" && t(" Sightings: iNaturalist users, partly through GBIF.") })}
      </button>

      {speciesPage && sightings.file && (
        <Suspense fallback={null}>
          <Species tool={sightings} file={sightings.file} start={speciesPage} onClose={closeSpecies} onMap={(kind) => {
            setSpeciesPage(null);
            pickSpecies(kind);
          }} />
        </Suspense>
      )}
      {past && <Suspense fallback={null}><History at={pastAt} onGround={() => openPhoto()} onClose={closePast} /></Suspense>}
    </main>
  );
}
