import * as THREE from 'three';
import { item, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { At, Kit } from './kit';

/** Lathe stretched along Z (oval bowls/basins); profile must go upward. */
function ovalLathe(k: Kit, finish: Finish, profile: readonly (readonly [number, number])[], stretchZ: number, at: At): void {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), Math.max(8, k.seg));
  geo.scale(1, 1, stretchZ);
  k.add(finish, geo, at);
}

function toilet(k: Kit): void {
  const d = 0.68;
  k.box('ceramic', 0.38, 0.4, 0.17, { y: 0.38, z: -d / 2 + 0.085 }, 0.03);
  k.box('ceramic', 0.4, 0.03, 0.19, { y: 0.78, z: -d / 2 + 0.095 }, 0.012);
  if (k.detail) k.cyl('metalChrome', 0.022, 0.022, 0.01, { y: 0.81, z: -d / 2 + 0.095 });
  ovalLathe(k, 'ceramic', [[0.11, 0], [0.12, 0.12], [0.15, 0.26], [0.18, 0.38], [0.17, 0.4]], 1.3, { z: 0.07 });
  const seat = new THREE.TorusGeometry(0.15, 0.022, Math.max(4, k.seg / 2), Math.max(12, k.seg));
  seat.rotateX(Math.PI / 2);
  seat.scale(1, 1, 1.3);
  k.add('plasticWhite', seat, { y: 0.41, z: 0.07 });
}

function vanity(k: Kit): void {
  const w = 0.6;
  const d = 0.46;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('metalChrome', 0.025, 0.18, 0.025, { x: sx * (w / 2 - 0.04), z: sz * (d / 2 - 0.04) });
  k.box('woodOak', w, 0.62, d, { y: 0.18 }, 0.008);
  k.box('woodOak', w - 0.02, 0.29, 0.015, { y: 0.49, z: d / 2 }, 0.004);
  k.box('woodOak', w - 0.02, 0.29, 0.015, { y: 0.19, z: d / 2 }, 0.004);
  if (k.detail) for (const y of [0.74, 0.44]) k.box('metalChrome', 0.12, 0.012, 0.015, { y, z: d / 2 + 0.012 });
  k.box('ceramic', w + 0.02, 0.05, d + 0.02, { y: 0.8 }, 0.012);
  ovalLathe(k, 'ceramic', [[0.12, 0], [0.18, 0.03], [0.2, 0.08], [0.2, 0.1]], 0.75, { y: 0.8, z: 0.03 });
  k.cyl('metalChrome', 0.018, 0.022, 0.2, { y: 0.85, z: -d / 2 + 0.06 });
  k.rod('metalChrome', { x: 0, y: 1.03, z: -d / 2 + 0.06 }, { x: 0, y: 1.04, z: -d / 2 + 0.2 }, 0.011);
}

function bathtub(k: Kit): void {
  const w = 1.7;
  const d = 0.75;
  const h = 0.58;
  const t = 0.08;
  k.box('ceramic', w, 0.1, d, {}, 0.03);
  for (const sz of [-1, 1]) k.box('ceramic', w, h - 0.1, t, { y: 0.1, z: sz * (d / 2 - t / 2) }, 0.03);
  for (const sx of [-1, 1]) k.box('ceramic', t, h - 0.1, d - 2 * t, { x: sx * (w / 2 - t / 2), y: 0.1 }, 0.03);
  if (k.detail) k.box('water', w - 2 * t, 0.01, d - 2 * t, { y: 0.34 });
  k.cyl('metalChrome', 0.02, 0.02, 0.12, { x: -w / 2 + 0.04, y: h });
  k.rod('metalChrome', { x: -w / 2 + 0.04, y: h + 0.11, z: 0 }, { x: -w / 2 + 0.17, y: h + 0.1, z: 0 }, 0.012);
}

function shower(k: Kit): void {
  const s = 0.9;
  const h = 2.0;
  k.box('ceramic', s, 0.08, s, {}, 0.01);
  k.box('glass', s - 0.02, h - 0.1, 0.008, { y: 0.08, z: s / 2 - 0.01 });
  k.box('glass', 0.008, h - 0.1, s - 0.02, { x: s / 2 - 0.01, y: 0.08 });
  for (const [x, z] of [[s / 2 - 0.01, s / 2 - 0.01], [-s / 2 + 0.01, s / 2 - 0.01], [s / 2 - 0.01, -s / 2 + 0.01]] as const) {
    k.box('metalChrome', 0.02, h - 0.08, 0.02, { x, y: 0.08, z });
  }
  k.box('metalChrome', s, 0.02, 0.02, { y: h - 0.02, z: s / 2 - 0.01 });
  k.box('metalChrome', 0.02, 0.02, s, { x: s / 2 - 0.01, y: h - 0.02 });
  k.cyl('metalChrome', 0.012, 0.012, 1.0, { x: -s / 2 + 0.12, y: 0.9, z: -s / 2 + 0.04 });
  k.rod('metalChrome', { x: -s / 2 + 0.12, y: 1.9, z: -s / 2 + 0.04 }, { x: -s / 2 + 0.12, y: 1.9, z: -s / 2 + 0.25 }, 0.01);
  k.cyl('metalChrome', 0.1, 0.1, 0.012, { x: -s / 2 + 0.12, y: 1.86, z: -s / 2 + 0.3 });
}

function washer(k: Kit): void {
  const w = 0.6;
  const d = 0.58;
  k.box('plasticWhite', w, 0.85, d, {}, 0.02);
  k.box('plasticGrey', w - 0.04, 0.1, 0.01, { y: 0.72, z: d / 2 }, 0.004);
  k.ring('metalChrome', 0.17, 0.025, { y: 0.4, z: d / 2 });
  k.cyl('screen', 0.15, 0.15, 0.02, { y: 0.4, z: d / 2 - 0.01, rx: Math.PI / 2 });
  if (k.detail) k.cyl('plasticGrey', 0.03, 0.03, 0.02, { x: 0.2, y: 0.77, z: d / 2, rx: Math.PI / 2 });
}

/** Bathroom fixtures. */
export const BATH: readonly FurnitureDef[] = [
  item('bath-toilet', 'bath', 'bath', [0.4, 0.68, 0.82], toilet),
  item('bath-sink', 'bath', 'drop', [0.62, 0.48, 1.05], vanity),
  item('bath-tub', 'bath', 'bath', [1.7, 0.75, 0.7], bathtub),
  item('bath-shower', 'bath', 'drop', [0.9, 0.9, 2.0], shower),
  item('bath-washer', 'bath', 'bath', [0.6, 0.62, 0.85], washer),
];
