import { item, legs, type FurnitureDef } from './def';
import type { Kit } from './kit';

function bench(k: Kit): void {
  const w = 1.5;
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.12);
    k.box('metalBlack', 0.04, 0.42, 0.05, { x, z: 0.18 });
    k.box('metalBlack', 0.04, 0.8, 0.05, { x, z: -0.2, rx: -0.1 });
    k.box('metalBlack', 0.04, 0.04, 0.5, { x, y: 0.4 });
    k.box('metalBlack', 0.04, 0.04, 0.5, { x, y: 0.62, z: 0.02 });
  }
  for (let i = 0; i < 4; i++) k.box('woodOutdoor', w, 0.035, 0.09, { y: 0.42, z: 0.2 - i * 0.11 }, 0.008);
  for (let i = 0; i < 3; i++) k.box('woodOutdoor', w, 0.09, 0.03, { y: 0.52 + i * 0.1, z: -0.24 - i * 0.012, rx: -0.1 }, 0.008);
}

function swing(k: Kit): void {
  const w = 2.0;
  const d = 1.4;
  const h = 2.1;
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.05);
    k.rod('woodOutdoor', { x, y: 0.014, z: d / 2 - 0.05 }, { x, y: h - 0.05, z: 0 }, 0.045, 8);
    k.rod('woodOutdoor', { x, y: 0.014, z: -d / 2 + 0.05 }, { x, y: h - 0.05, z: 0 }, 0.045, 8);
  }
  k.box('woodOutdoor', w, 0.1, 0.1, { y: h - 0.1 });
  const sw = 1.3;
  for (const sx of [-1, 1]) {
    k.rod('rope', { x: sx * (sw / 2 - 0.05), y: h - 0.1, z: 0 }, { x: sx * (sw / 2 - 0.05), y: 0.5, z: 0.05 }, 0.01, 6);
    k.rod('rope', { x: sx * (sw / 2 - 0.05), y: h - 0.1, z: 0 }, { x: sx * (sw / 2 - 0.05), y: 0.9, z: -0.2 }, 0.01, 6);
  }
  k.box('woodOutdoor', sw, 0.05, 0.48, { y: 0.45, z: 0.02 }, 0.01);
  k.box('woodOutdoor', sw, 0.42, 0.04, { y: 0.5, z: -0.22, rx: -0.18 }, 0.01);
  if (k.detail) k.box('fabricTerracotta', sw - 0.1, 0.06, 0.42, { y: 0.5, z: 0.03 }, 0.025);
}

function gazebo(k: Kit): void {
  const s = 3.0;
  const postH = 2.3;
  k.box('woodOutdoor', s, 0.15, s, {}, 0.01);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    k.box('woodOutdoor', 0.12, postH, 0.12, { x: x * (s / 2 - 0.12), y: 0.15, z: z * (s / 2 - 0.12) });
  }
  for (const sz of [-1, 1]) k.box('woodOutdoor', s, 0.14, 0.1, { y: 0.15 + postH, z: sz * (s / 2 - 0.12) });
  for (const sx of [-1, 1]) k.box('woodOutdoor', 0.1, 0.14, s, { x: sx * (s / 2 - 0.12), y: 0.15 + postH });
  for (const sx of [-1, 1]) k.box('woodOutdoor', 0.06, 0.06, s - 0.4, { x: sx * (s / 2 - 0.12), y: 0.95 });
  k.box('woodOutdoor', 0.06, 0.06, s - 0.4, { z: -(s / 2 - 0.12), y: 0.95, ry: Math.PI / 2 });
  const roofY = 0.15 + postH + 0.14;
  const reach = (s / 2 + 0.25) * Math.SQRT2;
  k.cyl('roofTile', 0, reach, 0.85, { y: roofY, ry: Math.PI / 4 }, 4);
}

