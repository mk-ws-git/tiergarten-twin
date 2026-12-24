import type { Light } from "./scene.ts";

type Colour = [number, number, number];
const blend = (from: number[], to: number[], share: number) => from.map((c, i) => c + (to[i] - c) * share) as Colour;
export const css = (colour: Colour) => `rgb(${colour.map(Math.round).join(",")})`;

/** Sky colours for the sun's height and the clouds, shared by the map and the walk. */
export function skyColours({ elevation, cloud }: Light) {
  const day = Math.min(1, Math.max(0, (elevation + 7) / 12));
  const low = Math.max(0, 1 - Math.abs(elevation - 1) / 9) * (1 - cloud);   // warm horizon near sunrise and sunset
  const horizon = blend([24, 30, 62], cloud > 0.5 ? [221, 225, 226] : [226, 235, 240], day);
  return {
    day, low,
    top: blend([9, 14, 38], cloud > 0.5 ? [178, 188, 196] : [104, 158, 214], day),
    horizon: blend(horizon, [246, 164, 100], low),
    film: blend([10, 19, 48], [196, 104, 40], low * day),
  };
}
