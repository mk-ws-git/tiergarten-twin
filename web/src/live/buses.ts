/**
 * Buses on the streets around the park. The service estimates a place every few seconds for the next minute. Those places
 * lie on the bus's route, so here they are only joined, with a bend where the bus turns a corner between two of them.
 */
import { type Calling, FRESH, degrees, follow, type LonLat, metres, stepAt, type Vehicle } from "./radar.ts";

type Spot = [number, number];
const distance = (a: Spot, b: Spot) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mix = (a: Spot, b: Spot, share: number): Spot => [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])];

/**
 * Points between a and b for a way that comes from `before` and goes on to `after`. Both straights are drawn on until
 * they meet. Without a meeting point close by, the way from a to b is straight.
 */
export function bend(before: Spot, a: Spot, b: Spot, after: Spot): Spot[] {
  const [ux, uy, vx, vy] = [a[0] - before[0], a[1] - before[1], after[0] - b[0], after[1] - b[1]];
  const cross = ux * vy - uy * vx;
  const [u, v, gap] = [Math.hypot(ux, uy), Math.hypot(vx, vy), distance(a, b)];
  if (Math.abs(cross) < 0.12 * u * v) return [];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const [ahead, back] = [(dx * vy - dy * vx) / cross, (ux * dy - uy * dx) / cross];
  if (ahead <= 0 || back <= 0 || ahead * u > 1.3 * gap || back * v > 1.3 * gap) return [];
  const corner: Spot = [a[0] + ahead * ux, a[1] + ahead * uy];
  const [p, q] = [mix(a, corner, 0.8), mix(b, corner, 0.8)];
  return [1, 2, 3, 4, 5, 6, 7].map((i) => {
    const t = i / 8, [w0, w1, w2, w3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    return [0, 1].map((k) => w0 * a[k] + w1 * p[k] + w2 * q[k] + w3 * b[k]) as Spot;
  });
}

/** The way of one bus through its next minute, in metres. */
export class Route {
  private points: Spot[] = [];
  private along: number[] = [];
  /** Milliseconds after the question, and how far along the bus is then. */
  private times: { after: number; s: number }[] = [];

  constructor(steps: Vehicle["steps"]) {
    const stations: { spot: Spot; after: number[] }[] = [];
    for (const { at, after } of steps) {
      const spot = metres(at), last = stations.at(-1);
      if (last && distance(last.spot, spot) < 1) last.after.push(after);
      else stations.push({ spot, after: [after] });
    }
    stations.forEach(({ spot, after }, i) => {
      const [before, last, next] = [stations[i - 2], stations[i - 1], stations[i + 1]];
      if (before && next) for (const p of bend(before.spot, last.spot, spot, next.spot)) this.add(p);
      this.add(spot);
      for (const t of after) this.times.push({ after: t, s: this.along.at(-1)! });
    });
  }

  private add(spot: Spot): void {
    this.along.push(this.points.length ? this.along.at(-1)! + distance(this.points.at(-1)!, spot) : 0);
    this.points.push(spot);
  }

  get length(): number { return this.along.at(-1)!; }

  /** Metres along at a time after the question, and whether it stands. */
  when(after: number): { s: number; standing: boolean } {
    const i = this.times.findIndex((t) => t.after > after);
    if (i < 0) return { s: this.length, standing: true };
    if (i === 0) return { s: 0, standing: false };
    const [a, b] = [this.times[i - 1], this.times[i]];
    return { s: a.s + ((b.s - a.s) * (after - a.after)) / (b.after - a.after), standing: a.s === b.s };
  }

  /** Before the start and after the end, the way goes straight on. */
  at(s: number): Spot {
    const n = this.points.length;
    if (n === 1) return this.points[0];
    let i = this.along.findIndex((along) => along > s);
    if (i < 0) i = n - 1;
    i = Math.max(1, i);
    return mix(this.points[i - 1], this.points[i], (s - this.along[i - 1]) / (this.along[i] - this.along[i - 1]));
  }

  /** The closest place on the way, or null when it is further off than `reach` metres. */
  find([x, y]: Spot, reach: number): number | null {
    let best = { away: reach, s: null as number | null };
    for (let i = 1; i < this.points.length; i++) {
      const [a, b] = [this.points[i - 1], this.points[i]];
      const long = this.along[i] - this.along[i - 1];
      const share = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / long ** 2));
      const away = distance([x, y], mix(a, b, share));
      if (away < best.away) best = { away, s: this.along[i - 1] + share * long };
    }
    return best.s;
  }

  /** Puts what a bus has just driven in front, so that its rear stays on the old way. Returns how far along the last driven point is. */
  extendBack(driven: Spot[]): number {
    const [points, times] = [this.points, this.times];
    [this.points, this.along] = [[], []];
    for (const spot of driven) if (!this.points.length || distance(spot, this.points.at(-1)!) > 0.1) this.add(spot);
    const here = this.length;
    if (distance(points[0], this.points.at(-1)!) > 0.1) this.add(points[0]);
    const start = this.length;
    points.slice(1).forEach((spot) => this.add(spot));
    this.times = times.map(({ after, s }) => ({ after, s: s + start }));
    return here;
  }
}

