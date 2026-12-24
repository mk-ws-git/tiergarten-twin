import type { ReactNode } from "react";
import { HOLLOW, HollowNote } from "../analysis/Rain.tsx";
import { type Meta, type Selection, type ShareClass, osmLink } from "../data/data.ts";
import { LANGUAGES, fixed, language, locale, number, setLanguage, t, type Language } from "../i18n/language.ts";
import { DEPTHS, type LiveSnow, SNOWY, whiteness } from "../live/snow.ts";
import { berlinTime, fromBerlin } from "../live/sun.ts";
import { SKIES, type Sky, type Weather } from "../live/weather.ts";
import { COVER, type Field, GENUS, type LayerId, OVERLAYS, type OverlayId, PLANTED, SURFACE, THEME_LAYERS, type TreeColour } from "../map/layers.ts";
import type { Background } from "../map/MapView.tsx";
import { type PlacesFile, factsNamed, viewOf } from "../places/placeFacts.ts";
import { PLACES, type Place } from "../places/places.ts";
import { Icon } from "./icons.tsx";
import { InfoSheet } from "./InfoSheet.tsx";
import { HourSlider, SeasonSlider, clock } from "./TimeSliders.tsx";


/** One of the panels that the menu opens. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside className="side" aria-label={t(title)}>
      <header>
        <h2>{t(title)}</h2>
        <button id="close-panel" className="iconic" aria-label={t("Close {title}", { title: t(title) })} onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="body">{children}</div>
    </aside>
  );
}

export function Switch<T extends string>({ legend, name, value, options, onChange, className = "" }: {
  legend: string; name: string; value: T; options: Record<T, string>; onChange: (value: T) => void; className?: string;
}) {
  return (
    <fieldset className={`switch ${className}`}>
      <legend>{t(legend)}</legend>
      {(Object.entries(options) as [T, string][]).map(([key, label]) => (
        <label key={key}><input type="radio" id={`${name}-${key}`} name={name} checked={value === key} onChange={() => onChange(key)} /><span>{t(label)}</span></label>
      ))}
    </fieldset>
  );
}

/** Each language is written in itself, so that anyone finds their own. */
export const LanguageSwitch = () => (
  <div className="language" role="group" aria-label={t("Language")}>
    {(Object.entries(LANGUAGES) as [Language, string][]).map(([id, name]) => (
      <button key={id} lang={id} aria-pressed={language() === id} onClick={() => setLanguage(id)}>{name}</button>
    ))}
  </div>
);

/** On foot it lists only the places with a spot to stand on. Otherwise the ponds and gardens have a list of their own, because they open a panel. */
export function PlacesPanel({ chosen, walking, facts, onDraw, onChoose }: { chosen: Place | null | undefined; walking: boolean; facts: PlacesFile | null; onDraw: () => void; onChoose: (place: Place | null) => void }) {
  const line = (p: Place) => <li key={p.id}><button id={`place-${p.id}`} aria-current={chosen?.id === p.id} onClick={() => onChoose(p)}>{t(p.label)}</button></li>;
  const apart = !walking && facts;
  return (
    <>
      <p className="note">{walking ? t("Continue your walk at one of these places.") : t("Fly to a place. Switch to Walk to stand there.")}</p>
      <ul className="places">
        {!walking && <li><button id="place-park" aria-current={chosen === null} onClick={() => onChoose(null)}>{t("Whole park")}</button></li>}
        {PLACES.filter((p) => !apart || !factsNamed(facts, p.label)).map(line)}
      </ul>
      {apart && (
        <>
          <h3 className="places-more">{t("Ponds and gardens")}</h3>
          <p className="note">{t("With their sightings, trees, history and summer heat. You can also tap them on the map.")}</p>
          <ul className="places">{facts.places.map((place) => line(viewOf(place)))}</ul>
          <h3 className="places-more">{t("Anywhere else")}</h3>
          <p className="note">{t("Tap any ground on the map to see the same for that spot, or <button>draw an area</button>.", { button: (text) => <button id="draw-area" className="link" onClick={onDraw}>{text}</button> })}</p>
        </>
      )}
    </>
  );
}

