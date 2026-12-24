/** Small picture sums on plain arrays, row by row. They have no imports, so the tests can run them directly. */

/** Metres from each cell to the nearest edge of the shape: positive inside, negative outside, cut off at `most`. */
export function edgeDistance(inside: Uint8Array, width: number, height: number, cell: number, most: number): Float32Array {
  const to = (wanted: number) => {
    const d = Float32Array.from(inside, (v) => (v === wanted ? 0 : most + cell));
    const diagonal = cell * Math.SQRT2;
    // One sweep down and one up carry the distance from cell to cell
    const sweep = (from: number, end: number, step: number) => {
      for (let y = from; y !== end; y += step) {
        for (let x = step > 0 ? 0 : width - 1; x >= 0 && x < width; x += step) {
          const i = y * width + x;
          let best = d[i];
          if (best === 0) continue;
          const back = x - step;
          if (back >= 0 && back < width) best = Math.min(best, d[i - step] + cell);
          const above = i - step * width;
          if (y !== from) {
            best = Math.min(best, d[above] + cell);
            if (x > 0) best = Math.min(best, d[above - 1] + diagonal);
            if (x < width - 1) best = Math.min(best, d[above + 1] + diagonal);
          }
          d[i] = best;
        }
      }
    };
    sweep(0, height, 1);
    sweep(height - 1, -1, -1);
    return d;
  };
  const [out, into] = [to(1), to(0)];
  // The edge runs between two cells, half a cell from the middle of each
  return out.map((away, i) => (inside[i] ? Math.min(most, into[i] - cell / 2) : -Math.min(most, away - cell / 2)));
}

/** The mean of each cell's surroundings, which rounds off corners. */
export function soften(values: Float32Array, width: number, height: number, reach: number): Float32Array {
  const pass = (from: Float32Array, lines: number, length: number, line: number, step: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const at = (k: number) => from[l * line + Math.min(length - 1, Math.max(0, k)) * step];
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += at(k);
      for (let k = 0; k < length; k++) {
        to[l * line + k * step] = sum / (2 * reach + 1);
        sum += at(k + reach + 1) - at(k - reach);
      }
    }
    return to;
  };
  return pass(pass(values, height, width, width, 1), width, height, 1, width);
}

/** Smooth noise from 0 to 1 that repeats without a seam. Each octave doubles the number of waves. */
export function tileNoise(size: number, waves: number, octaves: number, seed: number): Float32Array {
  const dice = (x: number, y: number, o: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + (seed + o) * 74.7) * 43758.5453; return n - Math.floor(n); };
  const out = new Float32Array(size * size);
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = waves * 2 ** o;
    const share = 0.55 ** o;
    total += share;
    const lattice = Float32Array.from({ length: n * n }, (_, i) => dice(i % n, Math.floor(i / n), o));
    for (let y = 0; y < size; y++) {
      const v = (y / size) * n;
      const [j, b] = [Math.floor(v), v % 1];
      const t = b * b * (3 - 2 * b);
      for (let x = 0; x < size; x++) {
        const u = (x / size) * n;
        const [i, a] = [Math.floor(u), u % 1];
        const s = a * a * (3 - 2 * a);
        const [i2, j2] = [(i + 1) % n, (j + 1) % n];
        const top = lattice[j * n + i] * (1 - s) + lattice[j * n + i2] * s;
        const low = lattice[j2 * n + i] * (1 - s) + lattice[j2 * n + i2] * s;
        out[y * size + x] += share * (top * (1 - t) + low * t);
      }
    }
  }
  // Stretch to the full range, because sums of noise crowd around the middle
  let [least, most] = [Infinity, -Infinity];
  for (const v of out) { least = Math.min(least, v); most = Math.max(most, v); }
  return out.map((v) => (v - least) / (most - least));
}
