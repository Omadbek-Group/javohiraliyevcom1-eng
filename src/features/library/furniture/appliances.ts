import { item, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { Kit } from './kit';

/** Flat-panel TV (screen faces +Z); `y` = bottom of the panel. Returns nothing — parts go into the kit. */
function panel(k: Kit, sw: number, sh: number, y: number, z = 0): void {
  k.box('plasticBlack', sw + 0.02, sh + 0.02, 0.03, { y, z }, 0.004);
  k.box('screen', sw, sh, 0.004, { y: y + 0.01, z: z + 0.015 });
  k.box('plasticBlack', sw * 0.6, sh * 0.6, 0.05, { y: y + sh * 0.2, z: z - 0.04 }, 0.01);
}

function mediaConsole(k: Kit, w: number, finish: Finish, front: Finish): void {
  const d = 0.4;
  for (const sx of [-1, 1]) k.box('metalBlack', 0.03, 0.1, 0.03, { x: sx * (w / 2 - 0.06), z: 0 });
  k.box(finish, w, 0.36, d, { y: 0.1 }, 0.008);
  for (let i = 0; i < 3; i++) k.box(front, w / 3 - 0.008, 0.34, 0.012, { x: -w / 3 + (i * w) / 3, y: 0.11, z: d / 2 }, 0.003);
}

function tvOnConsole(k: Kit, cw: number, finish: Finish, front: Finish, sw: number, sh: number, feet: boolean): void {
  mediaConsole(k, cw, finish, front);
  const top = 0.46;
  if (feet) {
    for (const sx of [-1, 1]) k.rod('metalBlack', { x: sx * sw * 0.38, y: top + 0.08, z: 0 }, { x: sx * sw * 0.42, y: top, z: 0.09 }, 0.008);
    panel(k, sw, sh, top + 0.07);
  } else {
    k.box('metalBlack', 0.3, 0.012, 0.22, { y: top });
    k.box('metalBlack', 0.06, 0.1, 0.04, { y: top, z: -0.03 });
    panel(k, sw, sh, top + 0.08);
  }
}

function tvFloorStand(k: Kit): void {
  const sw = 1.43;
  const sh = 0.81;
  k.box('metalBlack', 0.7, 0.02, 0.45, {}, 0.01);
  k.box('metalBlack', 0.08, 1.2, 0.04, { y: 0.02, z: -0.08 });
  panel(k, sw, sh, 0.62, -0.02);
}

interface FridgeSpec {
  w: number;
  d: number;
  h: number;
  body: Finish;
  split: 'bottom' | 'side';
  freezerH?: number;
}

function fridge(k: Kit, s: FridgeSpec): void {
  k.box('plasticGrey', s.w - 0.04, 0.05, s.d - 0.08, { z: -0.02 });
  k.box(s.body, s.w, s.h - 0.05, s.d - 0.05, { y: 0.05, z: -0.025 }, 0.02);
  const z = s.d / 2 - 0.025;
  if (s.split === 'bottom') {
    const fh = s.freezerH ?? 0.6;
    if (fh > 0) k.box(s.body, s.w - 0.006, fh - 0.008, 0.05, { y: 0.054, z }, 0.015);
    k.box(s.body, s.w - 0.006, s.h - fh - 0.058, 0.05, { y: fh + 0.054, z }, 0.015);
    k.box('metalChrome', 0.018, 0.3, 0.03, { x: s.w / 2 - 0.06, y: Math.min(fh + 0.15, s.h - 0.4), z: z + 0.05 }, 0.006);
    if (fh > 0.2) k.box('metalChrome', 0.018, 0.2, 0.03, { x: s.w / 2 - 0.06, y: fh - 0.3, z: z + 0.05 }, 0.006);
  } else {
    for (const sx of [-1, 1]) {
      k.box(s.body, s.w / 2 - 0.006, s.h - 0.06, 0.05, { x: (sx * s.w) / 4, y: 0.054, z }, 0.015);
      k.box('metalChrome', 0.02, 0.7, 0.03, { x: sx * 0.04, y: 0.6, z: z + 0.05 }, 0.006);
    }
    if (k.detail) k.box('screen', 0.2, 0.32, 0.006, { x: -0.22, y: 1.05, z: z + 0.05 }, 0.004);
  }
}

function splitAc(k: Kit, w: number, d: number, h: number): void {
  k.box('plasticWhite', w, h, d, {}, Math.min(0.05, d / 3));
  k.box('plasticGrey', w - 0.1, 0.035, 0.012, { y: 0.03, z: d / 2 - 0.02, rx: 0.5 }, 0.004);
  if (k.detail) {
    k.box('plasticGrey', w - 0.06, 0.006, d - 0.06, { y: h - 0.001 });
    k.box('lightWarm', 0.04, 0.008, 0.004, { x: w / 2 - 0.12, y: h * 0.35, z: d / 2 });
  }
}

function floorAc(k: Kit): void {
  k.box('plasticWhite', 0.4, 1.75, 0.33, {}, 0.05);
  k.box('plasticGrey', 0.3, 0.6, 0.02, { y: 1.0, z: 0.16 }, 0.01);
  k.box('plasticGrey', 0.3, 0.35, 0.02, { y: 0.15, z: 0.16 }, 0.01);
  if (k.detail) k.box('screen', 0.14, 0.05, 0.01, { y: 0.8, z: 0.165 }, 0.005);
}

function outdoorAc(k: Kit): void {
  k.box('plasticWhite', 0.8, 0.55, 0.28, {}, 0.01);
  k.cyl('plasticBlack', 0.2, 0.2, 0.01, { x: -0.1, y: 0.275, z: 0.14, rx: Math.PI / 2 });
  k.ring('metalSteel', 0.2, 0.01, { x: -0.1, y: 0.275, z: 0.155 });
  if (k.detail) for (let i = 1; i < 4; i++) k.ring('metalSteel', 0.05 * i, 0.004, { x: -0.1, y: 0.275, z: 0.155 });
  k.box('plasticGrey', 0.18, 0.2, 0.01, { x: 0.27, y: 0.05, z: 0.14 });
}

/** TVs, fridges and air conditioners. */
export const APPLIANCES: readonly FurnitureDef[] = [
  item('tv-43', 'tv', 'tv', [1.2, 0.4, 1.12], (k) => tvOnConsole(k, 1.2, 'woodOak', 'woodOak', 0.95, 0.54, true)),
  item('tv-55', 'tv', 'tv', [1.6, 0.4, 1.27], (k) => tvOnConsole(k, 1.6, 'lacquerWhite', 'laminateOak', 1.21, 0.69, false)),
  item('tv-65', 'tv', 'tv', [1.45, 0.45, 1.45], tvFloorStand),
  item('fridge-single', 'fridge', 'fridge', [0.6, 0.68, 1.85], (k) => fridge(k, { w: 0.6, d: 0.66, h: 1.85, body: 'plasticWhite', split: 'bottom' })),
  item('fridge-double', 'fridge', 'fridge', [0.91, 0.74, 1.78], (k) => fridge(k, { w: 0.91, d: 0.72, h: 1.78, body: 'metalSteel', split: 'side' })),
  item('fridge-compact', 'fridge', 'fridge', [0.5, 0.57, 0.85], (k) => fridge(k, { w: 0.5, d: 0.55, h: 0.85, body: 'plasticWhite', split: 'bottom', freezerH: 0 })),
  item('ac-split', 'ac', 'ac', [0.8, 0.2, 0.28], (k) => splitAc(k, 0.8, 0.2, 0.28), { wallMounted: true, mountHeight: 2.0 }),
  item('ac-split-large', 'ac', 'ac', [1.0, 0.24, 0.32], (k) => splitAc(k, 1.0, 0.24, 0.32), { wallMounted: true, mountHeight: 1.95 }),
  item('ac-floor', 'ac', 'ac', [0.4, 0.34, 1.75], floorAc),
  item('ac-outdoor', 'ac', 'ac', [0.8, 0.3, 0.55], outdoorAc, { outdoor: true, wallMounted: true }),
];
