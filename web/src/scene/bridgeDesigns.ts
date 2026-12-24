/** What only one bridge has, such as the lions of the Löwenbrücke. docs/bridges.md names the photos and drawings behind each. */
import type { Spot } from "../walk/walk.ts";
import { BLUE_IRON, GOLD, GOLDEN, GREEN_STEEL, GREY_STEEL, GREY_STONE, IRON, LAMP_GLASS, PALE_STONE, PALE_YELLOW, RED_BRICK, RED_SANDSTONE, RED_SANDSTONE_LIGHT, RENDER, SANDSTONE, TIMBER, Works, YELLOW_BRICK, bowed, lamp, openings } from "./bridgeParts.ts";
import { wing } from "./figures.ts";
import { type Paint, type Point, Sculptor } from "./sculpt.ts";

/** A sitting lion, about 1.5 m tall, that looks towards -y. Its mouth is at 1.17 m. */
function lion(s: Sculptor, at: Point, turn: number, size: number, paint: Paint, winged = false): void {
  s.within(at, turn, size, () => {
    s.loft([[0, 0.4, 0.56], [0.09, 0.4, 0.56]], paint, { sides: 12 });
    s.limb([[0, 0.3, 0.42], [0, 0.12, 0.68], [0, -0.1, 0.92]], [0.29, 0.26, 0.27], paint, 12);
    s.ball([0, -0.2, 0.8], [0.23, 0.2, 0.26], paint, 12);
    s.both(() => {
      s.ball([0.2, 0.22, 0.33], [0.17, 0.3, 0.25], paint, 10);                                            // haunch
      s.limb([[0.27, 0.06, 0.2], [0.29, -0.02, 0.13], [0.29, -0.2, 0.13]], [0.1, 0.075, 0.07], paint, 7);   // hind paw
      s.limb([[0.16, -0.22, 0.8], [0.17, -0.33, 0.45], [0.17, -0.36, 0.16]], [0.13, 0.085, 0.07], paint, 8);
      s.ball([0.17, -0.43, 0.13], [0.085, 0.13, 0.06], paint, 8);
      s.ball([0.1, -0.33, 1.42], [0.05, 0.035, 0.06], paint, 6);                                          // ear
      if (winged) wing(s, [0.2, 0.1, 0.85], 0.95, 62, 0.25, paint);
    });
    s.ball([0, -0.33, 1.25], [0.165, 0.18, 0.18], paint, 12);
    s.limb([[0, -0.42, 1.24], [0, -0.55, 1.2]], [0.1, 0.075], paint, 8);
    s.ball([0, -0.52, 1.12], [0.07, 0.09, 0.035], paint, 7);
    // The mane: locks in rows around face, neck and chest
    for (let row = 0; row < 4; row++) for (let k = 0; k < 11; k++) {
      const angle = ((k + (row % 2) / 2) / 11) * 2 * Math.PI;
      const [r, y, z] = [0.17 + row * 0.035, -0.31 + row * 0.1, 1.24 - row * 0.09];
      s.ball([r * Math.cos(angle), y - 0.05 * Math.sin(angle), z + r * 1.05 * Math.sin(angle)], [0.075, 0.085, 0.1], paint, 5);
    }
    s.limb([[0.05, 0.55, 0.16], [0.3, 0.55, 0.14], [0.42, 0.3, 0.14], [0.4, 0.12, 0.17]], [0.055, 0.045, 0.045, 0.07], paint, 6);
  });
}

/* ---------- What only one bridge has ---------- */

