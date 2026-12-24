/** Old photos taken on the ground, and the camera that stands where each photographer stood. */
import type * as THREE from "three";
import { load } from "../data/data.ts";
import { NO_SNOW, previewSnow, type Snow } from "../live/snow.ts";
import { type PlaceFacts, within } from "../places/placeFacts.ts";
import type { Light } from "../scene/scene.ts";

/** Worked out by the pipeline (photos.py), which explains the fields. Lengths in the picture are shares of its width. */
export interface PhotoCamera {
  x: number; y: number; eye: number; heading: number; slope: number; fov: number; side: number; roll: number; tilted: boolean;
}
interface Credit { author: string; licence: string; licence_url: string | null; source: string }
export interface OldPhoto extends Credit {
  id: string; title: string; year: number; date: string; shows: string; changed: string;
  /** Solved from known buildings alone, or also from something assumed. */
  basis: "solved" | "estimated";
  how: string;
  season: { day: number; snow?: boolean };
  cropped: boolean;
  size: [width: number, height: number];
  camera: PhotoCamera;
  within_m: number;
  from: [lon: number, lat: number];
  of: [lon: number, lat: number];
  /** A photo of our time that shows about the same. */
  today?: string;
}
export interface TodayPhoto extends Credit { date: string; note: string; size: [width: number, height: number] }
export interface PhotosFile { photos: OldPhoto[]; todays: Record<string, TodayPhoto> }

/** Where a photo lies over the map, in the map's own points. */
export interface Box { x: number; y: number; width: number; height: number }
export interface PhotoView { camera: PhotoCamera; box: Box }

export const loadPhotos = () => load<PhotosFile>("photos/photos.json");

/** The largest box with the photo's shape inside a frame. */
export function fitBox([width, height]: [number, number], frame: Box): Box {
  const scale = Math.min(frame.width / width, frame.height / height);
  const [w, h] = [width * scale, height * scale];
  return { x: frame.x + (frame.width - w) / 2, y: frame.y + (frame.height - h) / 2, width: w, height: h };
}

export const photoPose = ({ camera }: OldPhoto, box: Box) => ({
  x: camera.x, y: camera.y, heading: camera.heading, tilt: camera.tilted ? (Math.atan(camera.slope) * 180) / Math.PI : 0, photo: { camera, box },
});

/**
 * Gives the 3D camera the lens of the old one, so that the photo's box shows what the photo shows,
 * and the map goes on around it. Must run after the camera was turned to its direction.
 */
export function aimLikePhoto(eye: THREE.PerspectiveCamera, { camera, box }: PhotoView, width: number, height: number): void {
  const focal = 0.5 / Math.tan((camera.fov * Math.PI) / 360);
  const middle = { x: 0.5 + camera.side, y: box.height / box.width / 2 + (camera.tilted ? 0 : camera.slope) };
  const across = (x: number) => (((x - box.x) / box.width - middle.x) / focal) * eye.near;
  const up = (y: number) => ((middle.y - (y - box.y) / box.width) / focal) * eye.near;
  eye.projectionMatrix.makePerspective(across(0), across(width), up(0), up(height), eye.near, eye.far);
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  eye.rotateZ((-camera.roll * Math.PI) / 180);
}

/** Clear daylight from behind the photographer, as far as the sun gets round there. The real light of that day is unknown. */
export function photoLight({ camera, season }: OldPhoto): Light {
  const behind = (camera.heading + 180 - 40) % 360;
  return { elevation: season.snow ? 14 : 38, azimuth: Math.min(255, Math.max(105, behind)), cloud: 0 };
}
export const photoSnow = ({ season }: OldPhoto): Snow => (season.snow ? previewSnow(8) : NO_SNOW);

/** Photos taken in or of a place, oldest first. */
export const photosNear = ({ photos }: PhotosFile, place: Pick<PlaceFacts, "zone">): OldPhoto[] =>
  photos.filter(({ from, of }) => within(from, place.zone) || within(of, place.zone));
