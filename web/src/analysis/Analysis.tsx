/** The Analysis panel: a short list of topics that open one at a time, so that all of them fit on a phone. */
import { type ReactNode, useRef } from "react";
import { t } from "../i18n/language.ts";

export interface Topic {
  id: string;
  title: string;
  /** What is inside, in a few words. */
  about: string;
  /** It is on the map now. */
  on: boolean;
  choice: ReactNode;
}

export function AnalysisPanel({ topics, open, onOpen, onOff }: { topics: Topic[]; open: string | null; onOpen: (id: string | null) => void; onOff: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const active = topics.find((topic) => topic.on);

  function toggle(id: string) {
    onOpen(open === id ? null : id);
    // The topic that closes above may be long, so the one that opens could end up out of sight
    if (open !== id) requestAnimationFrame(() => list.current?.querySelector(`#topic-${id}`)?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <div className="topics" ref={list}>
      {active
        ? <p className="on-map"><span>{t("On the map: ")}<strong>{t(active.title)}</strong></span><button id="analysis-off" className="quiet" onClick={onOff}>{t("Turn off")}</button></p>
        : <p className="note">{t("Choose a topic. The map shows one analysis at a time.")}</p>}
      {topics.map(({ id, title, about, on, choice }) => (
        <section key={id} id={`topic-${id}`}>
          <h3>
            <button id={`open-${id}`} aria-expanded={open === id} aria-controls={`choice-${id}`} onClick={() => toggle(id)}>
              <span>{t(title)}<small>{t(about)}</small></span>
              {on && <b>{t("On")}</b>}
            </button>
          </h3>
          {open === id && <div id={`choice-${id}`} className="choice">{choice}</div>}
        </section>
      ))}
    </div>
  );
}
