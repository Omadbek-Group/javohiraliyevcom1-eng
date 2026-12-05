import * as THREE from 'three';
import { item, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { Kit } from './kit';

/* ------------------------------------------------------------------ lamps */

function pendant(k: Kit): void {
  const h = 0.7;
  k.cyl('metalBlack', 0.06, 0.06, 0.025, { y: h - 0.025 });
  k.cyl('plasticBlack', 0.004, 0.004, 0.45, { y: 0.24 });
  k.lathe('metalBlack', [[0.02, 0.25], [0.05, 0.24], [0.12, 0.17], [0.18, 0.06], [0.2, 0]], {});
  k.blob('lightWarm', 0.05, 0.05, 0.05, { y: 0.07 });
}

function chandelier(k: Kit): void {
  const h = 0.6;
  k.cyl('metalBrass', 0.07, 0.07, 0.03, { y: h - 0.03 });
  k.cyl('metalBrass', 0.012, 0.012, 0.32, { y: 0.25 });
  k.blob('metalBrass', 0.05, 0.05, 0.05, { y: 0.24 });
  const arms = k.detail ? 8 : 4;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2;
    const x = Math.sin(a) * 0.3;
    const z = Math.cos(a) * 0.3;
    k.rod('metalBrass', { x: 0, y: 0.24, z: 0 }, { x, y: 0.08, z }, 0.008);
    k.cyl('metalBrass', 0.025, 0.02, 0.04, { x, y: 0.04, z });
    k.lathe('shadeLinen', [[0.035, 0.16], [0.045, 0.12], [0.05, 0.08]], { x, y: -0.08, z });
  }
}

function flushLight(k: Kit): void {
  k.cyl('plasticWhite', 0.22, 0.22, 0.03, { y: 0.07 });
  k.lathe('lightWarm', [[0, 0], [0.18, 0.005], [0.21, 0.04], [0.22, 0.07]], {});
}

function floorLamp(k: Kit): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.rod('woodOak', { x: 0, y: 1.2, z: 0 }, { x: Math.sin(a) * 0.24, y: 0, z: Math.cos(a) * 0.24 }, 0.014);
  }
  k.cyl('metalBlack', 0.012, 0.012, 0.15, { y: 1.18 });
  k.lathe('shadeLinen', [[0.2, 1.24], [0.2, 1.6]], {});
  k.blob('lightWarm', 0.04, 0.04, 0.04, { y: 1.32 });
}

const BX = -0.44;

function arcLamp(k: Kit): void {
  k.box('stone', 0.32, 0.07, 0.32, { x: BX }, 0.02);
  const R = 0.85;
  k.ring('metalChrome', R, 0.012, { x: BX + R, y: 1.0, rz: Math.PI / 2 }, Math.PI * 0.5);
  k.rod('metalChrome', { x: BX, y: 0.07, z: 0 }, { x: BX, y: 1.0, z: 0 }, 0.012);
  k.lathe('metalChrome', [[0.02, 0.2], [0.08, 0.18], [0.17, 0.06], [0.19, 0]], { x: BX + R, y: 1.68 });
  k.blob('lightWarm', 0.045, 0.045, 0.045, { x: BX + R, y: 1.73 });
}

function tableLamp(k: Kit): void {
  k.lathe('ceramic', [[0, 0], [0.07, 0], [0.1, 0.06], [0.11, 0.14], [0.07, 0.24], [0.02, 0.27], [0, 0.27]], {});
  k.cyl('metalBrass', 0.008, 0.008, 0.08, { y: 0.27 });
  k.lathe('shadeLinen', [[0.15, 0.3], [0.1, 0.5]], {});
}

/* ------------------------------------------------------------------ curtains */

/** Pleated fabric panel: vertical half-flattened open cylinders side by side. */
function drape(k: Kit, finish: Finish, x0: number, width: number, h: number, y: number, z: number): void {
  const folds = Math.max(3, Math.round(width / (k.detail ? 0.09 : 0.18)));
  const r = width / folds / 2;
  for (let i = 0; i < folds; i++) {
    const g = new THREE.CylinderGeometry(r, r * 1.15, h, Math.max(6, k.seg / 2), 1, true);
    g.scale(1, 1, 0.04 / (r * 1.15)); // constant fold depth at every LOD
    g.translate(0, h / 2, 0);
    k.add(finish, g, { x: x0 + r + i * r * 2, y, z });
  }
}

