/** The panel for a tap on the map. On a phone it opens small, so that the map stays in view, and slides up for the rest. */
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { t } from "../i18n/language.ts";

/** Each higher `raised` slides it up again, for something inside that needs more room. */
export function InfoSheet({ className = "", raised = 0, children }: { className?: string; raised?: number; children: ReactNode }) {
  const [open, setOpen] = useState(raised > 0);
  useEffect(() => { if (raised) setOpen(true); }, [raised]);
  const sheet = useRef<HTMLElement>(null);
  const drag = useRef<{ from: number; height: number; moved: boolean } | null>(null);
  const slid = useRef(false);   // the click at the end of a slide is no click

  function press(e: PointerEvent) {
    slid.current = false;
    if (window.innerWidth > 760) return;
    // Once open, its content scrolls, so only the top slides it
    if (open && !(e.target as Element).closest(".grip, header")) return;
    drag.current = { from: e.clientY, height: sheet.current!.offsetHeight, moved: false };
  }
  function move(e: PointerEvent) {
    const now = drag.current;
    if (!now || (!now.moved && Math.abs(e.clientY - now.from) < 8)) return;
    if (!now.moved) sheet.current!.setPointerCapture(e.pointerId);
    now.moved = true;
    sheet.current!.style.maxHeight = `${Math.max(90, now.height + now.from - e.clientY)}px`;
  }
  function release(e: PointerEvent) {
    const now = drag.current;
    drag.current = null;
    if (!now?.moved) return;
    slid.current = true;
    sheet.current!.style.maxHeight = "";
    show(e.clientY < now.from);
  }
  function show(next: boolean) {
    if (!next) sheet.current!.scrollTop = 0;
    setOpen(next);
  }

  return (
    <aside ref={sheet} className={`info ${className}`} data-open={open} aria-live="polite"
      onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      onClickCapture={(e) => { if (slid.current) { e.stopPropagation(); slid.current = false; } }}>
      <button className="grip" aria-expanded={open} aria-label={open ? t("Show less") : t("Show more")} onClick={() => show(!open)} />
      {children}
    </aside>
  );
}
