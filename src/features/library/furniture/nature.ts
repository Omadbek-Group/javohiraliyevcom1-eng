import { item, type FurnitureDef } from './def';
import type { Finish } from './finishes';
import type { Kit } from './kit';

/** Tapered pot (outer wall going up) + soil disc. Returns the soil height. */
function pot(k: Kit, finish: Finish, r: number, h: number): number {
  k.lathe(finish, [[0, 0], [r * 0.72, 0], [r * 0.95, h * 0.9], [r, h]], {});
  k.cyl('soil', r * 0.92, r * 0.92, 0.01, { y: h - 0.03 });
  return h - 0.02;
}

/** Crown made of low-poly blobs: [x, y, z, radius, squash]. */
type Puff = readonly [number, number, number, number, number?];
function crown(k: Kit, finish: Finish, puffs: readonly Puff[]): void {
  for (const [x, y, z, r, sq] of puffs) k.blob(finish, r, r * (sq ?? 0.85), r, { x, y, z }, false);
}

function monstera(k: Kit): void {
  const top = pot(k, 'potTerracotta', 0.17, 0.3);
  const leaves = 8;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + (i % 2) * 0.3;
    const reach = 0.16 + (i % 3) * 0.06;
    const y = top + 0.35 + (i % 3) * 0.17;
    k.rod('leafDark', { x: 0, y: top, z: 0 }, { x: Math.sin(a) * reach, y, z: Math.cos(a) * reach }, 0.006);
    k.blob('leaf', 0.13, 0.015, 0.11, { x: Math.sin(a) * (reach + 0.07), y: y + 0.01, z: Math.cos(a) * (reach + 0.07), ry: a, rx: 0.35 });
  }
}

function ficus(k: Kit): void {
  const top = pot(k, 'potWhite', 0.2, 0.36);
  k.cyl('bark', 0.025, 0.035, 0.75, { y: top });
  crown(k, 'leafDark', [[0, 1.3, 0, 0.26], [0.14, 1.12, 0.08, 0.2], [-0.15, 1.15, -0.05, 0.2], [0.04, 1.42, -0.1, 0.17], [-0.06, 1.0, 0.13, 0.16]]);
}

function snakePlant(k: Kit): void {
  const top = pot(k, 'potConcrete', 0.14, 0.25);
  const blades = k.detail ? 9 : 5;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const r = 0.05 + (i % 2) * 0.03;
    const h = 0.38 + ((i * 5) % 4) * 0.06;
    k.box(i % 3 === 0 ? 'leafLight' : 'leafDark', 0.05, h, 0.012, { x: Math.sin(a) * r, y: top, z: Math.cos(a) * r, ry: a, rx: Math.cos(a) * 0.12, rz: -Math.sin(a) * 0.12 });
  }
}

function flowers(k: Kit): void {
  const top = pot(k, 'potTerracotta', 0.13, 0.18);
  crown(k, 'leafLight', [[0, top + 0.1, 0, 0.13, 0.7], [0.07, top + 0.08, 0.04, 0.08, 0.7]]);
  const colors: Finish[] = ['flowerRed', 'flowerPink', 'flowerYellow'];
  const count = k.detail ? 9 : 4;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const r = 0.04 + (i % 3) * 0.035;
    k.blob(colors[i % 3] ?? 'flowerRed', 0.03, 0.025, 0.03, { x: Math.sin(a) * r, y: top + 0.17 + (i % 2) * 0.03, z: Math.cos(a) * r }, false);
  }
}

function trunk(k: Kit, r: number, h: number, branches: readonly (readonly [number, number, number, number])[] = []): void {
  k.cyl('bark', r * 0.65, r, h, {});
  for (const [x, y, z, br] of branches) k.rod('bark', { x: 0, y: h * 0.6, z: 0 }, { x, y, z }, br);
}

function deciduous(k: Kit): void {
  trunk(k, 0.2, 2.8, [[1.0, 3.6, 0.3, 0.06], [-0.9, 3.4, -0.4, 0.06], [0.2, 3.8, -0.9, 0.05]]);
  crown(k, 'leaf', [[0, 4.2, 0, 1.6], [1.1, 3.8, 0.4, 1.1], [-1.1, 3.7, -0.3, 1.1], [0.3, 3.8, -1.1, 1.0], [-0.3, 3.9, 1.1, 1.0], [0.2, 5.0, 0.1, 1.0]]);
}

function conifer(k: Kit): void {
  trunk(k, 0.16, 1.2);
  const tiers = [[1.5, 0.8, 2.6], [1.2, 2.2, 2.4], [0.9, 3.6, 2.1], [0.55, 4.9, 2.1]] as const;
  for (const [r, y, h] of tiers) k.cyl('conifer', 0, r, h, { y }, k.detail ? 9 : 6);
}

function fruitTree(k: Kit): void {
  trunk(k, 0.12, 1.3, [[0.8, 2.0, 0.2, 0.045], [-0.7, 2.0, -0.3, 0.045]]);
  const puffs: Puff[] = [[0, 2.5, 0, 1.15], [0.8, 2.15, 0.3, 0.75], [-0.8, 2.15, -0.25, 0.75], [0.1, 2.2, 0.85, 0.7], [-0.1, 2.3, -0.8, 0.7]];
  crown(k, 'leafLight', puffs);
  if (!k.detail) return;
  const fruit: readonly (readonly [number, number, number])[] = [
    [0.9, 1.75, 0.55], [-1.05, 1.9, 0.2], [0.35, 1.65, 1.15], [-0.4, 1.7, -1.1], [1.25, 2.2, -0.2], [-0.2, 3.1, 0.95], [0.7, 2.9, -0.8], [-1.2, 2.5, -0.6],
  ];
  for (const [x, y, z] of fruit) k.blob('fruitRed', 0.06, 0.06, 0.06, { x, y, z });
}

function poplar(k: Kit): void {
  trunk(k, 0.18, 2.0);
  crown(k, 'leaf', [[0, 4.6, 0, 0.85, 3.6], [0.25, 3.0, 0.1, 0.6, 2.2], [-0.2, 6.2, -0.05, 0.55, 2.4]]);
}

function shrub(k: Kit): void {
  crown(k, 'leafDark', [[0, 0.45, 0, 0.55, 0.8], [0.3, 0.35, 0.15, 0.32], [-0.3, 0.35, -0.12, 0.32], [0.05, 0.38, 0.28, 0.3]]);
  k.cyl('bark', 0.05, 0.07, 0.2, {});
}

/** Potted plants and trees (low-poly, flat-shaded crowns). */
export const NATURE: readonly FurnitureDef[] = [
  item('plant-monstera', 'plant', 'plant', [0.86, 0.76, 1.02], monstera),
  item('plant-ficus', 'plant', 'plant', [0.66, 0.56, 1.56], ficus),
  item('plant-snake', 'plant', 'plant', [0.3, 0.3, 0.8], snakePlant),
  item('plant-flowers', 'plant', 'plant', [0.28, 0.26, 0.385], flowers),
  item('tree-deciduous', 'tree', 'tree', [4.2, 4.2, 6.0], deciduous, { outdoor: true }),
  item('tree-conifer', 'tree', 'tree', [2.85, 3.0, 7.0], conifer, { outdoor: true }),
  item('tree-fruit', 'tree', 'tree', [3.1, 3.1, 3.5], fruitTree, { outdoor: true }),
  item('tree-poplar', 'tree', 'tree', [1.6, 1.58, 7.6], poplar, { outdoor: true }),
  item('tree-shrub', 'tree', 'tree', [1.2, 1.1, 0.82], shrub, { outdoor: true }),
];