export function LayersPanel({ meta, solid, background, setBackground, visible, toggle, trees, setTrees, bySurface, setBySurface, overlays, setOverlays, children }: {
  meta: Meta; solid: boolean;
  background: Background; setBackground: (background: Background) => void;
  visible: Record<LayerId, boolean>; toggle: (id: LayerId) => void;
  trees: TreeColour; setTrees: (trees: TreeColour) => void;
  bySurface: boolean; setBySurface: (on: boolean) => void;
  overlays: Record<OverlayId, boolean>; setOverlays: (change: (now: Record<OverlayId, boolean>) => Record<OverlayId, boolean>) => void;
  /** Layers with a switch and options of their own. */
  children?: ReactNode;
}) {
  return (
    <>
      <Switch legend={t("Background")} name="bg" value={background} onChange={setBackground} options={{ drawn: "Drawn", aerial: "Aerial", satellite: "Satellite" }} />
      {background === "aerial" && <p className="note">{t("Aerial photo by the city, summer 2025. Hide the trees to see the ground.")}</p>}
      {background === "satellite" && <p className="note">{t("Sentinel-2, {date}. One pixel is 10 m, so single trees are not visible.", { date: longDate(meta.satellite.date) })}</p>}

      <fieldset>
        <legend>{t("Show on the map")}</legend>
        {THEME_LAYERS.map((layer) => (
          <label key={layer.id} className="layer">
            <input type="checkbox" id={`layer-${layer.id}`} checked={visible[layer.id]} onChange={() => toggle(layer.id)} />
            <i className={layer.shape} style={{ background: layer.swatch }} />
            {t(layer.label)}
          </label>
        ))}
      </fieldset>

      <label className="pick">
        {t("Colour trees by")}
        <select id="tree-colour" value={trees} disabled={!visible.trees} onChange={(e) => setTrees(e.target.value as TreeColour)}>
          <option value="plain">{solid ? t("Leaf colour") : t("One colour")}</option>
          <option value="genus">{t("Genus")}</option>
          <option value="planted">{t("Planting year")}</option>
        </select>
      </label>
      {visible.trees && trees === "genus" && (
        <Legend shape="point" items={Object.entries(GENUS).map(([key, g]) => ({ ...g, value: number.format(genusCount(meta, key)) }))} />
      )}
      {visible.trees && trees === "planted" && <Legend shape="point" items={PLANTED} />}

      <label className="layer">
        <input type="checkbox" id="by-surface" checked={bySurface} disabled={!visible.paths} onChange={() => setBySurface(!bySurface)} />
        {t("Colour paths by surface")}
      </label>
      {bySurface && visible.paths && (
        <Legend shape="line" items={Object.entries(SURFACE).map(([key, s]) => ({
          ...s, value: `${fixed(meta.stats.path_km_by_surface[key === "none" ? "not recorded" : key] ?? 0, 1)} km`,
        }))} />
      )}

      {children}

      <fieldset className="more">
        <legend>{t("Land and data checks")}</legend>
        {OVERLAYS.map((o) => (
          <div key={o.id}>
            <label className="layer">
              <input type="checkbox" id={`overlay-${o.id}`} checked={overlays[o.id]}
                onChange={() => setOverlays((now) => ({ ...now, [o.id]: !now[o.id] }))} />
              {t(o.label)}
            </label>
            {o.id === "vegetation_height" && overlays.vegetation_height && (
              <>
                <Legend shape="area" items={shares(meta.stats.canopy.height_classes)} />
                <p className="note">{t("Calculated by the city from aerial photos, {flown}. The rest of the park had no vegetation. Hide the trees to see it clearly.", { flown: t(meta.stats.canopy.flown) })}</p>
              </>
            )}
            {o.id === "slope" && overlays.slope && (
              <Legend shape="area" items={shares(meta.stats.terrain.slope_classes)} />
            )}
            {o.id === "official_parcels" && overlays.official_parcels && (
              <p className="note">{t("The city lists {official_parcels_ha} ha. Its parcels leave out most ponds, so the map keeps the OpenStreetMap outline for area figures.", { official_parcels_ha: meta.stats.official_parcels_ha })}</p>
            )}
            {o.id === "register_gaps" && overlays.register_gaps && (
              <p className="note">{t("{woodland_without_register_ha} ha of mapped woodland has no registered tree within 30 m. In 2020, vegetation of {canopy_from_m} m or taller covered {gap_canopy_percent}% of it, so trees stood there that the register does not list.", { woodland_without_register_ha: meta.stats.woodland_without_register_ha, canopy_from_m: meta.stats.canopy.canopy_from_m, gap_canopy_percent: Math.round(meta.stats.canopy.gap_canopy_percent) })}</p>
            )}
          </div>
        ))}
      </fieldset>
    </>
  );
}

