/**
 * Photo pins for the sightings in view. Sightings whose pins would cover each other share one pin with their number,
 * so a pin stands for one sighting only once there is room. A photo loads when a pin first needs it.
 */
import type { FeatureCollection, Point } from "geojson";
import type { GeoJSONSource, LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { fixed } from "../i18n/language.ts";
import { GROUPS, GROUP_IDS, type SightingsView, inRange, photoUrl } from "../sightings/sightings.ts";

export const PINS = "sighting_pins";
const FACE = 46, TIP = 54;                  // width of a pin and height to its tip, in CSS pixels
const WIDTH = 74, HEIGHT = 62;              // of the picture, with room for the number
const RATIO = 2;                            // picture pixels per CSS pixel
const KEEP = 120;                           // drawn pins to keep before unused ones go
const PARTS = 12;                           // the ring is divided into twelfths, so that similar groups share a picture
const layer = { id: PINS, type: "symbol", source: PINS, layout: {
  "icon-image": ["get", "icon"], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true,
  "icon-size": ["case", ["get", "chosen"], 1.3, 1], "symbol-z-order": "viewport-y", "symbol-sort-key": ["case", ["get", "chosen"], 1, 0] } } as unknown as LayerSpecification;

/** A sighting in view. Its photo is missing if nobody confirmed the name or no open photo of the species exists. */
export interface Candidate { index: number; species: number; group: number; photo: boolean; x: number; y: number }

export interface Pin {
  /** The sighting at whose place the pin stands. */
  at: number;
  /** The species in the picture, or null without one. */
  species: number | null;
  /** All sightings it stands for, newest first. */
  members: Candidate[];
}

/**
 * Shares the sightings among pins that have room beside each other. The opened sighting always has its own place, and
 * pins that already stand keep theirs, so that they do not jump about. Pictures show as many species as possible.
 */
export function groupPins(candidates: Candidate[], { chosen = null, standing = new Map(), scale = 1 }: { chosen?: number | null; standing?: ReadonlyMap<number, number | null>; scale?: number }): Pin[] {
  const rank = (c: Candidate) => (c.index === chosen ? 0 : standing.has(c.index) ? 1 : 2);
  const places: { at: Candidate; members: Candidate[] }[] = [];
  const near = (a: Candidate, b: Candidate) => Math.max(Math.abs(a.x - b.x) / (FACE + 14), Math.abs(a.y - b.y) / (TIP + 4)) / scale;
  for (const c of [...candidates].sort((a, b) => rank(a) - rank(b) || b.index - a.index)) {
    if (!places.some((p) => near(p.at, c) < 1)) places.push({ at: c, members: [] });
  }
  for (const c of [...candidates].sort((a, b) => b.index - a.index)) {
    places.reduce((best, p) => (near(p.at, c) < near(best.at, c) ? p : best)).members.push(c);
  }
  const pictured = new Set<number>();
  return places.map(({ at, members }) => {
    const options = members.filter((m) => m.photo).map((m) => m.species);
    const before = standing.get(at.index);
    const species = at.index === chosen ? (at.photo ? at.species : null)
      : before != null && options.includes(before) ? before
      : options.find((s) => !pictured.has(s)) ?? options[0] ?? null;
    if (species !== null) pictured.add(species);
    return { at: at.index, species, members };
  });
}

/** How many twelfths of the ring each group gets, in the order of GROUPS. Every group present gets at least one. */
export function ringParts(members: Candidate[]): number[] {
  const counts = GROUP_IDS.map((_, group) => members.filter((m) => m.group === group).length);
  const parts = counts.map((n) => (n ? Math.max(1, Math.round((PARTS * n) / members.length)) : 0));
  parts[counts.indexOf(Math.max(...counts))] += PARTS - parts.reduce((a, b) => a + b, 0);
  return parts;
}

const short = (n: number) => (n < 1000 ? String(n) : `${fixed(n / 1000, 1)}k`);

/** A round cutout, or a question mark where no photo can stand for the sightings, in a ring of the groups' colours, a tip that points at the place, and the number of sightings. */
function drawPin(photo: HTMLImageElement | null, unknown: boolean, parts: number[], count: number): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * RATIO;
  canvas.height = HEIGHT * RATIO;
  const c = canvas.getContext("2d")!;
  c.scale(RATIO, RATIO);
  const x = WIDTH / 2, y = HEIGHT - TIP + FACE / 2 - 1, radius = FACE / 2 - 2;
  const disc = (r: number, colour: string) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); };
  const tip = (grow: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(x - 7 - grow, y + radius - 3);
    c.lineTo(x, HEIGHT - 2 + grow);
    c.lineTo(x + 7 + grow, y + radius - 3);
    c.fill();
  };
  const colours = GROUP_IDS.map((id) => GROUPS[id].colour);
  tip(1.5, "#ffffff");
  disc(radius + 1.5, "#ffffff");
  tip(0, colours[parts.indexOf(Math.max(...parts))]);
  let from = -Math.PI / 2;
  parts.forEach((part, group) => {
    if (!part) return;
    const to = from + (2 * Math.PI * part) / PARTS;
    c.fillStyle = colours[group];
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, radius, from, to);
    c.fill();
    from = to;
  });
  const inner = radius - 3;
  disc(inner, "#f7f4ec");
  if (photo) {
    c.save();
    c.beginPath();
    c.arc(x, y, inner, 0, 2 * Math.PI);
    c.clip();
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    c.imageSmoothingQuality = "high";
    c.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, x - inner, y - inner, 2 * inner, 2 * inner);
    c.restore();
  }
  if (unknown) {
    c.font = "500 22px system-ui, sans-serif";
    c.fillStyle = "#5b655d";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("?", x, y + 1);
  }
  if (count > 1) {
    const text = short(count);
    c.font = "600 12px system-ui, sans-serif";
    const width = Math.max(20, c.measureText(text).width + 11), left = Math.min(x + 6, WIDTH - width - 2), top = 2;
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.roundRect(left - 1.5, top - 1.5, width + 3, 21, 10.5);
    c.fill();
    c.fillStyle = "#1f3d2b";
    c.beginPath();
    c.roundRect(left, top, width, 18, 9);
    c.fill();
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, left + width / 2, top + 9.5);
  }
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