function tableSet(k: Kit): void {
  k.cyl('woodOutdoor', 0.5, 0.5, 0.04, { y: 0.71 });
  k.cyl('metalBlack', 0.035, 0.035, 0.71, {});
  k.cyl('metalBlack', 0.28, 0.3, 0.03, {});
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ry = a + Math.PI; // chair front (+Z local) faces the table
    const cx = Math.sin(a) * 0.78;
    const cz = Math.cos(a) * 0.78;
    const at = (lx: number, y: number, lz: number, rx = 0) => ({
      x: cx + lx * Math.cos(ry) + lz * Math.sin(ry),
      y,
      z: cz - lx * Math.sin(ry) + lz * Math.cos(ry),
      ry,
      rx,
    });
    for (const lx of [-0.18, 0.18]) for (const lz of [-0.18, 0.18]) k.box('metalBlack', 0.025, 0.44, 0.025, at(lx, 0, lz));
    k.box('woodOutdoor', 0.44, 0.04, 0.44, at(0, 0.44, 0), 0.01);
    k.box('woodOutdoor', 0.44, 0.42, 0.04, at(0, 0.46, -0.2, -0.1), 0.01);
  }
}

function grill(k: Kit): void {
  const w = 1.0;
  const d = 0.35;
  legs(k, 'metalBlack', w, d, 0.62, { inset: 0.04, r: 0.015, square: true });
  k.box('metalRusty', w, 0.2, d, { y: 0.62 });
  k.box('charcoal', w - 0.04, 0.02, d - 0.04, { y: 0.74 });
  k.box('metalBlack', w - 0.1, 0.02, 0.02, { y: 0.3, z: d / 2 - 0.04 });
  const skewers = k.detail ? 7 : 4;
  for (let i = 0; i < skewers; i++) k.box('metalSteel', 0.008, 0.008, d + 0.1, { x: -0.36 + (i * 0.72) / (skewers - 1), y: 0.82 });
}

function tapchan(k: Kit): void {
  const s = 2.0;
  legs(k, 'woodWalnut', s, s, 0.45, { inset: 0.06, r: 0.04, square: true });
  k.box('woodWalnut', s, 0.06, s, { y: 0.45 });
  for (const [x, z, w, d] of [[0, -s / 2 + 0.03, s, 0.06], [-s / 2 + 0.03, 0, 0.06, s], [s / 2 - 0.03, 0, 0.06, s]] as const) {
    k.box('woodWalnut', w, 0.04, d, { x, y: 0.82, z });
    if (k.detail) for (let i = -3; i <= 3; i++) k.box('woodWalnut', 0.03, 0.31, 0.03, d > w ? { x, y: 0.51, z: i * 0.27 } : { x: i * 0.27, y: 0.51, z });
  }
  k.box('fabricTerracotta', s - 0.14, 0.06, s - 0.14, { y: 0.51 }, 0.02);
  k.box('woodOak', 0.9, 0.04, 0.6, { y: 0.77 }, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('woodOak', 0.04, 0.2, 0.04, { x: sx * 0.4, y: 0.57, z: sz * 0.25 });
}

/** Yard and garden items. */
export const OUTDOOR: readonly FurnitureDef[] = [
  item('outdoor-bench', 'outdoor', 'yard', [1.5, 0.62, 0.86], bench, { outdoor: true }),
  item('outdoor-swing', 'outdoor', 'yard', [2.0, 1.4, 2.1], swing, { outdoor: true }),
  item('outdoor-gazebo', 'outdoor', 'yard', [3.5, 3.5, 3.45], gazebo, { outdoor: true }),
  item('outdoor-table-set', 'outdoor', 'table', [2.0, 2.0, 0.9], tableSet, { outdoor: true }),
  item('outdoor-grill', 'outdoor', 'flame', [1.0, 0.45, 0.84], grill, { outdoor: true }),
  item('outdoor-tapchan', 'outdoor', 'yard', [2.0, 2.0, 0.86], tapchan, { outdoor: true }),
];
