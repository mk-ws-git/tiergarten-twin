import { t } from "../i18n/language.ts";

/** Where a walker can go. Works in metres east and north of the scene's origin and knows nothing about drawing. */
export type Spot = [number, number];
export type Area = Spot[][];   // outer ring, then holes

export interface Ground {
  buildings: Area[];
  water: Area[];
  paths: { line: Spot[]; width: number; name?: string }[];
  trunks: { x: number; y: number; radius: number }[];
  /** Is there a bridge at this spot? */
  bridged?: (spot: Spot) => boolean;
}

const CELL = 12;
const OPEN = 45;     // metres of free view that a walk should begin with
const SEARCH = 200;  // and how far from the wanted spot it may begin for that
const BANK = 2.5;    // from the water, so that it does not begin on steps that lead into a lake
const BODY = 0.35;   // a walker's own half width

export function inside([x, y]: Spot, area: Area): boolean {
  let within = false;
  for (const ring of area) {   // a hole flips the answer back
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within;
    }
  }
  return within;
}

/** Bounding box as west, south, east, north. */
export function boxOf(line: Spot[]): [number, number, number, number] {
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of line) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
  return box;
}

/** Closest point to p on the stretch from a to b. */
export function closest(p: Spot, a: Spot, b: Spot): Spot {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return [a[0] + t * dx, a[1] + t * dy];
}