/** The pins of one map. They follow every movement and every change of the filters. */
class Pins {
  private view: SightingsView | null = null;
  private pins: Pin[] = [];
  private photos = new Map<number, HTMLImageElement | "loading" | "failed">();
  private timer: number | undefined;
  private readonly map: MapLibre;

  constructor(map: MapLibre) {
    this.map = map;
    map.addSource(PINS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer(layer);
    map.on("moveend", () => this.soon());
    map.on("resize", () => this.soon());
  }

  show(view: SightingsView | null) {
    this.view = view;
    this.map.setLayoutProperty(PINS, "visibility", view ? "visible" : "none");
    this.map.moveLayer(PINS);
    if (view) this.update();
  }

  /** The pin under a point on the screen. */
  under({ x, y }: { x: number; y: number }): Pin | undefined {
    if (!this.view) return undefined;
    const hit = this.map.queryRenderedFeatures([x, y], { layers: [PINS] })[0];
    return hit && this.pins.find((p) => p.at === hit.properties.at);
  }

  /** Moves closer to a group. False if its sightings share one spot, because no zoom would part them. */
  open({ members }: Pin): boolean {
    const places = members.map(({ index }) => this.view!.file.sightings[index]);
    const [lon, lat] = [0, 1].map((axis) => places.map((row) => row[axis] as number));
    const west = Math.min(...lon), east = Math.max(...lon), south = Math.min(...lat), north = Math.max(...lat);
    if (Math.max((east - west) * 68_000, (north - south) * 111_000) < 5 || this.map.getZoom() > 20) return false;   // metres, at 52.5° north
    const middle = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    this.map.easeTo({ center: [middle(lon), middle(lat)], zoom: this.map.getZoom() + 1.7, duration: 600 });
    return true;
  }

  /** While the camera circles, every frame ends a movement. A few updates a second are enough. */
  private soon() {
    this.timer ??= window.setTimeout(() => { this.timer = undefined; this.update(); }, 250);
  }

  private update() {
    const { map, view } = this;
    if (!view) return;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const bounds = map.getBounds();
    const candidates: Candidate[] = [];
    view.file.sightings.forEach(([lon, lat, species, date, , , , , , , , unconfirmed], index) => {
      const [, , , group, portrait] = view.file.species[species];
      if ((unconfirmed && !view.unconfirmed) || !inRange(view.range, date)) return;
      if (view.species !== null ? species !== view.species : !view.groups.has(GROUP_IDS[group])) return;
      if (!bounds.contains([lon, lat])) return;
      const { x, y } = map.project([lon, lat]);
      if (x < 0 || x > width || y < 0 || y > height) return;
      // A photo would make an unconfirmed name look certain
      candidates.push({ index, species, group, x, y, photo: !unconfirmed && portrait !== null && this.photos.get(species) !== "failed" });
    });
    this.pins = groupPins(candidates, {
      chosen: view.chosen, standing: new Map(this.pins.map((p) => [p.at, p.species])),
      scale: map.getPitch() > 20 ? 1.35 : 1,   // seen at a slant, the near pins grow
    });
    for (const { species } of this.pins) if (species !== null) this.load(species);
    this.draw();
  }

  private load(species: number) {
    if (this.photos.has(species)) return;
    this.photos.set(species, "loading");
    const photo = new Image();
    photo.crossOrigin = "anonymous";
    photo.onload = () => { this.photos.set(species, photo); this.soon(); };
    photo.onerror = () => { this.photos.set(species, "failed"); this.soon(); };
    photo.src = photoUrl(this.view!.file.species[species][4]![0], "square");
  }

  private draw() {
    const { map, view } = this;
    const used = new Set<string>();
    const data: FeatureCollection<Point> = { type: "FeatureCollection", features: this.pins.map(({ at, species, members }) => {
      const photo = species === null ? undefined : this.photos.get(species);
      const picture = photo instanceof HTMLImageElement ? photo : null, parts = ringParts(members);
      const icon = `pin/${picture ? species : species === null ? "?" : ""}/${parts}/${short(members.length)}`;
      if (!map.hasImage(icon)) map.addImage(icon, drawPin(picture, species === null, parts, members.length), { pixelRatio: RATIO });
      used.add(icon);
      const [lon, lat] = view!.file.sightings[at];
      return { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { at, icon, chosen: at === view!.chosen } };
    }) };
    map.getSource<GeoJSONSource>(PINS)!.setData(data);
    const drawn = map.listImages().filter((id) => id.startsWith("pin/"));
    if (drawn.length > KEEP + used.size) for (const id of drawn) if (!used.has(id)) map.removeImage(id);
  }
}

const ofMap = new WeakMap<MapLibre, Pins>();

export function showPins(map: MapLibre, view: SightingsView | null) {
  let pins = ofMap.get(map);
  if (!pins) {
    if (!view) return;
    ofMap.set(map, pins = new Pins(map));
  }
  pins.show(view);
}

/** The sightings of the pin under a point, newest first. */
export const pinAt = (map: MapLibre, point: { x: number; y: number }): number[] | null =>
  ofMap.get(map)?.under(point)?.members.map((m) => m.index) ?? null;

/** Moves closer if a group was tapped whose sightings can still be told apart. */
export function openGroup(map: MapLibre, point: { x: number; y: number }): boolean {
  const pin = ofMap.get(map)?.under(point);
  return pin !== undefined && pin.members.length > 1 && ofMap.get(map)!.open(pin);
}
