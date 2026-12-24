/** The lines that a search lists. */
import type { ReactNode } from "react";
import { number, t } from "../i18n/language.ts";
import { GROUPS, GROUP_IDS, type SightingsFile, namesInOrder } from "../sightings/sightings.ts";


export interface Line { title: string; about: string; dot?: string; count?: number; go: () => void }

export const HitList = ({ children }: { children: ReactNode }) => <ul className="kind-list">{children}</ul>;

export function HitLine({ id, title, about, dot, count, go }: Line & { id: string }) {
  return (
    <li><button id={id} onClick={go}>
      {dot && <i className="point" style={{ background: dot }} />}
      <span>{t(title)}<small>{t(about)}</small></span>
      {count !== undefined && <b>{number.format(count)}</b>}
    </button></li>
  );
}

/** How a kind among the sightings is written: its most common name first, and the colour of its group. */
export function seenLine(file: SightingsFile, kind: number) {
  const [scientific, en, de, group] = file.species[kind];
  const [name, ...others] = namesInOrder(scientific, en, de);
  return { title: name, about: others.join(", "), dot: GROUPS[GROUP_IDS[group]].colour };
}
