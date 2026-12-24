/** What the ground is made of at every spot of the park, for everything that grows, lies or stands on it. */
import type { Area, Spot } from "../walk/walk.ts";
import { bridgeHeight } from "./bridges.ts";

export type Kind = "none" | "path" | "wood" | "shrubs" | "lawn";
const FINE = 1.25;   // cells per metre
const KINDS: Kind[] = ["none", "path", "wood", "shrubs", "lawn"];

export interface GroundAreas {
  park: Area[]; lawn: Area[]; wood: Area[]; shrubs: Area[];
  /** Water and buildings. */
  bare: Area[];
  bands: { line: Spot[]; width: number }[];
}

export class GroundMap {
  private kinds: Uint8Array;
  private width: number;
  private height: number;
  private corner: Spot;

  constructor({ park, lawn, wood, shrubs, bare, bands }: GroundAreas, private planted: (x: number, y: number) => boolean) {
    const [west, south, east, north] = park.flatMap((area) => area[0])
      .reduce(([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)], [Infinity, Infinity, -Infinity, -Infinity]);
    this.corner = [west, south];
    this.width = Math.ceil((east - west) * FINE);
    this.height = Math.ceil((north - south) * FINE);
    const pen = Object.assign(document.createElement("canvas"), { width: this.width, height: this.height }).getContext("2d", { willReadFrequently: true })!;
    pen.setTransform(FINE, 0, 0, FINE, -west * FINE, -south * FINE);
    const trace = (line: Spot[]) => line.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    // Each kind has its own channels, so that the soft edge between two kinds never looks like a third
    for (const [areas, colour] of [[park, "#f00"], [lawn, "#f00"], [shrubs, "#00f"], [wood, "#0f0"], [bare, "#000"]] as const) {
      pen.fillStyle = colour;
      for (const area of areas) {
        pen.beginPath();
        for (const ring of area) trace(ring);
        pen.fill("evenodd");
        if (colour !== "#000") continue;
        pen.strokeStyle = colour;   // the strip of earth along water and walls stays free too
        pen.lineWidth = 2.6;
        pen.stroke();
      }
    }
    pen.lineCap = pen.lineJoin = "round";
    pen.strokeStyle = "#ff0";
    for (const { line, width } of bands) {
      pen.lineWidth = width + 0.5;
      pen.beginPath();
      trace(line);
      pen.stroke();
    }
    const { data } = pen.getImageData(0, 0, this.width, this.height);
    this.kinds = new Uint8Array(this.width * this.height);
    for (let i = 0; i < this.kinds.length; i++) {
      const [red, green, blue] = [data[i * 4] > 127, data[i * 4 + 1] > 127, data[i * 4 + 2] > 127];
      this.kinds[i] = red ? (green ? (blue ? 0 : 1) : 4) : green ? 2 : blue ? 3 : 0;
    }
  }

  kindAt(x: number, y: number): Kind {
    if (bridgeHeight([x, y]) > 0) return "none";   // nothing grows through a bridge or its ramp
    if (this.planted(x, y)) return "none";   // flower beds have plants of their own
    const [column, row] = [Math.floor((x - this.corner[0]) * FINE), Math.floor((y - this.corner[1]) * FINE)];
    return column < 0 || row < 0 || column >= this.width || row >= this.height ? "none" : KINDS[this.kinds[row * this.width + column]];
  }

  /** Is this kind of ground closer than `reach` metres? */
  near(kind: Kind, x: number, y: number, reach: number): boolean {
    for (let i = 0; i < 8; i++) {
      if (this.kindAt(x + reach * Math.cos(i * 0.7854), y + reach * Math.sin(i * 0.7854)) === kind) return true;
    }
    return this.kindAt(x, y) === kind;
  }
}
