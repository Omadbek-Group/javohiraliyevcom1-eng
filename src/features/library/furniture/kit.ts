import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import type { GraphicsQuality } from '../../../core/settings';
import { createFinishMaterial, type Finish } from './finishes';

/** Placement of a part: rotations (rad, applied X → Z → Y around the part's base point), then translation. */
export interface At {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

/**
 * Small modeling kit for procedural furniture. Parts are collected per finish and merged into ONE mesh
 * per finish when `build()` is called (few draw calls per object). All sizes in meters; boxes and
 * cylinders are positioned by their BOTTOM center so objects are easy to stack from the floor up.
 */
export class Kit {
  readonly quality: GraphicsQuality;
  /** Round segments for cylinders/lathes (from GRAPHICS_PRESETS). */
  readonly seg: number;
  /** false on low quality: builders skip tiny details (knobs, buttons, fruit) — the low-poly LOD. */
  readonly detail: boolean;
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();

  constructor(quality: GraphicsQuality) {
    this.quality = quality;
    this.seg = GRAPHICS_PRESETS[quality].curveSegments;
    this.detail = quality !== 'low';
  }

  /** Adds an already created geometry (moved by `at`). */
  add(finish: Finish, geo: THREE.BufferGeometry, at: At = {}): this {
    if (at.rx) geo.rotateX(at.rx);
    if (at.rz) geo.rotateZ(at.rz);
    if (at.ry) geo.rotateY(at.ry);
    geo.translate(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    const list = this.parts.get(finish);
    if (list) list.push(geo);
    else this.parts.set(finish, [geo]);
    return this;
  }

  /** Box w × h × d whose bottom center is at `at`. `radius` rounds the edges on medium/high. */
  box(finish: Finish, w: number, h: number, d: number, at: At = {}, radius = 0): this {
    const r = Math.min(radius, w / 2, h / 2, d / 2) * 0.999;
    const geo = r > 0.002 && this.detail ? new RoundedBoxGeometry(w, h, d, this.quality === 'high' ? 3 : 2, r) : new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    return this.add(finish, geo, at);
  }

  /** Cylinder (or cone/frustum) with its bottom center at `at`. */
  cyl(finish: Finish, rTop: number, rBottom: number, h: number, at: At = {}, seg = this.seg): this {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, Math.max(3, seg), 1);
    geo.translate(0, h / 2, 0);
    return this.add(finish, geo, at);
  }

  /** Ellipsoid centered at `at` with radii (rx, ry, rz). */
  blob(finish: Finish, rx: number, ry: number, rz: number, at: At = {}, smooth = true): this {
    const geo = smooth
      ? new THREE.SphereGeometry(1, Math.max(6, this.seg), Math.max(4, Math.round(this.seg * 0.6)))
      : new THREE.IcosahedronGeometry(1, this.detail ? 1 : 0);
    geo.scale(rx, ry, rz);
    return this.add(finish, geo, at);
  }

  /** Surface of revolution around +Y from [radius, y] points (pots, shades, bowls). */
  lathe(finish: Finish, profile: readonly (readonly [number, number])[], at: At = {}): this {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
    // LatheGeometry faces outward only when the profile goes upward
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first && last && first.y > last.y) pts.reverse();
    return this.add(finish, new THREE.LatheGeometry(pts, Math.max(6, this.seg)), at);
  }

  /** Torus (ring) lying in the XY plane, centered at `at`. */
  ring(finish: Finish, radius: number, tube: number, at: At = {}, arc = Math.PI * 2): this {
    return this.add(finish, new THREE.TorusGeometry(radius, tube, Math.max(4, this.seg / 2), Math.max(8, this.seg), arc), at);
  }

  /** Straight rod (cylinder) from point a to point b. */
  rod(finish: Finish, a: THREE.Vector3Like, b: THREE.Vector3Like, radius: number, seg = Math.max(6, this.seg / 2)): this {
    const va = new THREE.Vector3(a.x, a.y, a.z);
    const vb = new THREE.Vector3(b.x, b.y, b.z);
    const len = va.distanceTo(vb);
    if (len < 1e-6) return this;
    const geo = new THREE.CylinderGeometry(radius, radius, len, seg, 1);
    const dir = vb.clone().sub(va).normalize();
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const mid = va.add(vb).multiplyScalar(0.5);
    return this.add(finish, geo, { x: mid.x, y: mid.y, z: mid.z });
  }

  /** Merges parts per finish into meshes and returns the finished object (origin = floor center). */
  build(name: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    const shadows = GRAPHICS_PRESETS[this.quality].shadows;
    this.parts.forEach((geos, finish) => {
      const flat = geos.map((g) => {
        const n = g.index ? g.toNonIndexed() : g;
        if (n !== g) g.dispose();
        n.clearGroups();
        return n;
      });
      const merged = mergeGeometries(flat, false);
      flat.forEach((g) => g.dispose());
      if (!merged) throw new Error(`Could not merge parts of ${name} (${finish})`);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, createFinishMaterial(finish, this.quality));
      mesh.name = finish;
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      group.add(mesh);
    });
    this.parts.clear();
    return group;
  }
}
