/** Where the comparison looks: the metre position in the middle of the screen, and pixels per metre. */
export interface Look { x: number; y: number; scale: number }
export interface Size { width: number; height: number }

export interface Period {
  id: string; label: string; title: string; kind: string; note: string;
  credit: string; licence: string; source: string; fact_source?: string; split?: number;
  accuracy: { typical_m: number; worst_m: number; points: number } | null;
}
export interface HistoryData {
  size_m: [number, number];
  /** Longitude and latitude of the frame, clockwise from the north-west. */
  corners: [[number, number], [number, number], [number, number], [number, number]];
  periods: Period[];                          // oldest first, the last one is today
  today: { paths: string; water: string };    // SVG path text in metres
}

const MOST = 4;   // pixels per metre; the pictures have 1.25

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Keeps the picture on the screen: no closer than MOST, no smaller than the whole picture. */
export function limit(look: Look, screen: Size, [w, h]: [number, number]): Look {
  const scale = between(look.scale, Math.min(screen.width / w, screen.height / h), MOST);
  const middle = (value: number, length: number, shown: number) =>
    shown >= length ? length / 2 : between(value, shown / 2, length - shown / 2);
  return { scale, x: middle(look.x, w, screen.width / scale), y: middle(look.y, h, screen.height / scale) };
}

/** Moves the picture with the finger. */
export const pan = (look: Look, dx: number, dy: number): Look =>
  ({ ...look, x: look.x - dx / look.scale, y: look.y - dy / look.scale });

/** Zooms so that the place under the finger stays under the finger. */
export function zoom(look: Look, factor: number, at: { x: number; y: number }, screen: Size): Look {
  const scale = Math.min(MOST, look.scale * factor);
  const shift = 1 / look.scale - 1 / scale;
  return { scale, x: look.x + (at.x - screen.width / 2) * shift, y: look.y + (at.y - screen.height / 2) * shift };
}

/** Fills the screen, looking at the middle of the park. */
export function start(screen: Size, size: [number, number]): Look {
  return limit({ x: size[0] / 2, y: size[1] / 2, scale: Math.max(screen.width / size[0], screen.height / size[1]) }, screen, size);
}
