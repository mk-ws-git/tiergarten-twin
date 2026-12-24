/** How a drag changes the view while orbiting. */
const TURN = 0.45;   // degrees per pixel sideways
const TILT = 0.3;    // degrees per pixel up or down

/** The ground follows the pointer sideways; dragging up brings the viewer down to the horizon. */
export function swing(from: { bearing: number; pitch: number }, dx: number, dy: number, steepest: number) {
  return { bearing: from.bearing + dx * TURN, pitch: Math.min(steepest, Math.max(0, from.pitch - dy * TILT)) };
}
