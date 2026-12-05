import { item, type FurnitureDef } from './def';
import type { Kit } from './kit';

const H = 0.9;
const PLINTH = 0.1;
const TOP = 0.04;

/** Base cabinet carcass + doors + countertop (front +Z, back to the wall). */
function baseUnit(k: Kit, w: number, d: number, doors: number, top = true): void {
  k.box('woodDark', w - 0.02, PLINTH, d - 0.08, { z: -0.04 });
  k.box('lacquerWhite', w, H - PLINTH - TOP, d - 0.04, { y: PLINTH, z: -0.02 });
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + dw * (i + 0.5);
    k.box('laminateOak', dw - 0.004, H - PLINTH - TOP - 0.006, 0.018, { x, y: PLINTH + 0.003, z: d / 2 - 0.029 }, 0.003);
    if (k.detail) k.box('metalBlack', 0.012, 0.14, 0.02, { x: x + (i % 2 === 0 ? dw / 2 - 0.04 : -dw / 2 + 0.04), y: H - TOP - 0.2, z: d / 2 - 0.012 });
  }
  if (top) k.box('counterStone', w, TOP, d, { y: H - TOP }, 0.004);
}

function wallUnit(k: Kit): void {
  const w = 0.8;
  const d = 0.35;
  const h = 0.72;
  k.box('lacquerWhite', w, h, d - 0.02, { z: -0.01 });
  for (const sx of [-1, 1]) {
    k.box('laminateOak', w / 2 - 0.004, h - 0.006, 0.018, { x: (sx * w) / 4, y: 0.003, z: d / 2 - 0.009 }, 0.003);
    if (k.detail) k.box('metalBlack', 0.14, 0.012, 0.02, { x: sx * 0.08, y: 0.04, z: d / 2 });
  }
}

function sinkUnit(k: Kit): void {
  const w = 1.2;
  const d = 0.6;
  baseUnit(k, w, d, 2, false);
  const sw = 0.5;
  const sd = 0.4;
  const y = H - TOP;
  k.box('counterStone', (w - sw) / 2, TOP, d, { x: -(w + sw) / 4, y });
  k.box('counterStone', (w - sw) / 2, TOP, d, { x: (w + sw) / 4, y });
  k.box('counterStone', sw, TOP, (d - sd) * 0.65, { y, z: -d / 2 + ((d - sd) * 0.65) / 2 });
  k.box('counterStone', sw, TOP, (d - sd) * 0.35, { y, z: d / 2 - ((d - sd) * 0.35) / 2 });
  const bz = -d / 2 + (d - sd) * 0.65 + sd / 2;
  k.box('metalSteel', sw, 0.006, sd, { y: H - 0.2, z: bz });
  for (const sx of [-1, 1]) k.box('metalSteel', 0.006, 0.18, sd, { x: (sx * sw) / 2, y: H - 0.2, z: bz });
  for (const sz of [-1, 1]) k.box('metalSteel', sw, 0.18, 0.006, { y: H - 0.2, z: bz + (sz * sd) / 2 });
  const fz = -d / 2 + 0.06;
  k.cyl('metalChrome', 0.022, 0.026, 0.26, { y: H, z: fz });
  k.rod('metalChrome', { x: 0, y: H + 0.25, z: fz }, { x: 0, y: H + 0.27, z: fz + 0.2 }, 0.012);
  if (k.detail) k.box('metalChrome', 0.02, 0.02, 0.09, { x: 0.04, y: H + 0.2, z: fz });
}

function stove(k: Kit): void {
  const w = 0.6;
  const d = 0.6;
  k.box('metalSteel', w, H - 0.02, d, { y: 0.02 }, 0.006);
  k.box('plasticBlack', w - 0.02, 0.02, d - 0.04, {});
  k.box('screen', w - 0.08, 0.36, 0.01, { y: 0.24, z: d / 2 }, 0.004);
  k.box('metalChrome', w - 0.14, 0.018, 0.03, { y: 0.66, z: d / 2 + 0.01 }, 0.008);
  k.box('screen', w - 0.01, 0.008, d - 0.01, { y: H });
  for (const [x, z, r] of [[-0.14, 0.12, 0.07], [0.14, 0.12, 0.055], [-0.14, -0.14, 0.055], [0.14, -0.14, 0.07]] as const) {
    k.cyl('metalBlack', r, r, 0.012, { x, y: H + 0.008, z });
    if (k.detail) k.cyl('metalChrome', r * 0.45, r * 0.45, 0.016, { x, y: H + 0.008, z });
  }
  if (k.detail) for (let i = 0; i < 4; i++) k.cyl('plasticBlack', 0.018, 0.018, 0.025, { x: -0.21 + i * 0.14, y: 0.74, z: d / 2, rx: Math.PI / 2 });
}

function island(k: Kit): void {
  const w = 1.8;
  const d = 0.9;
  k.box('woodDark', w - 0.1, PLINTH, d - 0.3, { z: 0.1 });
  k.box('lacquerGrey', w - 0.04, H - PLINTH - TOP, d - 0.24, { y: PLINTH, z: 0.1 });
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + 0.02 + ((w - 0.04) / 3) * (i + 0.5);
    k.box('lacquerNavy', (w - 0.04) / 3 - 0.004, H - PLINTH - TOP - 0.006, 0.018, { x, y: PLINTH + 0.003, z: d / 2 - 0.011 }, 0.003);
  }
  k.box('counterLight', w, TOP, d, { y: H - TOP }, 0.006);
}

/** Kitchen units: base/wall cabinets, sink unit, cooker, island. */
export const KITCHEN: readonly FurnitureDef[] = [
  item('kitchen-base', 'kitchen', 'kitchen', [0.6, 0.6, 0.9], (k) => baseUnit(k, 0.6, 0.6, 1)),
  item('kitchen-base-double', 'kitchen', 'kitchen', [0.8, 0.6, 0.9], (k) => baseUnit(k, 0.8, 0.6, 2)),
  item('kitchen-wall', 'kitchen', 'kitchen', [0.8, 0.35, 0.72], wallUnit, { wallMounted: true, mountHeight: 1.45 }),
  item('kitchen-sink', 'kitchen', 'kitchen', [1.2, 0.6, 1.17], sinkUnit),
  item('kitchen-stove', 'kitchen', 'flame', [0.6, 0.6, 0.92], stove),
  item('kitchen-island', 'kitchen', 'kitchen', [1.8, 0.9, 0.9], island),
];
