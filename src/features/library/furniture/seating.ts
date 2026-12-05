import { item, legs, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { Kit } from './kit';

interface SofaSpec {
  w: number;
  d: number;
  h: number;
  seats: number;
  fabric: Finish;
  legFinish: Finish;
  arm?: number;
  armH?: number;
}

/** Upholstered sofa/armchair body facing +Z: legs, base, seat cushions, back, back cushions, arms. */
function upholstered(k: Kit, s: SofaSpec): void {
  const arm = s.arm ?? 0.18;
  const armH = s.armH ?? 0.62;
  const legH = 0.1;
  const back = 0.2;
  legs(k, s.legFinish, s.w, s.d, legH, { inset: 0.07, r: 0.018, taper: 0.7 });
  k.box(s.fabric, s.w, 0.22, s.d, { y: legH }, 0.03);
  k.box(s.fabric, s.w, s.h - legH - 0.22, back, { y: legH + 0.22, z: -s.d / 2 + back / 2 }, 0.05);
  for (const sx of [-1, 1]) k.box(s.fabric, arm, armH - legH, s.d, { x: sx * (s.w / 2 - arm / 2), y: legH }, 0.06);
  const inner = s.w - arm * 2;
  const cw = inner / s.seats;
  const seatD = s.d - back - 0.02;
  for (let i = 0; i < s.seats; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    k.box(s.fabric, cw - 0.01, 0.14, seatD, { x, y: legH + 0.22, z: s.d / 2 - seatD / 2 }, 0.05);
    if (k.detail) k.box(s.fabric, cw - 0.03, 0.4, 0.13, { x, y: legH + 0.36, z: -s.d / 2 + back + 0.06, rx: -0.14 }, 0.06);
  }
}

function cornerSofa(k: Kit): void {
  const w = 2.6;
  const d = 1.6;
  const mainD = 0.92;
  const f: Finish = 'fabricGrey';
  const zMain = -d / 2 + mainD / 2;
  legs(k, 'metalBlack', w, d, 0.1, { inset: 0.07, r: 0.018 });
  k.box(f, w, 0.22, mainD, { y: 0.1, z: zMain }, 0.03);
  const chaiseW = 0.95;
  const chaiseD = d - mainD;
  k.box(f, chaiseW, 0.22, chaiseD, { x: w / 2 - chaiseW / 2, y: 0.1, z: d / 2 - chaiseD / 2 }, 0.03);
  k.box(f, w, 0.52, 0.2, { y: 0.32, z: -d / 2 + 0.1 }, 0.05);
  k.box(f, 0.18, 0.52, mainD, { x: -w / 2 + 0.09, y: 0.1, z: zMain }, 0.06);
  const seats = [-0.75, 0.15];
  for (const x of seats) k.box(f, 0.88, 0.14, mainD - 0.22, { x, y: 0.32, z: zMain + 0.1 }, 0.05);
  k.box(f, chaiseW - 0.02, 0.14, d - 0.22, { x: w / 2 - chaiseW / 2, y: 0.32, z: 0.11 }, 0.05);
  if (k.detail) {
    for (const x of [-0.75, 0.15, 0.82]) k.box(f, 0.86, 0.4, 0.13, { x, y: 0.46, z: -d / 2 + 0.26, rx: -0.14 }, 0.06);
    k.box('fabricMustard', 0.42, 0.42, 0.12, { x: -1.02, y: 0.46, z: zMain - 0.1, ry: 0.5, rx: -0.2 }, 0.05);
  }
}

/** Leather sofa with rolled (cylindrical) arms. */
function leatherSofa(k: Kit): void {
  const w = 2.0;
  const d = 0.9;
  legs(k, 'woodDark', w, d, 0.12, { inset: 0.08, r: 0.025, taper: 0.7 });
  k.box('leather', w - 0.3, 0.2, d, { y: 0.12 }, 0.03);
  k.box('leather', w - 0.3, 0.46, 0.2, { y: 0.32, z: -d / 2 + 0.1 }, 0.06);
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.15);
    k.box('leather', 0.24, 0.44, d, { x, y: 0.12 }, 0.04);
    k.cyl('leather', 0.15, 0.15, d, { x, y: 0.62, z: -d / 2, rx: Math.PI / 2 });
  }
  for (const x of [-0.42, 0.42]) k.box('leather', 0.82, 0.14, d - 0.22, { x, y: 0.32, z: 0.11 }, 0.05);
}

function armchairLounge(k: Kit): void {
  const w = 0.72;
  const d = 0.8;
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.025);
    k.box('woodOak', 0.04, 0.04, d, { x, y: 0.56 }, 0.01);
    k.box('woodOak', 0.04, 0.56, 0.045, { x, z: d / 2 - 0.06 });
    k.box('woodOak', 0.04, 0.56, 0.045, { x, z: -d / 2 + 0.12, rx: -0.12 });
    k.box('woodOak', 0.04, 0.04, d - 0.1, { x, y: 0.2 });
  }
  k.box('fabricLight', w - 0.1, 0.12, 0.56, { y: 0.28, z: 0.1, rx: -0.06 }, 0.04);
  k.box('fabricLight', w - 0.1, 0.5, 0.12, { y: 0.34, z: -d / 2 + 0.16, rx: -0.3 }, 0.04);
}