export function LightPanel({ time, live, elevation, onTime, sky, onSky, weather, noWeather, liveSnow, noSnow, today, snowDepth, onSnow }: {
  time: Date; live: boolean; elevation: number; onTime: (time: Date | null) => void;
  sky: Sky | null; onSky: (sky: Sky | null) => void; weather: Weather | null; noWeather: boolean;
  liveSnow: LiveSnow | null; noSnow: boolean; today: boolean; snowDepth: number | null; onSnow: (cm: number | null) => void;
}) {
  const { date, minutes } = berlinTime(time);
  return (
    <>
      <fieldset className="daylight">
        <legend>{t("Time in Berlin")}</legend>
        <div className="row">
          <output htmlFor="time">{clock(minutes)}</output>
          <input type="date" id="date" aria-label={t("Date")} value={date} onChange={(e) => e.target.value && onTime(fromBerlin(e.target.value, minutes))} />
          <button id="now" aria-pressed={live} onClick={() => onTime(null)}>{t("Now")}</button>
        </div>
        <HourSlider time={time} live={live} onTime={onTime} />
        <SeasonSlider time={time} live={live} onTime={onTime} />
        <p className="note">{t("{which} {which2} Leaves follow the date, with typical timing for each kind of tree.", { which: live ? t("Real sun position now.") : t("Preview of the real sun position at this time."), which2: elevation > 0 ? t("The sun is {elevation}° above the horizon.", { elevation: Math.round(elevation) }) : t("The sun is below the horizon.") })}</p>
      </fieldset>
      <label className="pick">
        {t("Weather")}
        <select id="sky" value={sky ?? ""} onChange={(e) => onSky((e.target.value || null) as Sky | null)}>
          <option value="">{weather ? t("Now: {skies}", { skies: t(SKIES[weather.sky]) }) : t("Clear sky")}</option>
          {Object.entries(SKIES).map(([key, label]) => <option key={key} value={key}>{t("Preview: {label}", { label: t(label) })}</option>)}
        </select>
      </label>
      {weather && <p className="note">{t("{extra}{skies}{extra2}. {station}, {minutes}, German Weather Service.", { extra: weather.temperature !== null && t("{temperature}°C, ", { temperature: Math.round(weather.temperature) }), skies: language() === "de" ? t(SKIES[weather.sky]) : SKIES[weather.sky].toLowerCase(), extra2: weather.wind !== null && t(", wind {wind} km/h", { wind: Math.round(weather.wind) }), station: t(weather.station), minutes: clock(berlinTime(weather.time).minutes) })}</p>}
      {noWeather && !weather && <p className="note">{t("Live weather is not reachable from this page, so you see a preview.")}</p>}
      <label className="pick">
        {t("Snow on the ground")}
        <select id="snow" value={snowDepth ?? ""} onChange={(e) => onSnow(e.target.value === "" ? null : Number(e.target.value))}>
          <option value="">{sky === "snow" ? t("With the preview: {depth} cm", { depth: SNOWY.depth }) : !today ? t("None on another date") : liveSnow ? t("Now: {depth}", { depth: lying(liveSnow.depth) }) : t("Not known now")}</option>
          {Object.entries(DEPTHS).map(([cm, label]) => <option key={cm} value={cm}>{t("Preview: {label}", { label: t(label) })}</option>)}
        </select>
      </label>
      {liveSnow && <p className="note">{t("Now {depth}, estimated for this part of Berlin by the German Weather Service's ICON model, {minutes}. Not measured in the park. How much sits on the trees is our own rule from the last two days of snowfall and temperature. <a>Weather data by Open-Meteo.com</a>", { depth: lying(liveSnow.depth), minutes: clock(berlinTime(liveSnow.time).minutes), a: (text) => <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">{text}</a> })}</p>}
      {noSnow && <p className="note">{t("The live snow depth is not reachable now, so the map shows no lying snow unless you choose a preview.")}</p>}
    </>
  );
}

const lying = (cm: number) => (whiteness(cm) === 0 ? t("no snow lying") : t("about {n} cm", { n: Math.round(cm) }));

export function ParkPanel({ meta }: { meta: Meta }) {
  const { stats } = meta;
  return (
    <>
      <dl className="figures">
        <div><dt>{t("Area inside the mapped boundary")}</dt><dd>{t("{n} ha", { n: stats.park_area_ha })}</dd></div>
        <div><dt>{t("Tree canopy, {canopy_from_m} m or taller, {flown}", { canopy_from_m: stats.canopy.canopy_from_m, flown: t(stats.canopy.flown) })}</dt><dd>{t("{n}%", { n: Math.round(stats.canopy.canopy_percent) })}</dd></div>
        <div><dt>{t("Registered trees, {length} genera", { length: Object.keys(stats.trees_by_genus).length })}</dt><dd>{number.format(stats.trees_mapped)}</dd></div>
        <div><dt>{t("Paths and service ways")}</dt><dd>{t("{n} km", { n: stats.path_km })}</dd></div>
      </dl>
      <h3>{t("Land cover")}</h3>
      <div className="bar">
        {Object.entries(COVER).map(([key, c]) => (
          <div key={key} style={{ flexGrow: stats.cover_percent[key], background: c.colour }} />
        ))}
      </div>
      <Legend shape="area" items={Object.entries(COVER).map(([key, c]) => ({ ...c, value: t("{n}%", { n: Math.round(stats.cover_percent[key]) }) }))} />
    </>
  );
}

export function AboutPanel({ meta }: { meta: Meta }) {
  return (
    <div className="about">
      <h3>{t("About this map")}</h3>
      <p>{t("A prototype of a digital landscape model of Großer Tiergarten, Berlin. It is not a real-time twin.")}</p>
      <h3>{t("What you see in 3D")}</h3>
      <p>{t("In 3D, building shapes and heights are official, except {treetop_roofs} sheds, canopies and memorials under trees: there the city model has the treetop as the roof, so they get a usual height instead. Roof colours come from the aerial photo of 2025. Registered trees stand at their recorded height. Crown width is recorded for {crown_ratio_from_trees} trees; the others get the typical width for their height, taken from recorded trees of the same genus, or {crown_per_height}% of the height where too few are recorded. Crown shape, bark and leaves are illustrations of the species, not portraits of the single tree. From above, bare crowns are drawn thinner than they are, so that paths and ponds stay visible. The {estimated_trees} grey-green trees are estimated from the 2020 height data, where the register lists none. The city model shows the Brandenburg Gate, Schloss Bellevue and other landmarks as plain blocks or leaves them out, so eleven of them are shaped by hand: outlines from the city and published main sizes, with mouldings and figures illustrated from photos. Facades of all other buildings are illustrations chosen by use, such as home, office or church. Flower beds lie where OpenStreetMap, the city's habitat map or the aerial photo of 2025 show them. Tap a bed to see which of its plants are documented and which are illustrative. Flowers follow the date with typical flowering times. Lit windows, floodlights and grass are decoration. Leaves follow the date you choose. For oak, beech, birch, horse chestnut and larch the timing is the median of what volunteers of the German Weather Service recorded within 75 km of the park from 2009 to 2023. For ash and alder that holds only for the first leaves. For all other trees it is typical for the kind and set by hand. None of it was observed on these trees. Trees coloured by genus or planting year always show full crowns and carry no snow. Falling snow follows the nearest weather station. Lying snow follows a weather model, and its look, cleared paths and the snow on trees and roofs are illustrations. The ponds are always drawn open, because no data says when they freeze.", { treetop_roofs: number.format(meta.stats.buildings.treetop_roofs), crown_ratio_from_trees: number.format(meta.stats.scene.crown_ratio_from_trees), crown_per_height: Math.round(meta.stats.scene.crown_per_height * 100), estimated_trees: number.format(meta.stats.scene.estimated_trees) })}</p>
      <p>{t("On foot, the ground is drawn flat, and path and road widths are typical values, because the map data has none. Kerbs and lane markings are illustrative for the same reason. Paths follow the mapped lines with their corners rounded, and their surface follows the recorded kind. Benches, waste baskets and information boards stand where OpenStreetMap records them; their design and the way they face are illustrations.")}</p>
      <p>{t("Lamp posts stand where the city’s lighting register has them, with their recorded type and direction. Lamps recorded as out of use stay dark, as most of the gas lamps of the open-air museum do. A few park lamps come from OpenStreetMap. Heights are usual ones, because no data records them, and the design of each type is an illustration.")}</p>
      <p>{t("The undergrowth is illustrative too: shrubs, young trees, fallen leaves, reeds and banks are placed by rule, thickly where scrub is mapped and thinly in woodland. None of them is a recorded plant, and only registered trees open a record. Reflections and haze are drawn for the look.")}</p>
      <h3>{t("Where the data comes from")}</h3>
      <p>{t("Trees, terrain and vegetation heights are official Berlin data. The outline, paths, water and vegetation areas come from OpenStreetMap, a map made by volunteers. Areas, lengths and slopes are calculated from these sources. Slopes use 5 m cells.")}</p>
      <ul>{meta.sources.map((s) => <li key={s.name}>{s.attribution}. {t(s.licence)}, {t(s.release).replace(/^(revised|release|scene|flown|summer|downloaded)\b/, (word) => t(word))}.</li>)}</ul>
      <p>{t("Built {built}.", { built: longDate(meta.built) })}</p>
    </div>
  );
}

interface LegendItem { label: string; colour: string; value?: string }

function Legend({ shape, items }: { shape: string; items: LegendItem[] }) {
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.label}><i className={shape} style={{ background: item.colour }} />{t(item.label)}{item.value && <b>{item.value}</b>}</li>
      ))}
    </ul>
  );
}

