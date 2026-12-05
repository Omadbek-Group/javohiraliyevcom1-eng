import { item, legs, type FurnitureDef } from './def';
import type { Kit } from './kit';

function diningTable(k: Kit): void {
  const w = 1.8;
  const d = 0.9;
  k.box('woodOak', w, 0.04, d, { y: 0.71 }, 0.01);
  legs(k, 'woodOak', w, d, 0.71, { inset: 0.1, r: 0.03, square: true });
  k.box('woodOak', w - 0.26, 0.09, 0.025, { y: 0.62, z: d / 2 - 0.1 });
  k.box('woodOak', w - 0.26, 0.09, 0.025, { y: 0.62, z: -d / 2 + 0.1 });
}

function roundDining(k: Kit): void {
  k.cyl('woodWalnut', 0.55, 0.55, 0.035, { y: 0.715 });
  k.cyl('woodWalnut', 0.05, 0.07, 0.68, { y: 0.035 });
  k.cyl('metalBlack', 0.28, 0.3, 0.035, {});
}

function coffeeTable(k: Kit): void {
  const w = 1.2;
  const d = 0.6;
  k.box('woodWalnut', w, 0.04, d, { y: 0.38 }, 0.01);
  k.box('woodWalnut', w - 0.1, 0.02, d - 0.1, { y: 0.12 });
  legs(k, 'metalBlack', w, d, 0.38, { inset: 0.04, r: 0.012, square: true });
}

function roundCoffee(k: Kit): void {
  k.cyl('counterLight', 0.4, 0.4, 0.03, { y: 0.37 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.rod('metalBrass', { x: Math.sin(a) * 0.22, y: 0.37, z: Math.cos(a) * 0.22 }, { x: Math.sin(a) * 0.32, y: 0, z: Math.cos(a) * 0.32 }, 0.012);
  }
  k.ring('metalBrass', 0.25, 0.006, { y: 0.15, rx: Math.PI / 2 });
}

function desk(k: Kit): void {
  const w = 1.4;
  const d = 0.7;
  k.box('lacquerWhite', w, 0.03, d, { y: 0.72 }, 0.008);
  const unitW = 0.42;
  const ux = -w / 2 + unitW / 2 + 0.02;
  k.box('lacquerWhite', unitW, 0.7, d - 0.06, { x: ux, y: 0.02 }, 0.006);
  k.box('woodOak', unitW - 0.04, 0.2, 0.02, { x: ux, y: 0.46, z: d / 2 - 0.03 }, 0.004);
  k.box('woodOak', unitW - 0.04, 0.38, 0.02, { x: ux, y: 0.05, z: d / 2 - 0.03 }, 0.004);
  if (k.detail) {
    k.box('metalBlack', 0.12, 0.012, 0.012, { x: ux, y: 0.6, z: d / 2 - 0.012 });
    k.box('metalBlack', 0.12, 0.012, 0.012, { x: ux, y: 0.38, z: d / 2 - 0.012 });
  }
  for (const sz of [-1, 1]) k.box('metalBlack', 0.04, 0.72, 0.04, { x: w / 2 - 0.05, z: sz * (d / 2 - 0.05) });
  k.box('metalBlack', 0.03, 0.03, d - 0.1, { x: w / 2 - 0.05, y: 0.08 });
}

/** Dining, coffee and work tables. */
export const TABLES: readonly FurnitureDef[] = [
  item('table-dining', 'table', 'table', [1.8, 0.9, 0.75], diningTable),
  item('table-dining-round', 'table', 'table', [1.1, 1.1, 0.75], roundDining),
  item('table-coffee', 'table', 'table', [1.2, 0.6, 0.42], coffeeTable),
  item('table-coffee-round', 'table', 'table', [0.8, 0.8, 0.4], roundCoffee),
  item('table-desk', 'table', 'table', [1.4, 0.7, 0.75], desk),
];
