/** Date, light, weather and snow: the ones of this moment, or those of a preview. */
import { useEffect, useMemo, useState } from "react";
import { type LiveSnow, NO_SNOW, SNOWY, currentSnow, previewSnow } from "./snow.ts";
import { berlinTime, sunPosition } from "./sun.ts";
import { type Sky, type Weather, currentWeather } from "./weather.ts";

const MINUTE = 60000;

export function useConditions() {
  const [now, setNow] = useState(() => new Date());
  const [preview, setPreview] = useState<Date | null>(null);   // null follows the clock
  const [weather, setWeather] = useState<Weather | null>(null);
  const [noWeather, setNoWeather] = useState(false);
  const [skyPreview, setSkyPreview] = useState<Sky | null>(null);   // null follows the weather service
  const [liveSnow, setLiveSnow] = useState<LiveSnow | null>(null);
  const [noSnow, setNoSnow] = useState(false);
  const [snowPreview, setSnowPreview] = useState<number | null>(null);   // cm, null follows the weather model

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const ask = () => {
      currentWeather().then((w) => { setWeather(w); setNoWeather(false); }, () => setNoWeather(true));
      currentSnow().then((s) => { setLiveSnow(s); setNoSnow(false); }, () => { setLiveSnow(null); setNoSnow(true); });
    };
    ask();
    const timer = setInterval(ask, 10 * MINUTE);
    return () => clearInterval(timer);
  }, []);

  const time = preview ?? now;
  const sky = skyPreview ?? weather?.sky ?? "clear";
  // The snow of today says nothing about another day
  const today = !preview || berlinTime(preview).date === berlinTime(now).date;
  const snow = useMemo(() => snowPreview !== null ? previewSnow(snowPreview) : skyPreview === "snow" ? SNOWY : (today && liveSnow) || NO_SNOW,
    [snowPreview, skyPreview, today, liveSnow]);
  const light = useMemo(() => ({ ...sunPosition(time), cloud: sky === "clear" ? 0 : 1 }), [time, sky]);

  return {
    time, live: !preview, today, sky, light, snow, weather, noWeather, liveSnow, noSnow,
    skyPreview, snowPreview, previewing: Boolean(preview || skyPreview || snowPreview !== null),
    setTime: setPreview, setSky: setSkyPreview, setSnow: setSnowPreview,
    /** A clear, snowless moment. */
    showSun(at: Date) { setPreview(at); setSkyPreview("clear"); setSnowPreview(null); },
  };
}
