/** The park as a flat drawing for the key map. Metres east and north of the scene's origin, as for the walker. */
import { t } from "../i18n/language.ts";
import type { Area, Spot } from "./walk.ts";

export interface Mark { name: string; at: Spot }
export interface Chart {
  /** West, south, east and north end of the park. */
  bounds: [number, number, number, number];
  park: Path2D; woods: Path2D; water: Path2D[]; streams: Path2D; roads: Path2D; paths: Path2D;
  marks: Mark[];
}
export interface Frame { x: number; y: number; width: number; height: number; metres: number }   // middle, size in points, metres per point

/** Path2D has its y axis pointing down, so north is negative in here. */
export function areaPath(areas: Area[]): Path2D {
  const path = new Path2D();
  for (const area of areas) for (const ring of area) {
    ring.forEach(([x, y], i) => (i ? path.lineTo(x, -y) : path.moveTo(x, -y)));
    path.closePath();
  }
  return path;
}
export function linePath(lines: Spot[][]): Path2D {
  const path = new Path2D();
  for (const line of lines) line.forEach(([x, y], i) => (i ? path.lineTo(x, -y) : path.moveTo(x, -y)));
  return path;
}

/** Where a spot lies in the frame, in points from its upper left corner, and back. */
export const toFrame = ([x, y]: Spot, f: Frame): Spot => [f.width / 2 + (x - f.x) / f.metres, f.height / 2 - (y - f.y) / f.metres];
export const fromFrame = ([u, v]: Spot, f: Frame): Spot => [f.x + (u - f.width / 2) * f.metres, f.y - (v - f.height / 2) * f.metres];

/** Labels that fit: the first ones win, later ones that would touch them are left out. */
export function placeLabels(marks: Mark[], f: Frame, wide: (text: string) => number): { name: string; u: number; v: number }[] {
  const taken: [number, number, number, number][] = marks.map(({ at }) => { const [u, v] = toFrame(at, f); return [u - 4, v - 4, u + 4, v + 4]; });
  const out: { name: string; u: number; v: number }[] = [];
  marks.forEach(({ name, at }, i) => {
    const [u, v] = toFrame(at, f);
    const w = wide(name);
    for (const [left, middle] of [[u + 7, v], [u - 7 - w, v], [u - w / 2, v - 13], [u - w / 2, v + 13]]) {
      const box: [number, number, number, number] = [left - 2, middle - 8, left + w + 2, middle + 8];
      if (box[0] < 2 || box[2] > f.width - 2 || box[1] < 2 || box[3] > f.height - 2) continue;
      if (taken.some(([a, b, c, d], k) => k !== i && box[0] < c && box[2] > a && box[1] < d && box[3] > b)) continue;
      taken.push(box);
      out.push({ name, u: left, v: middle });
      break;
    }
  });
  return out;
}

export function drawChart(pen: CanvasRenderingContext2D, chart: Chart, f: Frame, sharp: number, names: boolean): void {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.fillStyle = "#ebe7dc";
  pen.fillRect(0, 0, f.width * sharp, f.height * sharp);
  const scale = sharp / f.metres;
  pen.setTransform(scale, 0, 0, scale, (f.width * sharp) / 2 - f.x * scale, (f.height * sharp) / 2 + f.y * scale);
  const line = (path: Path2D, colour: string, points: number, least: number) => {
    pen.strokeStyle = colour;
    pen.lineWidth = Math.max(least, points * f.metres);
    pen.stroke(path);
  };
  pen.lineCap = pen.lineJoin = "round";
  pen.fillStyle = "#c9d5a8";
  pen.fill(chart.park, "evenodd");
  pen.fillStyle = "#9db184";
  pen.fill(chart.woods);
  line(chart.streams, "#8fb3c9", 1, 3);
  pen.fillStyle = "#8fb3c9";
  for (const water of chart.water) pen.fill(water, "evenodd");
  line(chart.roads, "#ffffff", 2, 9);
  line(chart.paths, "#f7f4ec", 1, 2.4);
  line(chart.park, "#1f3d2b", 1, 1);
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  for (const { at } of chart.marks) {
    const [u, v] = toFrame(at, f);
    pen.beginPath();
    pen.arc(u, v, 3, 0, 2 * Math.PI);
    pen.fillStyle = "#1f3d2b";
    pen.fill();
    pen.lineWidth = 1.5;
    pen.strokeStyle = "#f7f4ec";
    pen.stroke();
  }
  if (!names) return;
  pen.font = '500 12.5px "Instrument Sans Variable", system-ui, sans-serif';
  pen.textBaseline = "middle";
  pen.lineWidth = 3;
  for (const { name, u, v } of placeLabels(chart.marks.map((mark) => ({ ...mark, name: t(mark.name) })), f, (text) => pen.measureText(text).width)) {
    pen.strokeStyle = "#f7f4ece6";
    pen.strokeText(name, u, v);
    pen.fillStyle = "#1e2620";
    pen.fillText(name, u, v);
  }
}