function armchairWing(k: Kit): void {
  const w = 0.8;
  const d = 0.85;
  legs(k, 'woodDark', w, d, 0.14, { inset: 0.07, r: 0.022, taper: 0.6 });
  k.box('fabricGreen', w, 0.2, d, { y: 0.14 }, 0.03);
  k.box('fabricGreen', w, 0.71, 0.18, { y: 0.34, z: -d / 2 + 0.09 }, 0.05);
  for (const sx of [-1, 1]) {
    k.box('fabricGreen', 0.12, 0.3, d - 0.18, { x: sx * (w / 2 - 0.06), y: 0.34, z: 0.09 }, 0.04);
    k.box('fabricGreen', 0.1, 0.4, 0.3, { x: sx * (w / 2 - 0.05), y: 0.64, z: -d / 2 + 0.3 }, 0.04);
  }
  k.box('fabricGreen', w - 0.26, 0.14, d - 0.22, { y: 0.34, z: 0.11 }, 0.05);
}

function diningChair(k: Kit): void {
  const w = 0.44;
  const d = 0.5;
  legs(k, 'woodOak', w, d, 0.44, { inset: 0.025, r: 0.018, square: true });
  k.box('woodOak', w, 0.035, d, { y: 0.44 }, 0.008);
  for (const sx of [-1, 1]) k.box('woodOak', 0.036, 0.42, 0.036, { x: sx * (w / 2 - 0.025), y: 0.44, z: -d / 2 + 0.025, rx: -0.08 });
  k.box('woodOak', w - 0.02, 0.12, 0.022, { y: 0.72, z: -d / 2 + 0.005, rx: -0.08 }, 0.006);
  k.box('woodOak', w - 0.06, 0.03, 0.02, { y: 0.56, z: -d / 2 + 0.015, rx: -0.08 });
  if (k.detail) k.box('fabricLight', w - 0.04, 0.03, d - 0.06, { y: 0.475, z: 0.01 }, 0.012);
}

function officeChair(k: Kit): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.rod('metalBlack', { x: 0, y: 0.08, z: 0 }, { x: Math.sin(a) * 0.3, y: 0.06, z: Math.cos(a) * 0.3 }, 0.016);
    if (k.detail) k.blob('plasticBlack', 0.028, 0.028, 0.028, { x: Math.sin(a) * 0.3, y: 0.03, z: Math.cos(a) * 0.3 });
    else k.box('plasticBlack', 0.05, 0.06, 0.05, { x: Math.sin(a) * 0.3, z: Math.cos(a) * 0.3 });
  }
  k.cyl('metalChrome', 0.025, 0.03, 0.36, { y: 0.07 });
  k.box('plasticBlack', 0.5, 0.06, 0.48, { y: 0.42 }, 0.02);
  k.box('fabricGrey', 0.5, 0.07, 0.48, { y: 0.48, z: 0.02 }, 0.03);
  k.box('plasticBlack', 0.06, 0.14, 0.06, { y: 0.45, z: -0.27 });
  k.box('fabricGrey', 0.46, 0.54, 0.07, { y: 0.56, z: -0.27, rx: -0.12 }, 0.035);
  for (const sx of [-1, 1]) {
    k.box('plasticBlack', 0.03, 0.2, 0.03, { x: sx * 0.27, y: 0.48 });
    k.box('plasticBlack', 0.06, 0.03, 0.24, { x: sx * 0.27, y: 0.68, z: 0.02 }, 0.01);
  }
}

function barStool(k: Kit): void {
  const r = 0.19;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.rod('metalBlack', { x: Math.sin(a) * 0.13, y: 0.72, z: Math.cos(a) * 0.13 }, { x: Math.sin(a) * 0.18, y: 0.0, z: Math.cos(a) * 0.18 }, 0.012);
  }
  k.ring('metalBlack', 0.16, 0.009, { y: 0.26, rx: Math.PI / 2 });
  k.cyl('woodOak', r, r * 0.95, 0.04, { y: 0.72 });
}

/** Sofas, armchairs and chairs. */
export const SEATING: readonly FurnitureDef[] = [
  item('sofa-2', 'sofa', 'sofa', [1.6, 0.9, 0.84], (k) => upholstered(k, { w: 1.6, d: 0.9, h: 0.84, seats: 2, fabric: 'fabricGrey', legFinish: 'woodOak' })),
  item('sofa-3', 'sofa', 'sofa', [2.2, 0.92, 0.84], (k) => upholstered(k, { w: 2.2, d: 0.92, h: 0.84, seats: 3, fabric: 'fabricNavy', legFinish: 'metalBlack' })),
  item('sofa-corner', 'sofa', 'sofa', [2.6, 1.6, 0.84], cornerSofa),
  item('sofa-leather', 'sofa', 'sofa', [2.0, 0.9, 0.78], leatherSofa),
  item('armchair-modern', 'armchair', 'sofa', [0.86, 0.86, 0.8], (k) => upholstered(k, { w: 0.86, d: 0.86, h: 0.8, seats: 1, fabric: 'fabricTerracotta', legFinish: 'woodOak', arm: 0.15 })),
  item('armchair-lounge', 'armchair', 'chair', [0.72, 0.8, 0.8], armchairLounge),
  item('armchair-wing', 'armchair', 'sofa', [0.8, 0.85, 1.05], armchairWing),
  item('chair-dining', 'chair', 'chair', [0.44, 0.5, 0.86], diningChair),
  item('chair-office', 'chair', 'chair', [0.64, 0.64, 1.1], officeChair),
  item('chair-bar', 'chair', 'chair', [0.4, 0.4, 0.76], barStool),
];
