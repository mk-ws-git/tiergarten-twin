/** Cuts the ground around any spot out of the old plans and photos, one after the other to spare a phone's memory. */
import type { MultiPolygon, Polygon } from "geojson";
import { dataUrl, load } from "../data/data.ts";
import type { HistoryData } from "../map/look.ts";
import { blank, toPicture } from "../places/area.ts";

type At = [number, number];
export interface PastView { year: number; label: string; kind: string; /** Null where the plan shows nothing. */ picture: string | null }

const SIZE = { width: 360, height: 270 };

export async function pastViews(look: [x: number, y: number, width: number], outline: Polygon | MultiPolygon, onView: (view: PastView) => void, wanted: () => boolean) {
  const { periods, size_m, corners } = await load<HistoryData>("history/history.json");
  const [x, y, width] = look, height = 0.75 * width;
  const canvas = Object.assign(document.createElement("canvas"), SIZE);
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  const line = new Path2D();
  for (const ring of outline.type === "Polygon" ? outline.coordinates : outline.coordinates.flat()) {
    ring.forEach((at, i) => {
      const [px, py] = toPicture(at as At, corners, size_m);
      line[i ? "lineTo" : "moveTo"](((px - x) / width + 0.5) * SIZE.width, ((py - y) / height + 0.5) * SIZE.height);
    });
    line.closePath();
  }
  for (const { id, label, kind } of periods) {
    const response = await fetch(dataUrl(`history/${id}.jpg`));
    if (!response.ok) throw new Error(`${id}.jpg: HTTP ${response.status}`);
    const whole = await createImageBitmap(await response.blob());
    if (!wanted()) return whole.close();
    const scale = whole.width / size_m[0];
    pen.fillStyle = "#efe9db";
    pen.fillRect(0, 0, SIZE.width, SIZE.height);
    pen.drawImage(whole, (x - width / 2) * scale, (y - height / 2) * scale, width * scale, height * scale, 0, 0, SIZE.width, SIZE.height);
    whole.close();
    const empty = blank(pen.getImageData(0, 0, SIZE.width, SIZE.height).data);
    pen.lineWidth = 2.5;
    pen.strokeStyle = "#1f7bff";
    pen.stroke(line);
    onView({ year: Number(id.slice(1)), label, kind, picture: empty ? null : canvas.toDataURL("image/jpeg", 0.85) });
  }
}
