/**
 * Trains on the Stadtbahn, the raised railway north of the park. Where a train is between two stations is estimated:
 * it leaves at the reported time, speeds up, runs, brakes and arrives at the reported time. Where the times are missing,
 * the service's own estimate counts. Nothing is drawn from the timetable alone.
 */
import { load } from "../data/data.ts";
import type { TrackFile } from "../scene/railway.ts";
import { type Calling, FRESH, follow, legsOf, type LonLat, metres, type Rail, stepAt, type Vehicle } from "./radar.ts";

type Use = TrackFile["tracks"][number]["use"];

/**
 * The line beyond both ends of the drawn tracks, as in OpenStreetMap, so that trains can come from the
 * next stations outside: Charlottenburg and Savignyplatz, Hackescher Markt to Ostbahnhof.
 */
const WEST: LonLat[] = [[13.3033, 52.505], [13.3153, 52.5054], [13.3201, 52.5052], [13.3274, 52.5047], [13.3293, 52.5051], [13.3305, 52.5058]];
const BEYOND_EAST: LonLat[] = [[13.3909, 52.5202], [13.3943, 52.5208], [13.3975, 52.5222], [13.4015, 52.5226], [13.4058, 52.5234], [13.4088, 52.5228],
  [13.4124, 52.5208], [13.4155, 52.5178], [13.4182, 52.5148], [13.4252, 52.5122], [13.4322, 52.5117]];

const NEAR_LINE = 200;      // metres that a station's middle may lie beside its track
const NEAR_REPORT = 120;    // and the service's estimate

export class Track {
  readonly id: string;
  readonly use: Use;
  /** Metres along the line at every point, from Charlottenburg on. The drawn part lies between `from` and `to`. */
  private along: number[] = [0];
  private points: number[][];
  private drawn: [number, number];
  readonly from: number;
  readonly to: number;

  constructor({ id, use, line }: TrackFile["tracks"][number]) {
    this.id = id;
    this.use = use;
    const height = (p: LonLat, z: number) => [...p, z];
    const west = WEST.filter(([lon]) => lon < line[0][0]), east = BEYOND_EAST.filter(([lon]) => lon > line.at(-1)![0]);
    this.points = [...west.map((p) => height(p, line[0][2])), ...line, ...east.map((p) => height(p, line.at(-1)![2]))];
    for (let i = 1; i < this.points.length; i++) {
      const [a, b] = [metres(this.points[i - 1]), metres(this.points[i])];
      this.along.push(this.along[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.drawn = [west.length, west.length + line.length];
    this.from = this.along[west.length];
    this.to = this.along[west.length + line.length - 1];
  }

  /** Longitude, latitude and height of the rail. */
  at(s: number): [number, number, number] {
    let [low, high] = [0, this.along.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.along[middle] <= s) low = middle; else high = middle;
    }
    const share = Math.min(1, Math.max(0, (s - this.along[low]) / (this.along[high] - this.along[low] || 1)));
    const [a, b] = [this.points[low], this.points[high]];
    return [0, 1, 2].map((k) => a[k] + share * (b[k] - a[k])) as [number, number, number];
  }

  /** The drawn part, for the flat map. */
  line(): LonLat[] {
    return this.points.slice(...this.drawn).map(([lon, lat]) => [lon, lat]);
  }

  /** The closest place on the line, or null when it is further away than `reach`. */
  find(at: LonLat, reach: number): number | null {
    const [x, y] = metres(at);
    let best = { away: reach, s: null as number | null };
    for (let i = 1; i < this.points.length; i++) {
      const [a, b] = [metres(this.points[i - 1]), metres(this.points[i])];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const length = dx * dx + dy * dy;
      if (!length) continue;
      const share = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / length));
      const away = Math.hypot(x - a[0] - share * dx, y - a[1] - share * dy);
      if (away < best.away) best = { away, s: this.along[i - 1] + share * Math.sqrt(length) };
    }
    return best.s;
  }
}

/** Share of the way covered `time` seconds after leaving, for a run of `total` seconds from standstill to standstill. */
export function covered(time: number, total: number): number {
  if (time <= 0 || total <= 0) return time > 0 ? 1 : 0;
  if (time >= total) return 1;
  const change = Math.min(25, 0.35 * total);   // seconds for speeding up, and as many for braking
  const speed = 1 / (total - change);
  if (time < change) return (speed * time * time) / (2 * change);
  if (time > total - change) return 1 - (speed * (total - time) ** 2) / (2 * change);
  return speed * (time - change / 2);
}

export interface Train extends Calling {
  track: Track;
  /** Metres along the track to the middle of the train, and the way it goes: 1 east, -1 west. */
  s: number;
  way: 1 | -1;
}

interface Known { vehicle: Vehicle; track: Track; way: 1 | -1; s: number; heard: number; shownAt: number }

const DWELL = 30_000;        // where arrival and departure are the same minute, a train stands about this long
const PLATFORMS_BELOW = 8;   // Hauptbahnhof: platforms 1 to 8 lie in the tunnel, 11 to 16 on the viaduct
const useOf = ({ product }: Vehicle): Use => (product === "suburban" ? "sbahn" : "mainline");

/** Remembers the trains between two answers and says where each one is at any moment. */
export class Fleet {
  readonly tracks: Track[];
  private known = new Map<string, Known>();
  private heard = 0;

  constructor(file: TrackFile) {
    this.tracks = file.tracks.map((t) => new Track(t));
  }

