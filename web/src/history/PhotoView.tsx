import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { dataUrl } from "../data/data.ts";
import { t } from "../i18n/language.ts";
import type { ParkScene } from "../scene/scene.ts";
import { type OldPhoto, type PhotosFile, type TodayPhoto, fitBox, photoPose } from "./photos.ts";
import "./history.css";
import "./photos.css";

interface Props {
  file: PhotosFile;
  photo: OldPhoto;
  /** Null until buildings, trees and ground have loaded. */
  scene: ParkScene | null;
  /** The map's own message, if the 3D view could not be loaded. */
  problem: string | null;
  onPhoto: (id: string) => void;
  onAbove: () => void;
  onWalk: () => void;
  onClose: () => void;
}

const picture = (id: string) => dataUrl(`photos/${id}.jpg`);

/** An old photo over the 3D view from the same spot. The view goes on around the photo, and a slider uncovers what is under it. */
export function PhotoView({ file, photo, scene, problem, onPhoto, onAbove, onWalk, onClose }: Props) {
  const [split, setSplit] = useState(0.5);
  const [frame, setFrame] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [recent, setRecent] = useState(false);   // the photo of our time is shown instead
  const [failed, setFailed] = useState(false);
  const page = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const today = photo.today ? file.todays[photo.today] : null;
  const box = frame && fitBox(photo.size, frame);

  useEffect(() => {
    const measure = () => {
      const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = stage.current!;
      setFrame({ x, y, width, height });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(stage.current!);
    watch.observe(page.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    setSplit(0.5);
    setRecent(false);
    setFailed(false);
    strip.current?.querySelector("input:checked")?.parentElement?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [photo]);

  useEffect(() => {
    if (!scene || !frame) return;
    scene.setPose(photoPose(photo, fitBox(photo.size, frame)));
  }, [scene, photo, frame]);
  useEffect(() => scene ? () => scene.setPose(null) : undefined, [scene]);

  useEffect(() => {
    const close = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [onClose]);

  const slide = (to: number) => setSplit(Math.min(1, Math.max(0, to)));
  function slideKey(e: KeyboardEvent) {
    const to = { ArrowLeft: split - 0.05, ArrowRight: split + 0.05, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    slide(to);
  }

  return (
    <section className="history photo" role="dialog" aria-modal="true" aria-label={t("Old photos from the ground")} ref={page}>
      <header>
        <h2>{t("The park through time")}</h2>
        <PastSwitch ground onAbove={onAbove} />
        <button id="close-photo" className="quiet" autoFocus onClick={onClose}>{t("Back to the map")}</button>
      </header>
      <div className="stage" ref={stage}>
        {box && !recent && frame && (
          <div className="then" style={{ left: box.x - frame.x, top: box.y - frame.y, width: box.width, height: box.height }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) slide((e.clientX - e.currentTarget.getBoundingClientRect().left) / box.width); }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}>
            <img key={photo.id} src={picture(photo.id)} alt={`${t(photo.title)}, ${t(photo.date)}. ${t(photo.shows)}`} draggable={false}
              style={{ clipPath: `inset(0 ${100 - split * 100}% 0 0)` }} onError={() => setFailed(true)} />
            <div className="divider" id="photo-divider" role="slider" tabIndex={0} aria-label={t("Show more of {year} or of today", { year: photo.year })}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)} style={{ left: `${split * 100}%` }} onKeyDown={slideKey}>
              {split > 0.2 && <b className="before">{t(photo.date)}</b>}{split < 0.8 && <b className="after">{t("Today, 3D map")}</b>}<span aria-hidden="true" />
            </div>
          </div>
        )}
        {recent && today && <img className="recent" src={picture(photo.today!)} alt={`${t(photo.title)}, ${t(today.date)}. ${t(today.note)}`} />}
        {(problem || failed) ? <p className="state" role="alert">{problem ?? t("This photo could not be loaded.")}</p>
          : !scene && <p className="state" role="status">{t("Loading the park of today…")}</p>}
      </div>
      <footer>
        <div className="scroller">
          <div className="photostrip" ref={strip} role="radiogroup" aria-label={t("Photos")}>
            {file.photos.map(({ id, year, title }) => (
              <label key={id} title={t(title)}>
                <input type="radio" name="photo" id={`photo-${id}`} checked={id === photo.id} onChange={() => onPhoto(id)} aria-label={`${year}, ${t(title)}`} />
                <span><img src={picture(`${id}_small`)} alt="" draggable={false} /><b>{year}</b></span>
              </label>
            ))}
          </div>
          <div className="about">
            <div>
              <h3>{t(photo.title)}</h3>
              <p>{t(photo.shows)} {t(photo.changed)}</p>
              <p className="ways">
                {today && <button id="photo-recent" className="link" aria-pressed={recent} onClick={() => setRecent(!recent)}>{recent ? t("Compare with the 3D map") : t("See a photo from {date}", { date: t(today.date) })}</button>}
                <button id="photo-walk" className="link" onClick={onWalk}>{t("Walk on from here")}</button>
              </p>
            </div>
            <div>
              {recent && today ? <p className="note">{t(today.note)} <Credits of={today} /></p> : (
                <>
                  <p><b className="basis">{t(photo.basis === "solved" ? "Spot worked out" : "Spot estimated")}</b>{t(" to within about {within_m} m.", { within_m: photo.within_m })} {t(photo.how)}</p>
                  <p className="note">{t(photo.date)}. <Credits of={photo} />{photo.cropped && t(" Caption strip cut off.")}{t(photo.season.snow ? " The 3D map is drawn in clear daylight and in the photo’s season, with snow." : " The 3D map is drawn in clear daylight and in the photo’s season.")}{t(" Trees and shrubs closer than 8 m are left out.")}</p>
                </>
              )}
            </div>
          </div>
        </div>
      </footer>
    </section>
  );
}

const Credits = ({ of }: { of: OldPhoto | TodayPhoto }) => (
  <>{t("Photo: {author}.", { author: of.author === "unknown" ? t("photographer unknown") : of.author.replace(/^unknown\b/, (word) => t(word)) })} {of.licence_url ? <a href={of.licence_url} target="_blank" rel="noreferrer">{t(of.licence)}</a> : t(of.licence)}, <a href={of.source} target="_blank" rel="noreferrer">{t("Wikimedia Commons")}</a>.</>
);

/** Leads from the plans and aerial photos to the photos taken on the ground, and back. */
export function PastSwitch({ ground = false, onAbove, onGround }: { ground?: boolean; onAbove?: () => void; onGround?: () => void }) {
  return (
    <fieldset className="switch pastswitch">
      <legend>{t("Pictures")}</legend>
      <label><input type="radio" id="past-above" name="past" checked={!ground} onChange={() => onAbove?.()} /><span>{t("From above")}</span></label>
      <label><input type="radio" id="past-ground" name="past" checked={ground} onChange={() => onGround?.()} /><span>{t("From the ground")}</span></label>
    </fieldset>
  );
}