/** Compass direction from one spot to another, in degrees clockwise from north. */
export const direction = (from: Spot, to: Spot) => ((Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI + 360) % 360;

export class WalkWorld {
  private solid: { area: Area; box: number[] }[];
  private water: { area: Area; box: number[] }[];
  private trunks = new Map<string, Ground["trunks"]>();
  private limits: number[];

  private ground: Ground;

  constructor(ground: Ground) {
    this.ground = ground;
    const boxed = (area: Area) => ({ area, box: box(area[0]) });
    this.solid = ground.buildings.map(boxed);
    this.water = ground.water.map(boxed);
    for (const trunk of ground.trunks) {
      const key = `${Math.floor(trunk.x / CELL)} ${Math.floor(trunk.y / CELL)}`;
      if (!this.trunks.has(key)) this.trunks.set(key, []);
      this.trunks.get(key)!.push(trunk);
    }
    const [west, south, east, north] = box(ground.paths.flatMap((p) => p.line));
    this.limits = [west - 60, south - 60, east + 60, north + 60];
  }

  blocked(spot: Spot): boolean {
    const [x, y] = spot;
    const [west, south, east, north] = this.limits;
    if (x < west || x > east || y < south || y > north) return true;
    const hit = ({ area, box: [w, s, e, n] }: { area: Area; box: number[] }) => x >= w && x <= e && y >= s && y <= n && inside(spot, area);
    if (this.solid.some(hit)) return true;
    if (this.water.some(hit) && !this.onPath(spot) && !this.ground.bridged?.(spot)) return true;   // bridges carry ways over water
    return this.trunkAt(spot);
  }

  /** Over water or right at its edge, also on a bridge or a jetty. */
  private wet([x, y]: Spot): boolean {
    return this.water.some(({ area, box: [w, s, e, n] }) => x >= w - BANK && x <= e + BANK && y >= s - BANK && y <= n + BANK
      && (inside([x, y], area) || area.some((ring) => ring.some((end, i) => {
        const [nx, ny] = closest([x, y], ring[(i || ring.length) - 1], end);
        return Math.hypot(nx - x, ny - y) < BANK;
      }))));
  }

  private trunkAt([x, y]: Spot): boolean {
    const [cx, cy] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cy - 1; j <= cy + 1; j++) {
        if (this.trunks.get(`${i} ${j}`)?.some((t) => Math.hypot(t.x - x, t.y - y) < t.radius + BODY)) return true;
      }
    }
    return false;
  }

  /** One step. A walker slides along what is in the way, and can always leave a blocked spot. */
  step(from: Spot, dx: number, dy: number): Spot {
    const stuck = this.blocked(from);
    for (const to of [[from[0] + dx, from[1] + dy], [from[0] + dx, from[1]], [from[0], from[1] + dy]] as Spot[]) {
      if (stuck || !this.blocked(to)) return to;
    }
    return from;
  }

  /** The closest free spot on a path over dry ground, and the direction of the path there. */
  nearestPath(spot: Spot): { spot: Spot; heading: number; away: number } {
    let best = { spot, heading: 0, away: Infinity };
    for (const { line } of this.ground.paths) {
      for (let i = 1; i < line.length; i++) {
        const on = closest(spot, line[i - 1], line[i]);
        const away = Math.hypot(on[0] - spot[0], on[1] - spot[1]);
        if (away < best.away && !this.blocked(on) && !this.wet(on)) best = { spot: on, heading: direction(line[i - 1], line[i]), away };
      }
    }
    return best;
  }

  /** Metres a walker sees ahead, up to `far`, before a wall or a trunk in the way fills the view. */
  sight([x, y]: Spot, heading: number, far: number): number {
    const angle = (heading * Math.PI) / 180;
    for (let away = 1; away < far; away++) {
      // The strip widens with the distance, as the view does
      for (const aside of [0, -0.2 * away, 0.2 * away]) {
        const spot: Spot = [x + Math.sin(angle) * away + Math.cos(angle) * aside, y + Math.cos(angle) * away - Math.sin(angle) * aside];
        if (this.solid.some(({ area, box: [w, s, e, n] }) => spot[0] >= w && spot[0] <= e && spot[1] >= s && spot[1] <= n && inside(spot, area))) return away;
        if (away < 9 && aside === 0 && this.trunkAt(spot)) return away;
      }
    }
    return far;
  }

  /** A free spot on a path near here with an open view along the path, as close to the wanted direction as it allows. */
  viewpoint(from: Spot, wanted: number): { spot: Spot; heading: number } {
    const near = this.nearestPath(from);
    const ways = (way: number) => (Math.cos(((way - wanted) * Math.PI) / 180) < 0 ? [(way + 180) % 360, way] : [way, (way + 180) % 360]);
    const spots = [near];
    for (const { line } of this.ground.paths) {
      for (let i = 1; i < line.length; i++) {
        const away = Math.hypot(line[i][0] - from[0], line[i][1] - from[1]);
        if (away < SEARCH) spots.push({ spot: line[i], heading: direction(line[i - 1], line[i]), away });
      }
    }
    for (const { spot, heading } of spots.sort((a, b) => a.away - b.away)) {
      const open = ways(heading).find((way) => this.sight(spot, way, OPEN) >= OPEN);
      if (open !== undefined && !this.blocked(spot) && !this.wet(spot)) return { spot, heading: open };
    }
    return { spot: near.spot, heading: ways(near.heading)[0] };
  }

  /**
   * Where a walker is, in words: the named path under their feet, else a landmark or named path close by.
   * A landmark lists its place, or all corners of its outline.
   */
  placeName(spot: Spot, landmarks: { name: string; at: Spot[]; reach: number }[]): string | null {
    const paths = this.ground.paths.filter((p) => p.name).map(({ name, line, width }) => ({
      name: name!, width,
      away: line.reduce((best, end, i) => {
        const on = i ? closest(spot, line[i - 1], end) : end;
        return Math.min(best, Math.hypot(on[0] - spot[0], on[1] - spot[1]));
      }, Infinity),
    })).sort((a, b) => a.away - b.away);
    if (paths[0] && paths[0].away < paths[0].width / 2 + 2) return paths[0].name;
    const mark = landmarks.map(({ name, at, reach }) => ({ name, share: Math.min(...at.map(([x, y]) => Math.hypot(x - spot[0], y - spot[1]))) / reach }))
      .sort((a, b) => a.share - b.share)[0];
    if (mark && mark.share < 1) return t("Near {name}", { name: t(mark.name) });
    return paths[0] && paths[0].away < 90 ? t("Near {name}", { name: paths[0].name }) : null;
  }

  private onPath(spot: Spot): boolean {
    return this.ground.paths.some(({ line, width }) => line.some((end, i) => {
      if (i === 0) return false;
      const on = closest(spot, line[i - 1], end);
      return Math.hypot(on[0] - spot[0], on[1] - spot[1]) < width / 2 + 0.3;
    }));
  }
}

function box(ring: Spot[]): number[] {
  const out = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring) {
    out[0] = Math.min(out[0], x); out[1] = Math.min(out[1], y);
    out[2] = Math.max(out[2], x); out[3] = Math.max(out[3], y);
  }
  return out;
}