  /** The right-hand track of its kind: southern to the east, northern to the west. */
  private trackFor(use: Use, way: 1 | -1): Track | null {
    const [a, b] = this.tracks.filter((t) => t.use === use);
    if (!a || !b) return a ?? null;
    const s = (a.from + a.to) / 2;
    const [here, ahead] = [metres(a.at(s)), metres(a.at(s + 5))];
    const beside = metres(b.at(b.find([a.at(s)[0], a.at(s)[1]], 100) ?? s));
    const left = (ahead[0] - here[0]) * (beside[1] - here[1]) - (ahead[1] - here[1]) * (beside[0] - here[0]) > 0;   // is b left of a?
    return left === (way > 0) ? a : b;
  }

  /** Takes over an answer that came at `time`. Buses in it are passed over. */
  update(vehicles: Vehicle[], time: number): void {
    this.heard = time;
    const next = new Map<string, Known>();
    for (const vehicle of vehicles) {
      if (vehicle.product === "bus" || this.below(vehicle)) continue;
      const old = this.known.get(vehicle.id);
      const way = this.wayOf(vehicle) ?? old?.way;
      const track = way && this.trackFor(useOf(vehicle), way);
      // The tunnel lines cross here at right angles. Their trains are away from the viaduct, or stop away from it
      if (!way || !track || track.find(vehicle.steps[0].at, NEAR_REPORT) === null) continue;
      next.set(vehicle.id, { vehicle, track, way, heard: time, s: old?.track === track ? old.s : NaN, shownAt: old?.shownAt ?? time });
    }
    this.known = next;
  }

  private below(train: Vehicle): boolean {
    return legsOf(train).flat().map((i) => train.stops[i]).some(({ name, platform }) => /hauptbahnhof/i.test(name) && Number.parseInt(platform ?? "99", 10) <= PLATFORMS_BELOW);
  }

  private wayOf(train: Vehicle): 1 | -1 | null {
    const line = this.tracks.find((t) => t.use === useOf(train));
    if (!line) return null;
    for (const [a, b] of legsOf(train)) {
      const [start, end] = [train.stops[a].at, train.stops[b].at];
      const [from, to] = [line.find(start, NEAR_LINE), line.find(end, NEAR_LINE)];
      if (from !== null && to !== null && from !== to) return to > from ? 1 : -1;
      // One end lies far outside, such as Spandau. Its longitude tells the direction, unless it lies north or south
      const [[x0, y0], [x1, y1]] = [metres(start), metres(end)];
      if (Math.abs(x1 - x0) > Math.abs(y1 - y0)) return x1 > x0 ? 1 : -1;
    }
    return null;
  }

  /** Where the train would be by its times. Null where they do not cover this moment. */
  private byTimes({ vehicle, track }: Known, now: number): Pick<Train, "s" | "standing" | "next"> | null {
    const { stops } = vehicle;
    for (const [a, b] of legsOf(vehicle)) {
      const [start, end] = [stops[a], stops[b]];
      const [from, to] = [track.find(start.at, NEAR_LINE), track.find(end.at, NEAR_LINE)];
      const [leaves, arrives] = [start.departure ?? start.arrival, end.arrival ?? end.departure];
      if (from === null || to === null || leaves === null || arrives === null || arrives <= leaves) return null;
      if (now < leaves) return { s: from, standing: start, next: end };
      const stay = end.departure === null ? 0 : Math.max(0, DWELL - (end.departure - arrives));
      const total = Math.max(0.6 * (arrives - leaves), arrives - leaves - stay);
      if (now < leaves + total) return { s: from + (to - from) * covered((now - leaves) / 1000, total / 1000), standing: null, next: end };
      if (now < (end.departure ?? Infinity)) return { s: to, standing: end, next: null };
    }
    return null;
  }

  /** Where the service itself puts it. */
  private byService({ vehicle, track, heard, s }: Known, now: number): Pick<Train, "s" | "standing" | "next"> {
    const { stops, steps } = vehicle;
    const places = steps.map((step) => track.find(step.at, NEAR_REPORT));
    const i = steps.indexOf(stepAt(vehicle, now - heard));
    const [from, to] = [places[i] ?? s, places[i + 1] ?? places[i] ?? s];
    const share = i + 1 < steps.length ? (now - heard - steps[i].after) / (steps[i + 1].after - steps[i].after) : 0;
    const leg = steps[i].leg;
    return { s: from + (to - from) * Math.max(0, share), standing: null, next: leg && stops[leg[1]] };
  }

  at(now: number): Train[] {
    if (now - this.heard > FRESH) return [];
    return [...this.known.values()].map((known) => {
      const aim = this.byTimes(known, now) ?? this.byService(known, now);
      const { track, way, vehicle } = known;
      known.s = way * follow(way * known.s, way * aim.s, Math.max(0, now - known.shownAt) / 1000);
      known.shownAt = now;
      return { ...aim, s: known.s, vehicle, track, way };
    });
  }
}

export const loadTracks = () => load<TrackFile>("rail_tracks.json");

/** Cars per train and their length in metres. The data does not say which train runs, so these are usual ones. */
export const CARS: Record<Rail, { cars: number; length: number }> = {
  suburban: { cars: 8, length: 18.4 }, regional: { cars: 5, length: 26 }, express: { cars: 7, length: 28.7 },
};
export const trainLength = ({ product }: Vehicle) => CARS[product as Rail].cars * CARS[product as Rail].length;
export const COLOURS: Record<Rail, string> = { suburban: "#c8641e", regional: "#c4122f", express: "#4a4f57" };
