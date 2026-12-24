/** Current weather from the German Weather Service (DWD), through the free Bright Sky interface. */
import { PARK } from "./sun.ts";

export type Sky = "clear" | "cloudy" | "rain" | "snow" | "fog";
export const SKIES: Record<Sky, string> = { clear: "Clear", cloudy: "Cloudy", rain: "Rain", snow: "Snow", fog: "Fog" };

export interface Weather { sky: Sky; temperature: number | null; wind: number | null; station: string; time: Date }

const SKY_OF: Record<string, Sky> = { rain: "rain", thunderstorm: "rain", hail: "rain", sleet: "snow", snow: "snow", fog: "fog" };

export async function currentWeather(): Promise<Weather> {
  const url = `https://api.brightsky.dev/current_weather?lat=${PARK.lat}&lon=${PARK.lon}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Bright Sky: HTTP ${response.status}`);
  const { weather, sources } = await response.json();
  return {
    sky: SKY_OF[weather.condition] ?? ((weather.cloud_cover ?? 0) > 60 ? "cloudy" : "clear"),
    temperature: weather.temperature,
    wind: weather.wind_speed_10,
    station: sources?.[0]?.station_name ?? "nearest station",
    time: new Date(weather.timestamp),
  };
}
