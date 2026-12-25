/**
 * Tools to shape stone and bronze from simple solids. All shapes of one monument end up in a single
 * mesh with a colour per corner, so each monument costs the graphics card one drawing call.
 * Model space: x to the right, z up, and the front looks towards -y. Units are metres.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Point = [number, number, number];
/** A cross-section of a lofted shape: height, half widths and an optional shift of the middle. */
export type Ring = [z: number, rx: number, ry: number, dx?: number, dy?: number];
export interface Paint { colour: string; shine?: number }

export class Sculptor {
  private parts: THREE.BufferGeometry[] = [];
  private frames: THREE.Matrix4[] = [new THREE.Matrix4()];

  /** Everything made inside `work` is moved, turned (degrees, seen from above, anticlockwise) and scaled. */
  within(at: Point, turn: number, scale: number, work: () => void): void {
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(...at),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (turn * Math.PI) / 180), new THREE.Vector3(scale, scale, scale));
    this.frames.push(this.frames.at(-1)!.clone().multiply(frame));
    work();
    this.frames.pop();
  }

  /** Mirrors the work from right to left as well. */
  both(work: () => void): void {
    work();
    this.frames.push(this.frames.at(-1)!.clone().multiply(new THREE.Matrix4().makeScale(-1, 1, 1)));
    work();
    this.frames.pop();
  }

  add(shape: THREE.BufferGeometry, { colour, shine = 0 }: Paint): void {
    const frame = this.frames.at(-1)!;
    const part = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(part.attributes)) if (name !== "position" && name !== "normal") part.deleteAttribute(name);
    if (!part.attributes.normal) part.computeVertexNormals();
    part.applyMatrix4(frame);
    const { count } = part.attributes.position;
    if (frame.determinant() < 0) {   // a mirrored triangle runs the wrong way round
      for (const attribute of [part.attributes.position, part.attributes.normal]) {
        const a = attribute.array;
        for (let i = 0; i < count; i += 3) for (let k = 0; k < 3; k++) {
          const [p, q] = [3 * (i + 1) + k, 3 * (i + 2) + k];
          [a[p], a[q]] = [a[q], a[p]];
        }
      }
    }
    const { r, g, b } = new THREE.Color(colour);
    const paint = new Float32Array(count * 4);
    for (let i = 0; i < paint.length; i += 4) {
      paint[i] = r;
      paint[i + 1] = g;
      paint[i + 2] = b;
      paint[i + 3] = shine;
    }
    part.setAttribute("paint", new THREE.BufferAttribute(paint, 4));
    this.parts.push(part);
  }

  finish(): THREE.BufferGeometry {
    return mergeGeometries(this.parts)!;
  }

  /** The paint as ordinary corner colours, for materials without shine. */
  finishColoured(): THREE.BufferGeometry {
    const shape = this.finish();
    const { paint } = shape.attributes;
    const colours = new Float32Array(paint.count * 3);
    for (let i = 0; i < paint.count; i++) colours.set([paint.getX(i), paint.getY(i), paint.getZ(i)], i * 3);
    shape.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    shape.deleteAttribute("paint");
    return shape;
  }

  /** The same with normals and colours in one byte per value: a third of the memory, no visible difference. */
  finishSmall(): THREE.BufferGeometry {
    const shape = this.finish();
    const { normal, paint } = shape.attributes;
    const small = new Int8Array(normal.count * 4);
    for (let i = 0; i < normal.count; i++) for (let k = 0; k < 3; k++) small[i * 4 + k] = normal.array[i * 3 + k] * 127;
    shape.setAttribute("normal", new THREE.BufferAttribute(small, 4, true));
    // Square roots keep dark colours apart; the material squares them again
    const colours = new Uint8Array(paint.array.length);
    for (let i = 0; i < colours.length; i++) colours[i] = Math.round(Math.sqrt(paint.array[i]) * 255);
    shape.setAttribute("paint", new THREE.BufferAttribute(colours, 4, true));
    return shape;
  }

  /** A block between two corners. */
  block([x0, y0, z0]: Point, [x1, y1, z1]: Point, paint: Paint): void {
    this.add(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))
      .translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), paint);
  }

  /** A block on a middle point: half width, half depth, bottom and top. */
  slab(rx: number, ry: number, z0: number, z1: number, paint: Paint, [x, y]: [number, number] = [0, 0]): void {
    this.block([x - rx, y - ry, z0], [x + rx, y + ry, z1], paint);
  }

  /** A turned shape: [radius, height] pairs from bottom to top. Few sides give a prism. */
  turned(profile: [number, number][], sides: number, paint: Paint, [x, y]: [number, number] = [0, 0], start = 0): void {
    const shape = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), sides, start).rotateX(Math.PI / 2).translate(x, y, 0);
    this.add(sides < 10 ? facets(shape) : shape, paint);
  }

  /** Oval cross-sections joined to one skin. Folds run up and down, as in heavy cloth. */
  loft(rings: Ring[], paint: Paint, { folds = 0, depth = 0, sides = 16 } = {}): void {
    const around = folds ? folds * 4 : sides;
    const at = ([z, rx, ry, dx = 0, dy = 0]: Ring, k: number): Point => {
      const angle = (k / around) * 2 * Math.PI;
      const fold = 1 - depth * (0.5 + 0.5 * Math.cos(folds * angle)) * (0.75 + 0.25 * Math.sin(3 * angle + 9 * z));
      return [dx + rx * fold * Math.cos(angle), dy + ry * fold * Math.sin(angle), z];
    };
    const position: number[] = [];
    const index: number[] = [];
    for (const ring of rings) for (let k = 0; k < around; k++) position.push(...at(ring, k));
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < around; k++) {
      const [a, b] = [(i - 1) * around + k, (i - 1) * around + ((k + 1) % around)];
      index.push(a, b, b + around, a, b + around, a + around);
    }
    for (const i of [0, rings.length - 1]) {
      const [z, , , dx = 0, dy = 0] = rings[i];
      const middle = position.length / 3;
      position.push(dx, dy, z);
      for (let k = 0; k < around; k++) {
        const [a, b] = [i * around + k, i * around + ((k + 1) % around)];
        index.push(...(i ? [middle, a, b] : [middle, b, a]));
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    shape.setIndex(index);
    shape.computeVertexNormals();
    this.add(shape, paint);
  }

  /** A rounded tube through points, each with its own radius: arms, legs, necks. */
  limb(points: Point[], radii: number[], paint: Paint, sides = 8): void {
    const v = points.map((p) => new THREE.Vector3(...p));
    v.forEach((p, i) => {
      this.add(new THREE.SphereGeometry(radii[i], sides, Math.max(4, sides >> 1)).translate(p.x, p.y, p.z), paint);
      if (!i) return;
      const way = p.clone().sub(v[i - 1]);
      this.add(new THREE.CylinderGeometry(radii[i], radii[i - 1], way.length(), sides, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()))
        .translate((p.x + v[i - 1].x) / 2, (p.y + v[i - 1].y) / 2, (p.z + v[i - 1].z) / 2), paint);
    });
  }

  ball([x, y, z]: Point, [rx, ry, rz]: Point, paint: Paint, sides = 10): void {
    this.add(new THREE.SphereGeometry(1, sides, Math.max(5, Math.round(sides * 0.7))).rotateX(Math.PI / 2).scale(rx, ry, rz).translate(x, y, z), paint);
  }

  /** A ring standing upright and facing the front, such as a wreath. */
  wreath([x, y, z]: Point, radius: number, thick: number, paint: Paint): void {
    this.add(new THREE.TorusGeometry(radius, thick, 6, 20).rotateX(Math.PI / 2).translate(x, y, z), paint);
  }

  /** A roof with two slopes; the ridge runs along x or y. Gables take the wall's paint. */
  roof([x0, y0]: [number, number], [x1, y1]: [number, number], eaves: number, ridge: number, along: "x" | "y", cover: Paint, wall: Paint): void {
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const [a, b]: [Point, Point] = along === "x" ? [[x0, my, ridge], [x1, my, ridge]] : [[mx, y0, ridge], [mx, y1, ridge]];
    const c: Point[] = [[x0, y0, eaves], [x1, y0, eaves], [x1, y1, eaves], [x0, y1, eaves]];
    const slopes = along === "x" ? [c[0], c[1], b, c[0], b, a, c[2], c[3], a, c[2], a, b] : [c[1], c[2], b, c[1], b, a, c[3], c[0], a, c[3], a, b];
    this.triangles(slopes, cover);
    this.triangles(along === "x" ? [c[3], c[0], a, c[1], c[2], b] : [c[0], c[1], a, c[2], c[3], b], wall);
  }

  triangles(corners: Point[], paint: Paint): void {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
    this.add(shape, paint);
  }

  /** A shaft with grooves, slimmer at the top. */
  fluted([x, y]: [number, number], z0: number, z1: number, r0: number, r1: number, flutes: number, paint: Paint): void {
    const around = flutes * 4;
    // Two points on the ridge and two in the groove, with a slight swelling in the middle
    const rings = [[z0, r0], [z0 + 0.45 * (z1 - z0), r0 + 0.42 * (r1 - r0)], [z1, r1]];
    const at = (ring: number, k: number): Point => {
      const [z, r] = rings[ring];
      const angle = ((k + [0, 0.5, -0.32, 0.32][k % 4]) / around) * 2 * Math.PI;
      const radius = r * (k % 4 < 2 ? 1 : 0.93);
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z];
    };
    const corners: Point[] = [];
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < around; k++) {
      const [a, b, c, d] = [at(i - 1, k), at(i - 1, (k + 1) % around), at(i, (k + 1) % around), at(i, k)];
      corners.push(a, b, c, a, c, d);
    }
    this.triangles(corners, paint);
  }

  /** A Doric column: slab, base, grooved shaft and capital. `r` is the radius at the foot. */
  doric([x, y]: [number, number], z0: number, z1: number, r: number, paint: Paint, foot: Paint, flutes = 20): void {
    const top = r * 0.83;
    this.slab(r * 1.12, r * 1.12, z0, z0 + 0.32 * r, foot, [x, y]);
    this.turned([[r * 1.1, z0 + 0.32 * r], [r * 1.12, z0 + 0.45 * r], [r * 1.02, z0 + 0.62 * r]], 20, paint, [x, y]);
    this.fluted([x, y], z0 + 0.6 * r, z1 - 0.95 * r, r, top, flutes, paint);
    this.turned([[top * 1.03, z1 - 0.95 * r], [top * 1.03, z1 - 0.7 * r], [r * 1.12, z1 - 0.38 * r]], 20, paint, [x, y]);
    this.slab(r * 1.17, r * 1.17, z1 - 0.38 * r, z1, paint, [x, y]);
  }
}

/** Gives every triangle its own flat side. */
function facets(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
