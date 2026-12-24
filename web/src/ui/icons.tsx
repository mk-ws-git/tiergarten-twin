import type { ReactNode } from "react";

/** Line icons on a 24 × 24 grid. They always stand beside a label or inside a button with one. */
const SHAPES = {
  sightings: <><path d="M5.5 18.5C3.5 10.5 9 4.5 20 4c.3 10-4.5 16.5-12.5 15.7" /><path d="M4 21c2.2-5.2 5.6-8.8 10-11" /></>,
  layers: <><path d="m12 4 9 4.8-9 4.8-9-4.8z" /><path d="m3 13 9 4.8 9-4.8" /></>,
  analysis: <><path d="M9 14.2V6a2.5 2.5 0 0 1 5 0v8.200a4 4 0 1 1-5 0z" /><path d="M11.5 10v7M17 6h3M17 9.500h2M17 13h3" /></>,
  history: <><path d="M4.5 5.5v4.5H9" /><path d="M5 10a8 8 0 1 1-.9 4.5" /><path d="M12 8v4.5l3 1.8" /></>,
  light: <><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" /></>,
  about: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.2M12 7.8v.1" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  turnLeft: <><path d="M5 5v5h5" /><path d="M5.6 10A7.5 7.5 0 1 1 5 14.5" /></>,
  turnRight: <><path d="M19 5v5h-5" /><path d="M18.4 10a7.5 7.5 0 1 0 .6 4.5" /></>,
  orbit: <><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M19.3 9.200c1.4.8 2.2 1.7 2.2 2.8 0 2.5-4.2 4.5-9.5 4.500S2.5 14.5 2.5 12 6.7 7.5 12 7.500c1.2 0 2.4.1 3.5.3" /><path d="m13 5 2.7 2.8-2.9 2.5" /></>,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  left: <path d="M19 12H5M11 6l-6 6 6 6" />,
  right: <path d="M5 12h14M13 6l6 6-6 6" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{SHAPES[name]}</svg>
  );
}

/** A compass needle. The dark half points north when `bearing` is the direction the map faces. */
export function Needle({ bearing = 0 }: { bearing?: number }) {
  return (
    <svg className="needle" viewBox="0 0 24 24" aria-hidden style={{ transform: `rotate(${-bearing}deg)` }}>
      <path d="M12 2.5 16 12H8z" fill="var(--blue)" />
      <path d="M12 21.5 8 12h8z" fill="#a9ada3" />
    </svg>
  );
}