/** Hesse and Tieck, 1838, rebuilt 2025: a timber deck on wire ropes, held in the mouths of four lions. */
export function lionBridge(w: Works): void {
  const { s, top, size } = w;
  const half = size.length / 2;
  const plinth = size.end + 0.72;
  const seat = half + 1.05;
  w.sides((edge, out) => {
    const y = edge + out * 0.42;
    for (const way of [-1, 1]) {
      const [a, b, c] = [way * half, way * (half + 2.2), way * (half + 4.7)];
      s.block([a, y - 0.5, 0], [b, y + 0.5, plinth - 0.12], RENDER);
      s.block([a - way * 0.07, y - 0.57, plinth - 0.12], [b + way * 0.07, y + 0.57, plinth], PALE_STONE);
      s.block([b, y - 0.5, 0], [c, y + 0.5, plinth - 0.5], RENDER);
      s.block([b, y - 0.57, plinth - 0.5], [c + way * 0.07, y + 0.57, plinth - 0.38], PALE_STONE);
      lion(s, [way * seat, y, plinth], way * -90, 1.05, GOLDEN);
      // From the back of the lion the rope runs down into the ground
      w.bar([way * (seat + 0.45), y, plinth + 0.5], [way * (half + 2.1), y, plinth], 0.03, PALE_YELLOW, 4);
    }
    const mouth = { x: seat - 0.6, z: plinth + 1.22 };
    const low = size.middle + 0.5;
    const rope = (x: number) => low + (mouth.z - low) * (x / mouth.x) ** 2;
    for (const shift of [-0.05, 0.05]) w.line(-mouth.x, mouth.x, y + shift, rope, 0.022, PALE_YELLOW, 0.6);
    w.spread(-half + 0.6, half - 0.6, 0.95, (x) => w.bar([x, y, top(x) - 0.2], [x, y, rope(x)], 0.013, PALE_YELLOW));
    // Railing of crossed timbers, a cross beam below each rod
    const inner = edge + out * 0.06;
    for (const h of [-0.12, 0.72]) w.line(-half, half, inner, (x) => top(x) + h, 0.05, PALE_YELLOW, 1.2);
    w.line(-half, half, inner, (x) => top(x) + 0.3, 0.03, PALE_YELLOW, 1.2);
    w.spread(-half, half - 0.6, 0.6, (x) => {
      w.bar([x, inner, top(x) - 0.1], [x + 0.6, inner, top(x + 0.6) + 0.7], 0.026, PALE_YELLOW, 4);
      w.bar([x + 0.6, inner, top(x + 0.6) - 0.1], [x, inner, top(x) + 0.7], 0.026, PALE_YELLOW, 4);
    });
    // The low historic railing got a plain steel handrail
    w.line(-half, half, edge - out * 0.06, (x) => top(x) + 1.02, 0.014, GREY_STEEL, 1.5);
  });
  w.spread(-half + 0.6, half - 0.6, 0.95, (x) => w.bar([x, -size.width / 2 - 0.5, top(x) - 0.2], [x, size.width / 2 + 0.5, top(x) - 0.2], 0.06, PALE_YELLOW, 4));
  // Boards run lengthwise
  for (let y = -0.75; y <= 0.76; y += 0.25) w.line(-half, half, y, (x) => top(x) - 0.004, 0.008, TIMBER, 1.5);
}

/** Yellow brick posts at the ends and a cast eagle outside on each railing. */
export function eagleBridge(w: Works): void {
  const { s, size, top } = w;
  const half = size.length / 2;
  w.sides((edge, out) => {
    for (const way of [-1, 1]) {
      const x = way * (half + 0.2);
      s.slab(0.36, 0.33, 0, top(half) + 0.25, GREY_STONE, [x, edge]);
      s.slab(0.33, 0.3, top(half) + 0.25, top(half) + 0.98, YELLOW_BRICK, [x, edge]);
      s.slab(0.36, 0.33, top(half) + 0.98, top(half) + 1.05, YELLOW_BRICK, [x, edge]);
    }
    s.within([0, edge + out * 0.1, top(0) - 0.12], out > 0 ? 180 : 0, 1, () => {
      s.limb([[0, 0, 0.3], [0, -0.03, 0.75], [0, -0.05, 1.02]], [0.13, 0.17, 0.1], BLUE_IRON, 9);
      s.limb([[0, -0.05, 1.05], [0.02, -0.05, 1.27]], [0.09, 0.075], BLUE_IRON, 8);
      s.limb([[0.05, -0.06, 1.3], [0.19, -0.07, 1.25]], [0.045, 0.012], BLUE_IRON, 6);
      s.both(() => {
        // Wings half spread, feathers hang straight down
        for (let i = 0; i < 9; i++) {
          const x = 0.12 + i * 0.062;
          s.limb([[x, 0, 1.06 - Math.abs(i - 4) * 0.018], [x + 0.03, 0, 0.32 + i * 0.045]], [0.045, 0.03], BLUE_IRON, 5);
        }
        s.limb([[0.08, 0, 1], [0.35, 0, 1.09], [0.63, 0, 1]], [0.07, 0.065, 0.04], BLUE_IRON, 6);
        s.limb([[0.07, -0.02, 0.35], [0.08, -0.05, 0.08]], [0.06, 0.035], BLUE_IRON, 6);
      });
      for (let i = -2; i <= 2; i++) s.limb([[i * 0.03, 0, 0.35], [i * 0.075, 0, 0.02]], [0.04, 0.03], BLUE_IRON, 5);
    });
  });
}