function classicCurtain(k: Kit): void {
  const w = 2.2;
  const h = 2.6;
  k.cyl('metalBlack', 0.012, 0.012, w, { x: -w / 2, y: h - 0.04, z: -0.02, rz: -Math.PI / 2 });
  for (const sx of [-1, 1]) k.blob('metalBlack', 0.025, 0.025, 0.025, { x: sx * w / 2, y: h - 0.04, z: -0.02 });
  drape(k, 'curtainSand', -w / 2 + 0.03, 0.6, h - 0.08, 0, 0.025);
  drape(k, 'curtainSand', w / 2 - 0.63, 0.6, h - 0.08, 0, 0.025);
  drape(k, 'sheer', -w / 2 + 0.6, w - 1.2, h - 0.08, 0, -0.025);
}

function navyCurtain(k: Kit): void {
  const w = 2.6;
  const h = 2.7;
  k.box('metalChrome', w, 0.03, 0.06, { y: h - 0.03, z: -0.03 });
  drape(k, 'curtainNavy', -w / 2, 0.9, h - 0.05, 0, 0.02);
  drape(k, 'curtainNavy', w / 2 - 0.9, 0.9, h - 0.05, 0, 0.02);
  drape(k, 'sheer', -w / 2 + 0.9, w - 1.8, h - 0.05, 0, -0.02);
}

function rollerBlind(k: Kit): void {
  const w = 1.4;
  const h = 1.6;
  k.cyl('plasticWhite', 0.025, 0.025, w, { x: -w / 2, y: h - 0.03, z: 0, rz: -Math.PI / 2 });
  k.box('blindGrey', w - 0.04, h - 0.05, 0.004, { y: 0.02, z: 0.02 });
  k.box('plasticGrey', w - 0.04, 0.02, 0.012, { z: 0.02 });
}

/* ------------------------------------------------------------------ rugs */

const rugBox = (k: Kit, finish: Finish, w: number, d: number): void => {
  k.box(finish, w, 0.012, d, {});
};

/** Lamps, curtains and rugs. */
export const DECOR: readonly FurnitureDef[] = [
  item('lamp-pendant', 'lamp', 'lamp', [0.4, 0.4, 0.7], pendant, { ceilingMounted: true }),
  item('lamp-chandelier', 'lamp', 'lamp', [0.7, 0.7, 0.6], chandelier, { ceilingMounted: true }),
  item('lamp-flush', 'lamp', 'lamp', [0.44, 0.44, 0.1], flushLight, { ceilingMounted: true }),
  item('lamp-floor', 'lamp', 'lamp', [0.46, 0.46, 1.6], floorLamp),
  item('lamp-arc', 'lamp', 'lamp', [1.2, 0.38, 1.9], arcLamp),
  item('lamp-table', 'lamp', 'lamp', [0.3, 0.3, 0.5], tableLamp, { mountHeight: 0.75 }),
  item('curtain-classic', 'curtain', 'curtain', [2.25, 0.13, 2.6], classicCurtain, { wallMounted: true }),
  item('curtain-navy', 'curtain', 'curtain', [2.6, 0.12, 2.7], navyCurtain, { wallMounted: true }),
  item('curtain-roller', 'curtain', 'curtain', [1.4, 0.05, 1.6], rollerBlind, { wallMounted: true, mountHeight: 0.9 }),
  item('rug-classic', 'rug', 'rug', [2.0, 3.0, 0.012], (k) => rugBox(k, 'rugMedallion', 2.0, 3.0)),
  item('rug-round', 'rug', 'rug', [2.0, 2.0, 0.012], (k) => k.cyl('rugRound', 1.0, 1.0, 0.012, {}, Math.max(24, k.seg * 2))),
  item('rug-runner', 'rug', 'rug', [0.8, 2.5, 0.012], (k) => rugBox(k, 'rugKilim', 0.8, 2.5)),
];