const shares = (classes: ShareClass[]): LegendItem[] => classes.map((c) => ({ ...c, value: t("{n}%", { n: Math.round(c.percent) }) }));

function genusCount(meta: Meta, genus: string) {
  const counts = meta.stats.trees_by_genus;
  if (genus !== "none") return counts[genus] ?? 0;
  return Object.entries(counts).filter(([k]) => !(k in GENUS)).reduce((sum, [, n]) => sum + n, 0);
}

function longDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
}

function show(value: string | number | undefined, unit?: string, plain = false) {
  if (value === undefined || value === "") return <em>{t("Not recorded")}</em>;
  const text = typeof value === "number" ? (plain ? String(value) : number.format(value)) : t(value.replaceAll("_", " "));
  return unit ? `${text} ${t(unit)}` : text;
}

const MONUMENT = { singular: "Monument", fields: [{ key: "height_m", label: "Height", unit: "m" }] as Field[] };
const BRIDGE = { singular: "Bridge", fields: [{ key: "length_m", label: "Length", unit: "m" }, { key: "width_m", label: "Width", unit: "m" }, { key: "height_m", label: "Deck height", unit: "m" }] as Field[] };
const RAILWAY = { singular: "Railway", fields: [{ key: "length_m", label: "Length", unit: "m" }, { key: "width_m", label: "Width", unit: "m" }, { key: "height_m", label: "Height above the street", unit: "m" }] as Field[] };
const BUILDING = { singular: "Building", fields: [{ key: "height_m", label: "Height", unit: "m" }] as Field[] };

