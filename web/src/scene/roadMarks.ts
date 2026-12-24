/** Dashed lines between the lanes of larger roads. The map data has no lanes, so number and place are illustrative. */
import { boxOf, closest, type Spot } from "../walk/walk.ts";

interface Road { line: Spot[]; width: number }

const LANE = 3.3;          // usual width of a lane in metres
const MARKED = 9;          // narrower roads carry no lines
const DASH = 3;
const EVERY = 9;           // from one dash to the next
const SQUARE = 60;

/** Does the road go on in the other one, rather than cross it? */
function goesOn(own: Road, other: Road): boolean {
  const ends = ({ line }: Road): [Spot, Spot][] => [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]];
  return ends(own).some(([a, inner]) => ends(other).some(([b, next]) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.6) return false;
    const [ux, uy, vx, vy] = [a[0] - inner[0], a[1] - inner[1], next[0] - b[0], next[1] - b[1]];
    return ux * vx + uy * vy > 0.9 * Math.hypot(ux, uy) * Math.hypot(vx, vy);
  }));
}

/** Dashes along the road, but none where another road crosses, joins or overlaps it. */
export function laneMarks(roads: Road[]): [Spot, Spot][] {
  const squares = new Map<string, Road[]>();
  const cell = (v: number) => Math.floor(v / SQUARE);
  for (const road of roads) {
    if (road.width < 5 || road.line.length < 2) continue;   // driveways do not interrupt the lines
    const [w, s, e, n] = boxOf(road.line);
    for (let i = cell(w - 10); i <= cell(e + 10); i++) for (let j = cell(s - 10); j <= cell(n + 10); j++) {
      const list = squares.get(`${i} ${j}`);
      if (list) list.push(road); else squares.set(`${i} ${j}`, [road]);
    }
  }
  const marks: [Spot, Spot][] = [];
  for (const road of roads) {
    if (road.width < MARKED || road.line.length < 2) continue;
    const lanes = Math.max(2, Math.round(road.width / LANE));
    const following = new Map<Road, boolean>();
    const clear = (at: Spot) => (squares.get(`${cell(at[0])} ${cell(at[1])}`) ?? []).every((other) => {
      if (other === road) return true;
      if (!following.has(other)) following.set(other, goesOn(road, other));
      if (following.get(other)) return true;
      return other.line.every((to, i) => {
        if (!i) return true;
        const [x, y] = closest(at, other.line[i - 1], to);
        return Math.hypot(x - at[0], y - at[1]) > other.width / 2 + 0.6;
      });
    });
    let next = EVERY / 2;   // metres to the next dash
    for (let i = 1; i < road.line.length; i++) {
      const [a, b] = [road.line[i - 1], road.line[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (long < 0.01) continue;
      const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      for (; next + DASH <= long; next += EVERY) {
        for (let k = 1; k < lanes; k++) {
          const side = (k / lanes - 0.5) * road.width;
          const at = (along: number): Spot => [a[0] + dx * along - dy * side, a[1] + dy * along + dx * side];
          const dash: [Spot, Spot] = [at(next), at(next + DASH)];
          if (dash.every(clear)) marks.push(dash);
        }
      }
      next = Math.max(0, next - long);
    }
  }
  return marks;
}