/** Iron arches with struts on red brick, cast posts, and two steps at each end. */
export function stepBridge(w: Works): void {
  const { s, size, top } = w;
  const half = size.length / 2;
  const reach = half - 0.75;
  const girder = (x: number) => top(x) - 0.2;
  const arch = (x: number) => 0.12 + (top(0) - 0.42) * (1 - (x / reach) ** 2);
  for (const y of [-1, -0.33, 0.33, 1].map((k) => k * (size.width / 2 - 0.12))) {
    w.line(-reach, reach, y, girder, 0.07, BLUE_IRON);
    w.line(-reach, reach, y, arch, 0.05, BLUE_IRON, 0.5);
    w.spread(-reach, reach - 0.85, 0.85, (x, next) => {
      const [a, b] = x < 0 ? [x, next] : [next, x];
      if (girder(x) - arch(x) > 0.12) w.bar([x, y, arch(x)], [x, y, girder(x)], 0.025, BLUE_IRON, 4);
      if (girder(a) - arch(b) > 0.12) w.bar([a, y, girder(a)], [b, y, arch(b)], 0.022, BLUE_IRON, 4);
    });
  }
  for (const way of [-1, 1]) {
    s.block([way * reach, -size.width / 2 - 0.25, 0], [way * (half + 0.1), size.width / 2 + 0.25, top(half) - 0.18], RED_BRICK);
    s.block([way * (reach - 0.05), -size.width / 2 - 0.3, top(half) - 0.18], [way * (half + 0.1), size.width / 2 + 0.3, top(half) - 0.02], GREY_STONE);
    for (const i of [0, 1]) s.block([way * half, -size.width / 2, 0], [way * (half + 0.4 * (2 - i)), size.width / 2, top(half) - 0.32 + 0.16 * i], GREY_STONE);
    w.sides((edge, out) => {
      const at: Spot = [way * (half + 0.05), edge - out * 0.09];
      s.turned([[0.14, 0], [0.14, top(half) + 0.1], [0.09, top(half) + 0.16], [0.075, top(half) + 0.95], [0.11, top(half) + 1.02], [0.05, top(half) + 1.12], [0.07, top(half) + 1.2], [0.01, top(half) + 1.38]], 10, BLUE_IRON, at);
    });
  }
}

/** Pointed openings in the railing and slim cast ribs below. */
export function gothicBridge(w: Works): void {
  const { size, top } = w;
  const half = size.length / 2;
  const arch = (x: number) => 0.1 + (top(0) - 0.4) * (1 - (x / half) ** 2);
  for (const k of [-1, -0.5, 0, 0.5, 1]) {
    const y = k * (size.width / 2 - 0.1);
    w.line(-half, half, y, arch, 0.045, IRON, 0.35);
    w.line(-half, half, y, (x) => top(x) - 0.14, 0.05, IRON);
    w.spread(-half + 0.3, half - 0.3, 0.45, (x) => { if (top(x) - 0.14 - arch(x) > 0.1) w.bar([x, y, arch(x)], [x, y, top(x) - 0.14], 0.018, IRON); });
  }
  w.sides((edge, out) => {
    const y = edge - out * 0.09;
    const above = (h: number) => (x: number) => top(x) + h;
    w.line(-half, half, y, above(1), 0.032, IRON);
    w.line(-half, half, y, above(0.1), 0.02, IRON);
    const cell = size.length / Math.round(size.length / 0.32);
    w.spread(-half, half, cell, (x, next) => {
      w.bar([x, y, top(x) + 0.1], [x, y, top(x) + 0.98], 0.016, IRON);
      if (next > half + 0.01) return;
      const [middle, base] = [(x + next) / 2, top(x)];
      const rib = [[x, 0.52], [x + cell * 0.12, 0.7], [middle, 0.92], [next - cell * 0.12, 0.7], [next, 0.52]];
      for (let i = 1; i < rib.length; i++) w.bar([rib[i - 1][0], y, base + rib[i - 1][1]], [rib[i][0], y, base + rib[i][1]], 0.012, IRON);
    });
    for (const x of [-half, half]) w.s.turned([[0.09, 0], [0.08, top(half) + 1.05], [0.11, top(half) + 1.1], [0.01, top(half) + 1.32]], 8, IRON, [x, y]);
  });
}