export interface Bus extends Calling {
  middle: LonLat;
  /** Ends of the bus. Null while it has not moved since it came into view, because nothing tells which way it faces. */
  ends: { back: LonLat; front: LonLat } | null;
}

interface Known { vehicle: Vehicle; route: Route; s: number; heard: number; shownAt: number }

export const BUS_LENGTH = 12;
const AT_STOP = 45;   // metres between a standing bus and the point of its stop
/** Between Kemperplatz and the main station, lines run in the Tiergartentunnel under the park. This is its middle line as the service has it. */
const TUNNEL: Spot[] = ([[13.3712, 52.5113], [13.3706, 52.513], [13.3706, 52.515], [13.3716, 52.5163], [13.3716, 52.5221], [13.3695, 52.5241], [13.3679, 52.5262]] as LonLat[]).map(metres);
const TUNNEL_REACH = 45;

/** In the tunnel, not on a street that crosses above it: the bus also has to go along with it. */
function inTunnel(spot: Spot, ahead: Spot): boolean {
  return TUNNEL.slice(1).some((b, i) => {
    const a = TUNNEL[i], long = distance(a, b), length = distance(spot, ahead);
    const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const share = (spot[0] - a[0]) * dx + (spot[1] - a[1]) * dy;
    const away = Math.abs((spot[0] - a[0]) * dy - (spot[1] - a[1]) * dx);
    const along = Math.abs((ahead[0] - spot[0]) * dx + (ahead[1] - spot[1]) * dy) / (length || 1);
    return share >= 0 && share <= long && away < TUNNEL_REACH && along > 0.5;
  });
}

/** The service answers with buses from all over the city. Those near the park are kept. */
const around = ([lon, lat]: LonLat) => lon > 13.325 && lon < 13.392 && lat > 52.504 && lat < 52.5265;

/** Remembers the buses between two answers and says where each one is at any moment. */
export class Buses {
  private known = new Map<string, Known>();
  private heard = 0;

  /** Takes over an answer that came at `time`. Trains in it are passed over. */
  update(vehicles: Vehicle[], time: number): void {
    this.heard = time;
    const next = new Map<string, Known>();
    for (const vehicle of vehicles) {
      if (vehicle.product !== "bus" || !vehicle.steps.some(({ at }) => around(at))) continue;
      const route = new Route(vehicle.steps);
      const old = this.known.get(vehicle.id);
      const shown = old && old.route.at(old.s);
      let s = NaN;
      if (old && shown) {
        // It goes on from where it is shown: from that place on the new way, or from behind its start
        const found = route.find(shown, 25);
        if (found) s = found;
        else if (distance(shown, route.at(0)) < 100) s = route.extendBack([12, 8, 4, 0].map((metres) => old.route.at(old.s - metres)));
      }
      next.set(vehicle.id, { vehicle, route, s, heard: time, shownAt: old?.shownAt ?? time });
    }
    this.known = next;
  }

  at(now: number): Bus[] {
    if (now - this.heard > FRESH) return [];
    return [...this.known.values()].flatMap((known) => {
      const { vehicle, route, heard } = known;
      const aim = route.when(now - heard);
      known.s = follow(known.s, aim.s, Math.max(0, now - known.shownAt) / 1000);
      known.shownAt = now;
      const spot = route.at(known.s);
      const [back, front] = [route.at(known.s - BUS_LENGTH / 2), route.at(known.s + BUS_LENGTH / 2)];
      if (inTunnel(spot, front)) return [];
      const leg = stepAt(vehicle, now - heard).leg;
      const calls = leg ? leg.map((i) => vehicle.stops[i]) : [];
      const standing = aim.standing ? calls.find((stop) => distance(metres(stop.at), spot) < AT_STOP) ?? null : null;
      const next = calls.at(-1) ?? null;
      return [{ vehicle, middle: degrees(spot), ends: route.length > 1 ? { back: degrees(back), front: degrees(front) } : null, standing, next: next === standing ? null : next }];
    });
  }
}
