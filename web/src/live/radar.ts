/**
 * Live trains and buses. VBB, the transport association of Berlin and Brandenburg, publishes departure times with the
 * delays reported so far. The free service transport.rest passes them on to web pages. Nobody publishes measured
 * positions: the service estimates where each vehicle will be during the next minute, from its route and its times.
 */

export type LonLat = [number, number];
export type Rail = "suburban" | "regional" | "express";
export type Product = Rail | "bus";

export interface Stop { id: string; name: string; at: LonLat; arrival: number | null; departure: number | null; delay: number | null; platform: string | null }

/** The estimated place so many milliseconds after the question, and the two stops it lies between, as numbers. */
export interface Step { after: number; at: LonLat; leg: [number, number] | null }

export interface Vehicle {
  id: string;
  line: string;
  product: Product;
  operator: string | null;
  /** Where it ends. */
  towards: string;
  /** Stops with their times, delays included, in the order of the journey. */
  stops: Stop[];
  /** In the order of time. Never empty. */
  steps: Step[];
}

/** What both kinds have in common when they are shown. */
export interface Calling {
  vehicle: Vehicle;
  /** The stop it stands at. Null while it runs. */
  standing: Stop | null;
  /** The next stop, if known. */
  next: Stop | null;
}

/** Milliseconds. Without news for longer, everything vanishes. */
export const FRESH = 100_000;

const PRODUCTS: Product[] = ["suburban", "regional", "express", "bus"];
const moment = (text: unknown): number | null => (typeof text === "string" ? Date.parse(text) || null : null);

// Only the parts of the answer that are used here
interface RawPlace { latitude?: number; longitude?: number }
interface RawStop { id?: string; name?: string; location?: RawPlace }
interface RawStopover {
  stop?: RawStop; arrival?: string | null; plannedArrival?: string | null; arrivalDelay?: number | null; arrivalPlatform?: string | null; plannedArrivalPlatform?: string | null;
  departure?: string | null; plannedDeparture?: string | null; departureDelay?: number | null; departurePlatform?: string | null; plannedDeparturePlatform?: string | null;
}
interface RawMovement {
  tripId?: string; direction?: string | null; location?: RawPlace;
  line?: { name?: string; product?: string; operator?: { name?: string } | null };
  nextStopovers?: RawStopover[]; frames?: { origin?: RawStop; destination?: RawStop; t?: number }[];
  /** One point for every frame. */
  polyline?: { features?: { geometry?: { coordinates?: number[] } }[] } | null;
}

const place = ({ latitude, longitude }: RawPlace = {}): LonLat | null =>
  typeof latitude === "number" && typeof longitude === "number" ? [longitude, latitude] : null;

/** Stop names as people say them: "S+U Zoologischer Garten Bhf (Berlin)" -> "Zoologischer Garten". */
export const shortName = (name: string) => name.replace(/^(S\+U|S|U)\s+/, "").replace(/\s*\(Berlin\)/, "").replace(/\s*\[[^\]]*\]/g, "").replace(/\s+Bhf\b/, "").trim();

/** Some trains come with a bare number: "7" is the S7, "1235" the number of a long-distance train. */
function lineName(name: string, product: Product): string {
  if (!/^\d+$/.test(name) || product === "bus") return name;
  return product === "suburban" ? `S${name}` : `Train ${name}`;
}

function readStop({ stop, ...s }: RawStopover): Stop[] {
  const at = place(stop?.location);
  if (!stop?.id || !at) return [];
  return [{
    id: stop.id, name: shortName(stop.name ?? ""), at,
    arrival: moment(s.arrival) ?? moment(s.plannedArrival), departure: moment(s.departure) ?? moment(s.plannedDeparture),
    delay: s.departureDelay ?? s.arrivalDelay ?? null,
    platform: s.departurePlatform ?? s.arrivalPlatform ?? s.plannedDeparturePlatform ?? s.plannedArrivalPlatform ?? null,
  }];
}

/** Stops that the frames name but the list of stops leaves out, so without times. */
function unlisted({ frames = [] }: RawMovement, stops: Stop[]): Stop[] {
  const found = new Map(frames.flatMap(({ origin, destination }) => [origin, destination]).flatMap((stop) => readStop({ stop })).map((stop) => [stop.id, stop]));
  return [...found.values()].filter(({ id }) => !stops.some((s) => s.id === id));
}