/** Schüler and Schüler-Witte, 1986: bent trusses of green tubes over three spans. */
export function tubeBridge(trusses: number, piers: number) {
  return (w: Works): void => {
    const { s, size, top } = w;
    const half = size.length / 2;
    const chord = (x: number) => {
      const away = Math.abs(x);
      const arch = away < piers ? top(x) - 0.5 - (top(piers) - 1) * (away / piers) ** 2.2 : top(x) - 0.45 - (top(piers) - 0.95) * Math.max(0, 1 - (away - piers) / (half - piers)) ** 1.6;
      return Math.max(0.3, arch);
    };
    for (let i = 0; i < trusses; i++) {
      const y = (size.width - 0.4) * (i / (trusses - 1) - 0.5);
      w.line(-half, half, y, (x) => top(x) - 0.22, 0.07, GREEN_STEEL, 1.6);
      w.line(-half, half, y, chord, 0.08, GREEN_STEEL, 0.8);
      w.spread(-half, half, 1.6, (x, next) => {
        w.bar([x, y, chord(x)], [x, y, top(x) - 0.22], 0.04, GREEN_STEEL, 4);
        if (next <= half + 0.1) w.bar([x, y, x < 0 ? top(x) - 0.22 : chord(x)], [next, y, x < 0 ? chord(next) : top(next) - 0.22], 0.035, GREEN_STEEL, 4);
      });
      for (const x of [-piers, piers]) w.bar([x, y, 0], [x, y, top(x) - 0.22], 0.14, GREEN_STEEL, 4);
    }
    for (const x of [-piers, piers]) s.slab(0.55, size.width / 2 + 0.5, 0, 0.28, GREY_STONE, [x, 0]);
    w.spread(-half + 1, half - 1, 0.5, (x) => w.quad([x, -size.width / 2 + 0.1, top(x) + 0.012], [x + 0.02, -size.width / 2 + 0.1, top(x) + 0.012], [x + 0.02, size.width / 2 - 0.1, top(x) + 0.012], [x, size.width / 2 - 0.1, top(x) + 0.012], TIMBER));
    for (const x of [-half, half]) w.sides((edge) => {
      s.slab(0.5, 0.3, 0, top(half) + 0.95, RED_BRICK, [x, edge * 1.12]);
      s.slab(0.6, 0.4, top(half) + 0.95, top(half) + 1.12, PALE_STONE, [x, edge * 1.12]);
    });
  };
}

/** Bruno Möhring and others, 1915: sickle arches of 52 m, posts without diagonals, stone portals with lanterns. */
export function gerickeBridge(w: Works): void {
  const { s, size, top } = w;
  const half = size.length / 2;
  w.sides((edge, out) => {
    bowed(w, 26, 0.5, top(0) + 6, 0.95, edge + out * 0.25, GREY_STEEL);
    w.line(-half, half, edge, (x) => top(x) - 0.3, 0.24, GREY_STEEL, 3);
    for (const way of [-1, 1]) {
      const at: Spot = [way * (half + 0.6), edge + out * 0.45];
      s.slab(0.95, 0.7, 0, size.end + 2.5, GREY_STONE, at);
      s.slab(1.05, 0.8, size.end + 2.5, size.end + 2.75, PALE_STONE, at);
      s.slab(0.5, 0.4, size.end + 2.75, size.end + 3.05, GREY_STONE, at);
      s.turned([[0.22, size.end + 3.05], [0.34, size.end + 3.3], [0.34, size.end + 4]], 8, LAMP_GLASS, at);
      s.turned([[0.42, size.end + 4], [0.25, size.end + 4.25], [0.02, size.end + 4.45]], 8, IRON, at);
      // Walls beside the stairs
      for (let i = 0; i < 5; i++) {
        const [a, b] = [half + 1.5 + (size.ramp - 1.5) * (i / 5), half + 1.5 + (size.ramp - 1.5) * ((i + 1) / 5)];
        s.block([way * a, edge, 0], [way * b, edge + out * 0.4, size.end * (1 - (a - half) / size.ramp) + 1], GREY_STONE);
      }
    }
  });
  w.spread(-half + 2, half - 2, 3.7, (x) => w.bar([x, -size.width / 2, top(x) - 0.35], [x, size.width / 2, top(x) - 0.35], 0.12, GREY_STEEL, 4));
}

