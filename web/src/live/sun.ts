/**
 * Where the sun stands, from the standard low-precision formulas (Astronomical Almanac).
 * Good to about 0.01 degrees, far better than anyone can see on the map.
 */
const RAD = Math.PI / 180;
export const PARK = { lat: 52.5145, lon: 13.3501, zone: "Europe/Berlin" };

/** Height above the horizon and compass direction (clockwise from north), in degrees. */
export function sunPosition(time: Date): { elevation: number; azimuth: number } {
  const days = time.getTime() / 86400000 - 10957.5;   // since 1 January 2000, noon
  const anomaly = (357.528 + 0.9856003 * days) * RAD;
  const longitude = (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = (23.439 - 0.0000004 * days) * RAD;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const sidereal = (280.46062 + 360.98564737 * days + PARK.lon) * RAD;
  const hour = sidereal - ascension;
  const lat = PARK.lat * RAD;
  const elevation = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour), Math.tan(declination) * Math.cos(lat) - Math.sin(lat) * Math.cos(hour));
  return { elevation: elevation / RAD, azimuth: ((azimuth / RAD) % 360 + 360) % 360 };
}

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: PARK.zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

/** What a clock and calendar in Berlin show, wherever the viewer is. */
export function berlinTime(time: Date): { date: string; minutes: number } {
  const part = Object.fromEntries(clock.formatToParts(time).map((p) => [p.type, p.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, minutes: Number(part.hour) * 60 + Number(part.minute) };
}

/** The moment when a Berlin clock shows this date and time. */
export function fromBerlin(date: string, minutes: number): Date {
  const wanted = Date.parse(`${date}T00:00:00Z`) + minutes * 60000;
  let guess = wanted;
  for (let i = 0; i < 2; i++) {   // the second pass settles hours near the clock change
    const seen = berlinTime(new Date(guess));
    guess += wanted - (Date.parse(`${seen.date}T00:00:00Z`) + seen.minutes * 60000);
  }
  return new Date(guess);
}

export type DayPart = "morning" | "midday" | "evening" | "night";

/** Minutes after midnight, Berlin time, when a day looks like its name. Low sun means 8 degrees up. */
export function dayParts(date: string): Record<DayPart, number> & { rise: number; set: number } {
  const heights = Array.from({ length: 288 }, (_, i) => sunPosition(fromBerlin(date, i * 5)).elevation);
  const top = heights.indexOf(Math.max(...heights));
  const after = (limit: number) => heights.findIndex((h) => h >= limit) * 5;
  const before = (limit: number) => heights.reduce((last, h, i) => (h >= limit ? i : last), 0) * 5;
  return { morning: after(8), midday: top * 5, evening: before(8), night: 23 * 60, rise: after(0), set: before(0) };
}