function readSteps({ location, frames = [], polyline }: RawMovement, stops: Stop[]): Step[] {
  const at = place(location);
  if (!at) return [];
  const number = (stop?: RawStop) => stops.findIndex((s) => s.id === stop?.id);
  const points = polyline?.features?.length === frames.length ? polyline.features.map((f) => f.geometry?.coordinates) : [];
  const steps = frames.map(({ origin, destination, t = 0 }, i): Step => {
    const [from, to] = [number(origin), number(destination)];
    return { after: t, at: points[i]?.length === 2 ? points[i] as LonLat : at, leg: from < 0 || to < 0 || from === to ? null : [from, to] };
  });
  return steps.length ? steps : [{ after: 0, at, leg: null }];
}

/** Reads the answer of the service and keeps trains and buses, not trams and the underground. */
export function readRadar(answer: { movements?: RawMovement[] }): Vehicle[] {
  if (!Array.isArray(answer?.movements)) throw new Error("Live traffic: unexpected answer");
  return answer.movements.flatMap((raw) => {
    const product = PRODUCTS.find((p) => p === raw.line?.product);
    if (!product || !raw.tripId) return [];
    const listed = (raw.nextStopovers ?? []).flatMap(readStop);
    const stops = [...listed, ...unlisted(raw, listed)];
    const steps = readSteps(raw, stops);
    if (!steps.length) return [];
    return [{ id: raw.tripId, line: lineName((raw.line?.name ?? "").trim(), product), product, operator: raw.line?.operator?.name ?? null,
      towards: shortName(raw.direction ?? ""), stops, steps }];
  });
}

/** The last step at a time after the question. */
export const stepAt = ({ steps }: Vehicle, time: number): Step => steps.filter(({ after }) => after <= time).at(-1) ?? steps[0];

/** The stretches between stops that a vehicle covers in its steps, each once. */
export function legsOf({ steps }: Vehicle): [number, number][] {
  const legs = new Map(steps.flatMap(({ leg }) => (leg ? [[leg.join(), leg] as const] : [])));
  return [...legs.values()];
}

/**
 * The next place of something shown at `shown` that should be at `aim`, both in metres along its way. A new estimate
 * often differs from the last one. It then catches up or waits, instead of jumping or running backwards.
 */
export function follow(shown: number, aim: number, seconds: number): number {
  const lag = aim - shown;
  if (Number.isNaN(shown) || Math.abs(lag) > 600) return aim;
  return lag > 0 ? shown + lag * (1 - Math.exp(-seconds / 0.7)) : shown;
}

/** Metres east and north of a point beside the park; the scales hold for 52.515° north. */
const EAST = 67900, NORTH = 111270, MIDDLE: LonLat = [13.36, 52.515];
export const metres = ([lon, lat]: readonly number[]): [number, number] => [(lon - MIDDLE[0]) * EAST, (lat - MIDDLE[1]) * NORTH];
export const degrees = ([x, y]: readonly number[]): LonLat => [MIDDLE[0] + x / EAST, MIDDLE[1] + y / NORTH];

const HOSTS = ["https://v6.vbb.transport.rest", "https://v6.bvg.transport.rest"];
/**
 * The service takes the box only roughly and answers with vehicles from all over the city, trams and underground first.
 * With fewer results asked for, the S-Bahn and the buses would be cut off. A larger box makes the answer longer, but
 * brings nothing more near the park. One answer is about 140 kB on the way.
 */
const QUESTION = "north=52.5225&west=13.34&south=52.51&east=13.372&results=1000&duration=70&frames=10&polylines=true&pretty=false";
let host = 0;

/** Asks for everything that moves around the park now. When one address fails, the next question goes to the other. */
export async function askRadar(): Promise<Vehicle[]> {
  try {
    const response = await fetch(`${HOSTS[host]}/radar?${QUESTION}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Live traffic: HTTP ${response.status}`);
    return readRadar(await response.json());
  } catch (problem) {
    host = (host + 1) % HOSTS.length;
    throw problem;
  }
}