/** Bernhard and Stahn, 1892: three brick arches, sandstone piers with lamps, obelisks with stars at the ends. */
export function lutherBridge(w: Works): void {
  const { s, size, look, top } = w;
  const spans = openings(size, look);
  w.sides((edge, out) => {
    for (let i = 1; i < spans.length; i++) {
      const x = (spans[i - 1][1] + spans[i][0]) / 2;
      s.turned([[1.45, 0], [1.4, 0.5], [1.15, 0.55], [1.1, top(x) - 0.35], [1.4, top(x) - 0.1], [1.4, top(x) + 0.1]], 14, SANDSTONE, [x, edge]);
      s.slab(0.5, 0.5, top(x) + 0.1, top(x) + 1.2, SANDSTONE, [x, edge]);
      lamp(w, x, edge, top(x) + 1.2, 3.4, 3);
    }
    for (const way of [-1, 1]) {
      const [x, y] = [way * (size.length / 2 + 0.6), edge + out * 0.2];
      s.slab(1, 1, 0, size.end + 1.3, SANDSTONE, [x, y]);
      s.slab(1.12, 1.12, size.end + 1.3, size.end + 1.5, SANDSTONE, [x, y]);
      s.turned([[0.92, size.end + 1.5], [0.6, size.end + 7], [0.02, size.end + 7.8]], 4, SANDSTONE, [x, y], Math.PI / 4);
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * 2 * Math.PI;
        s.limb([[x, y, size.end + 8], [x + 0.36 * Math.cos(angle), y, size.end + 8 + 0.36 * Math.sin(angle)]], [0.08, 0.01], GOLD, 5);
      }
    }
  });
}

/** Otto Stahn, 1891: red sandstone, stone balustrade, trophies with lamps on the piers, griffins at the ends. */
export function moltkeBridge(w: Works): void {
  const { s, size, look, top } = w;
  const spans = openings(size, look);
  w.sides((edge, out) => {
    for (let i = 1; i < spans.length; i++) {
      const x = (spans[i - 1][1] + spans[i][0]) / 2;
      s.turned([[1.5, 0], [1.45, 0.45], [1.15, 0.5], [1.15, top(x) - 0.4], [1.5, top(x) - 0.15], [1.5, top(x) + 0.1]], 14, RED_SANDSTONE, [x, edge]);
      s.slab(0.62, 0.62, top(x) + 0.1, top(x) + 1.5, RED_SANDSTONE, [x, edge]);
      s.slab(0.72, 0.72, top(x) + 1.5, top(x) + 1.65, RED_SANDSTONE_LIGHT, [x, edge]);
      s.within([x, edge, top(x) + 1.65], 0, 1, () => s.loft([[0, 0.42, 0.42], [0.55, 0.5, 0.42], [1.25, 0.24, 0.24], [1.45, 0.12, 0.12]], IRON, { folds: 6, depth: 0.35 }));
      lamp(w, x, edge, top(x) + 3, 2.6);
    }
    for (const way of [-1, 1]) {
      const at: Point = [way * (size.length / 2 + 0.7), edge, size.end + 1.5];
      s.slab(1, 0.9, 0, at[2] - 0.15, RED_SANDSTONE, [at[0], at[1]]);
      s.slab(1.1, 1, at[2] - 0.15, at[2], RED_SANDSTONE_LIGHT, [at[0], at[1]]);
      lion(s, at, out > 0 ? 180 : 0, 1.25, RED_SANDSTONE, true);
    }
  });
}

/** Brenner and Tonon, 1987: slim arches of 1834 in new steel, posts up to the deck. */
export function hiroshimaBridge(w: Works): void {
  const { size, top } = w;
  const reach = size.length / 2;
  const arch = (x: number) => 0.25 + (top(0) - 0.35) * (1 - (x / reach) ** 2);
  w.sides((edge, out) => {
    w.line(-reach, reach, edge + out * 0.1, arch, 0.13, IRON, 0.9);
    w.line(-reach, reach, edge + out * 0.1, (x) => top(x) - 0.12, 0.09, IRON, 2);
    w.spread(-reach, reach, 1.9, (x) => w.bar([x, edge + out * 0.1, Math.min(arch(x), top(x))], [x, edge + out * 0.1, top(x) + 1.02], 0.07, IRON, 4));
  });
}

/** Red sandstone ends of 1903 and a steel arch of the time after the war. */
export function lessingBridge(w: Works): void {
  const { s, size, look, top } = w;
  const [, [from, to]] = openings(size, look);
  w.sides((edge, out) => {
    bowed(w, (to - from) / 2, top(to) - 0.4, top(0) + 6.8, 0.4, edge - out * 3.6, GREY_STEEL);
    for (const x of [from - 0.9, to + 0.9]) {
      s.slab(1.1, 0.9, 0, top(x) + 3.4, RED_SANDSTONE, [x, edge]);
      s.slab(1.25, 1.05, top(x) + 3.4, top(x) + 3.7, RED_SANDSTONE_LIGHT, [x, edge]);
      s.turned([[0.5, top(x) + 3.7], [0.3, top(x) + 4.2], [0.42, top(x) + 4.6], [0.02, top(x) + 5.2]], 8, IRON, [x, edge]);
    }
  });
}