/** Bridges and stations of the railway get their names in railway.ts from a street or place. */
const nameOf = (name: string) => t(name).replace(/^Railway bridge\b/, (words) => t(words)).replace(/^(.+) station$/, (_, place) => t("{place} station", { place }));

/** `children` stand above the facts of the source, `extra` is one more line below them. */
export function Info({ selection, treesRevised, extra, children, onAround, onClose }: { selection: Selection; treesRevised: string; extra?: ReactNode; children?: ReactNode; /** Opens the panel for the ground around it. */ onAround?: () => void; onClose: () => void }) {
  const layer = selection.layer === "runoff_hollows" ? HOLLOW : selection.layer === "monuments" ? (selection.properties.length_m ? BRIDGE : MONUMENT) : selection.layer === "railway" ? RAILWAY : selection.layer === "buildings_3d" ? BUILDING : THEME_LAYERS.find((l) => l.id === selection.layer)!;
  const { name, osm_id, osm_updated, tree_id, number: lampNumber } = selection.properties;
  return (
    <InfoSheet>
      <header>
        <h2>{name ? nameOf(String(name)) : t(layer.singular)}{name && <span>{t(layer.singular)}</span>}</h2>
        <button id="close-info" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {children}
      <dl>
        {layer.fields.map((f) => (
          <div key={f.key}><dt>{t(f.label)}</dt><dd>{show(selection.properties[f.key], f.unit, f.key === "planted")}</dd></div>
        ))}
        {extra}
      </dl>
      {onAround && <p><button id="info-around" className="link" onClick={onAround}>{t("Everything around here")}</button></p>}
      <p className="note">
        {layer === HOLLOW ? <HollowNote /> : layer === BRIDGE || layer === RAILWAY ? <>{t("{basis}. The shape is an illustration, not a survey. <a>Source</a>", { basis: t(String(selection.properties.basis)), a: (text) => <a href={String(selection.properties.source)} target="_blank" rel="noreferrer">{text}</a> })}</> : layer === MONUMENT ? <>{t("{basis}. The shape is an illustration made from photos, not a survey. <a>Source of the sizes</a>", { basis: t(String(selection.properties.basis)), a: (text) => <a href={String(selection.properties.source)} target="_blank" rel="noreferrer">{text}</a> })}</> : layer === BUILDING ? <>{t("Berlin 3D building model, record {id}. {which} Windows and wall colour are an illustration.", { id: selection.properties.id, which: selection.properties.estimated ? t("The model has a treetop as its roof, so this height is a usual one for such a structure, not a measured one.") : t("Height is from the lowest to the highest point.") })}</> : selection.layer === "lamps" && lampNumber ? <>{t("Public lighting register of Berlin, lamp {lampNumber}. The register gives no height.", { lampNumber })}</> : selection.layer === "lamps" ? <>{t("From OpenStreetMap. The city’s lighting register has no lamp here.")}</> : tree_id ? <>{t("Berlin tree register, revised {treesRevised}. Record {tree_id}. The register does not say how each value was measured.", { treesRevised: longDate(treesRevised), tree_id })}</> : <>
          <a href={osmLink(String(osm_id))} target="_blank" rel="noreferrer">{t("OpenStreetMap record")}</a>
          {osm_updated && <>{t(", last edited {osm_updated}", { osm_updated: longDate(String(osm_updated)) })}</>}
        </>}
      </p>
    </InfoSheet>
  );
}
