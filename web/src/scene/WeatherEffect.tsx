import { useEffect, useRef } from "react";
import type { Sky } from "../live/weather.ts";

/** Rain, snow and fog drawn over the map. The pattern is decoration; only the kind of weather can be real. */
export function WeatherEffect({ sky }: { sky: Sky }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const falling = sky === "rain" || sky === "snow";

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen || !falling) return;
    const snow = sky === "snow";
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const drops = Array.from({ length: snow ? 260 : 320 }, () => ({ x: Math.random(), y: Math.random(), depth: 0.4 + Math.random() * 0.6 }));
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const passed = Math.min(now - last, 60) / 1000;
      last = now;
      const { clientWidth: width, clientHeight: height } = element;
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
      pen.clearRect(0, 0, width, height);
      pen.strokeStyle = "#d5e2f0";
      pen.fillStyle = "#ffffff";
      pen.lineWidth = 1;
      for (const drop of drops) {
        drop.y = (drop.y + passed * drop.depth * (snow ? 0.09 : 1.1)) % 1;
        drop.x = (drop.x + passed * drop.depth * (snow ? 0.012 : 0.08)) % 1;
        const [x, y] = [drop.x * width, drop.y * height];
        pen.globalAlpha = 0.65 * drop.depth;
        pen.beginPath();
        if (snow) {
          pen.arc(x, y, 1 + 1.6 * drop.depth, 0, 7);
          pen.fill();
        } else {
          pen.moveTo(x, y);
          pen.lineTo(x - 1.5, y - 20 * drop.depth);
          pen.stroke();
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [sky, falling]);

  if (sky === "clear" || sky === "cloudy") return null;
  return falling ? <canvas ref={canvas} className="weather" aria-hidden /> : <div className="weather fog" aria-hidden />;
}
