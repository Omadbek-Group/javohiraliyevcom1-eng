import { item, legs, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { Kit } from './kit';

interface BedSpec {
  w: number;
  d: number;
  head: number;
  frame: Finish;
  headFinish: Finish;
  blanket: Finish;
  pillows: number;
}

/** Bed facing +Z: headboard at -Z, mattress, pillows and a folded blanket toward the foot. */
function bed(k: Kit, s: BedSpec): void {
  const legH = 0.1;
  const headT = 0.08;
  legs(k, s.frame, s.w, s.d, legH, { inset: 0.08, r: 0.025, square: true });
  k.box(s.frame, s.w, 0.22, s.d - headT, { y: legH, z: headT / 2 }, 0.02);
  k.box(s.headFinish, s.w, s.head, headT, { z: -s.d / 2 + headT / 2 }, 0.03);
  const mw = s.w - 0.08;
  const md = s.d - headT - 0.06;
  const mz = headT / 2;
  k.box('linen', mw, 0.2, md, { y: legH + 0.2, z: mz }, 0.05);
  k.box(s.blanket, mw + 0.02, 0.05, md * 0.55, { y: legH + 0.37, z: mz + md * 0.225 }, 0.025);
  const pw = (mw - 0.1) / s.pillows;
  for (let i = 0; i < s.pillows; i++) {
    const x = -mw / 2 + 0.05 + pw * (i + 0.5);
    if (k.detail) k.blob('cushionWhite', pw * 0.45, 0.07, 0.17, { x, y: legH + 0.47, z: -s.d / 2 + headT + 0.22 });
    else k.box('cushionWhite', pw * 0.9, 0.12, 0.34, { x, y: legH + 0.4, z: -s.d / 2 + headT + 0.22 });
  }
}

interface CabinetSpec {
  w: number;
  d: number;
  h: number;
  doors: number;
  body: Finish;
  door: Finish;
  handle: Finish;
  plinth?: number;
}

/** Hinged-door wardrobe: carcass, door panels with gaps, vertical bar handles, plinth. */
function wardrobe(k: Kit, s: CabinetSpec): void {
  const plinth = s.plinth ?? 0.08;
  k.box(s.body, s.w, s.h - plinth, s.d - 0.02, { y: plinth, z: -0.01 });
  k.box('woodDark', s.w - 0.04, plinth, s.d - 0.06, { z: -0.02 });
  const dw = s.w / s.doors;
  for (let i = 0; i < s.doors; i++) {
    const x = -s.w / 2 + dw * (i + 0.5);
    k.box(s.door, dw - 0.006, s.h - plinth - 0.006, 0.02, { x, y: plinth + 0.003, z: s.d / 2 - 0.01 }, 0.003);
    const hx = x + (i % 2 === 0 ? dw / 2 - 0.05 : -dw / 2 + 0.05);
    if (k.detail) k.box(s.handle, 0.014, 0.3, 0.02, { x: hx, y: plinth + (s.h - plinth) * 0.45, z: s.d / 2 });
  }
}

function slidingWardrobe(k: Kit): void {
  const w = 1.8;
  const d = 0.65;
  const h = 2.3;
  k.box('lacquerGrey', w, h - 0.06, d - 0.04, { y: 0.06, z: -0.02 });
  k.box('woodDark', w - 0.04, 0.06, d - 0.08, { z: -0.04 });
  const pw = w / 3 + 0.02;
  [-1, 0, 1].forEach((i) => {
    const z = d / 2 - (i === 0 ? 0.035 : 0.012);
    k.box(i === 0 ? 'mirror' : 'woodOak', pw - 0.01, h - 0.1, 0.02, { x: i * (w / 3), y: 0.07, z: z - 0.01 }, 0.004);
    k.box('metalBlack', pw, 0.02, 0.025, { x: i * (w / 3), y: h - 0.04, z: z - 0.012 });
  });
}

function dresser(k: Kit): void {
  const w = 1.0;
  const d = 0.48;
  legs(k, 'woodOak', w, d, 0.12, { inset: 0.04, r: 0.018, taper: 0.6 });
  k.box('lacquerWhite', w, 0.73, d - 0.02, { y: 0.12, z: -0.01 }, 0.008);
  for (let r = 0; r < 3; r++) {
    k.box('lacquerWhite', w - 0.03, 0.225, 0.02, { y: 0.135 + r * 0.237, z: d / 2 - 0.02 }, 0.004);
    if (k.detail) k.box('metalBrass', 0.16, 0.014, 0.022, { y: 0.135 + r * 0.237 + 0.18, z: d / 2 - 0.01 }, 0.005);
  }
}

function bookshelf(k: Kit): void {
  const w = 0.9;
  const d = 0.32;
  const h = 1.9;
  const t = 0.022;
  for (const sx of [-1, 1]) k.box('woodOak', t, h, d, { x: sx * (w / 2 - t / 2) });
  k.box('woodOak', w - 2 * t, 0.01, d, { y: 0.0, z: 0 });
  k.box('woodOak', w, 0.005, 0.005, { y: h - 0.005, z: -d / 2 + 0.003 });
  k.box('lacquerWhite', w - 2 * t, h - 0.04, 0.008, { y: 0.02, z: -d / 2 + 0.004 });
  const shelves = 5;
  for (let i = 0; i <= shelves; i++) k.box('woodOak', w - 2 * t, t, d - 0.01, { y: 0.06 + (i * (h - 0.06 - t)) / shelves, z: 0.005 });
  if (!k.detail) return;
  const books: Finish[] = ['fabricNavy', 'fabricTerracotta', 'fabricLight', 'fabricGreen', 'fabricMustard'];
  for (let s = 0; s < shelves; s += 2) {
    const y = 0.06 + (s * (h - 0.06 - t)) / shelves + t;
    let x = -w / 2 + t + 0.02;
    books.forEach((b, i) => {
      const bw = 0.035 + (i % 3) * 0.012;
      const bh = 0.2 + ((i * 7 + s) % 5) * 0.02;
      k.box(b, bw, bh, d - 0.08, { x: x + bw / 2, y });
      x += bw + 0.004;
    });
  }
}

function nightstand(k: Kit): void {
  const w = 0.5;
  const d = 0.4;
  legs(k, 'woodOak', w, d, 0.14, { inset: 0.04, r: 0.015, taper: 0.6 });
  k.box('woodOak', w, 0.41, d, { y: 0.14 }, 0.01);
  k.box('lacquerWhite', w - 0.04, 0.17, 0.015, { y: 0.34, z: d / 2 }, 0.004);
  k.box('lacquerWhite', w - 0.04, 0.17, 0.015, { y: 0.16, z: d / 2 }, 0.004);
}

/** Beds and storage furniture. */
export const BEDROOM: readonly FurnitureDef[] = [
  item('bed-single', 'bed', 'bed', [0.98, 2.08, 0.9], (k) => bed(k, { w: 0.98, d: 2.08, head: 0.9, frame: 'woodOak', headFinish: 'woodOak', blanket: 'blanketBlue', pillows: 1 })),
  item('bed-double', 'bed', 'bed', [1.7, 2.12, 1.1], (k) => bed(k, { w: 1.7, d: 2.12, head: 1.1, frame: 'fabricGrey', headFinish: 'fabricGrey', blanket: 'blanketSand', pillows: 2 })),
  item('bed-king', 'bed', 'bed', [1.9, 2.12, 0.98], (k) => bed(k, { w: 1.9, d: 2.12, head: 0.98, frame: 'woodWalnut', headFinish: 'woodWalnut', blanket: 'fabricNavy', pillows: 2 })),
  item('wardrobe-2door', 'wardrobe', 'wardrobe', [1.0, 0.6, 2.1], (k) => wardrobe(k, { w: 1.0, d: 0.6, h: 2.1, doors: 2, body: 'lacquerWhite', door: 'lacquerWhite', handle: 'metalChrome' })),
  item('wardrobe-3door', 'wardrobe', 'wardrobe', [1.5, 0.6, 2.2], (k) => wardrobe(k, { w: 1.5, d: 0.6, h: 2.2, doors: 3, body: 'woodOak', door: 'woodOak', handle: 'metalBlack' })),
  item('wardrobe-sliding', 'wardrobe', 'wardrobe', [1.8, 0.65, 2.3], slidingWardrobe),
  item('wardrobe-dresser', 'wardrobe', 'wardrobe', [1.0, 0.48, 0.85], dresser),
  item('wardrobe-bookshelf', 'wardrobe', 'wardrobe', [0.9, 0.32, 1.9], bookshelf),
  item('wardrobe-nightstand', 'wardrobe', 'wardrobe', [0.5, 0.4, 0.55], nightstand),
];
