/**
 * Prepares the city's building model for drawing. The file holds bare triangles; to lay windows out
 * evenly, the shader must know how wide and how high the wall is on which it draws.
 */

/** Id, height, name, kind, roof colour from the aerial photo, whose look it shares, height estimated? */
export type BuildingRecord = [string, number, string | null, Kind, string, number, 0 | 1];
/** Both texts are packed. The vertices have four columns: east, north and up in steps of `step_m`, and the building's number. */
export interface BuildingFile { step_m: number; vertices: string; triangles: string; buildings: BuildingRecord[] }
/** home, office, public building, hall, church, canopy, memorial, bridge, small structure */
export type Kind = "h" | "o" | "p" | "l" | "k" | "c" | "m" | "b" | "s";
export const KINDS = "hoplkcmbs";

export interface Walls {
  /** East, north, up in file steps, and the building's number. */
  corners: Int16Array;
  /** Place along the wall, width, top and bottom of the wall in file steps. Width 0 marks a roof. */
  walls: Int16Array;
  index: Uint32Array;
}

/** Steeper than this, a surface is a wall. */
const WALL = 0.2;

/** Reads numbers that `squeeze` in the pipeline packed: steps from one to the next, column by column, with equal bytes together. One row per entry. */
export function unsqueeze(text: string, columns: number): Int32Array {
  const bytes = atob(text);
  const count = bytes.length / 4;
  const rows = count / columns;
  const out = new Int32Array(count);
  for (let c = 0, i = 0; c < columns; c++) {
    let value = 0;
    for (let row = 0; row < rows; row++, i++) {
      const whole = bytes.charCodeAt(i) | (bytes.charCodeAt(count + i) << 8) | (bytes.charCodeAt(2 * count + i) << 16) | (bytes.charCodeAt(3 * count + i) << 24);
      value += (whole >>> 1) ^ -(whole & 1);
      out[row * columns + c] = value;
    }
  }
  return out;
}

export function layOutWalls(vertices: Int32Array, triangles: Int32Array, gone: Set<number>): Walls {
  const corners: number[] = [];
  const walls: number[] = [];
  const index: number[] = [];
  const at = (corner: number, axis: number) => vertices[4 * corner + axis];
  const normal = (t: number): [number, number, number] => {
    const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const [ux, uy, uz] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)];
    const [vx, vy, vz] = [at(c, 0) - at(a, 0), at(c, 1) - at(a, 1), at(c, 2) - at(a, 2)];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
  };

  /** One flat surface: triangles from `from` up to `to`. */
  const surface = (from: number, to: number, [nx, ny, nz]: [number, number, number]) => {
    const flat = Math.hypot(nx, ny);
    const isWall = Math.abs(nz) < WALL;
    const along = (corner: number) => (at(corner, 1) * nx - at(corner, 0) * ny) / flat;
    let [start, end, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
    if (isWall) {
      for (let i = from; i < to; i++) {
        const [u, z] = [along(triangles[i]), at(triangles[i], 2)];
        start = Math.min(start, u);
        end = Math.max(end, u);
        bottom = Math.min(bottom, z);
        top = Math.max(top, z);
      }
      top = Math.min(top, eaves(triangles, from, to, along, (corner) => at(corner, 2), bottom));
    }
    const known = new Map<number, number>();
    for (let i = from; i < to; i++) {
      const corner = triangles[i];
      let place = known.get(corner);
      if (place === undefined) {
        place = corners.length / 4;
        known.set(corner, place);
        corners.push(at(corner, 0), at(corner, 1), at(corner, 2), at(corner, 3));
        if (isWall) walls.push(Math.round(along(corner) - start), Math.max(1, Math.round(end - start)), top, bottom);
        else walls.push(0, 0, 0, 0);
      }
      index.push(place);
    }
  };

  // The triangles of one surface follow each other in the file
  let from = 0;
  let way: [number, number, number] = [0, 0, 0];
  let seen = new Set<number>();
  for (let t = 0; t <= triangles.length; t += 3) {
    const last = t === triangles.length;
    const next = last ? way : normal(t);
    const joined = !last && next[0] * way[0] + next[1] * way[1] + next[2] * way[2] > 0.999
      && (seen.has(triangles[t]) || seen.has(triangles[t + 1]) || seen.has(triangles[t + 2]));
    if (!joined) {
      if (t > from && !gone.has(at(triangles[from], 3))) surface(from, t, way);
      from = t;
      way = next;
      seen = new Set();
    }
    if (!last) for (let k = 0; k < 3; k++) seen.add(triangles[t + k]);
  }
  return { corners: Int16Array.from(corners), walls: Int16Array.from(walls), index: Uint32Array.from(index) };
}

/** Where a sloping edge begins: under a gable, windows end at the eaves. Infinity for a level top. */
function eaves(triangles: Int32Array, from: number, to: number, along: (c: number) => number, up: (c: number) => number, bottom: number): number {
  const edges = new Map<string, [number, number]>();
  for (let i = from; i < to; i++) {
    const [a, b] = [triangles[i], triangles[i % 3 === 2 ? i - 2 : i + 1]];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!edges.delete(key)) edges.set(key, [a, b]);   // an edge inside the surface comes twice
  }
  let lowest = Infinity;
  for (const [a, b] of edges.values()) {
    const low = Math.min(up(a), up(b));
    if (Math.abs(up(a) - up(b)) > 3 && Math.abs(along(a) - along(b)) > 5 && low > bottom + 10) lowest = Math.min(lowest, low);
  }
  return lowest;
}
