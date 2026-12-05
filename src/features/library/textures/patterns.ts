import { hexToRgb, mix, scale, type RGB } from './color';
import { clamp01, fbm, fbm2, fract, hash2, smoothstep, vnoise, vnoise2, voronoi } from './noise';

/** Procedural pattern recipes. All are seamless (tileable) except `rug`, which covers one whole rug. */
export type Pattern =
  | { type: 'none' }
  | { type: 'paint'; amp?: number }
  | { type: 'plaster'; amp?: number }
  | { type: 'concrete' }
  | { type: 'brick'; mortar: string }
  | { type: 'tile'; n: number; grout: string; colors?: readonly string[] }
  | { type: 'planks'; rows: number; joints: number; dark: string }
  | { type: 'parquet'; dark: string }
  | { type: 'marble'; vein: string }
  | { type: 'granite'; specks: readonly string[] }
  | { type: 'paving'; joint: string; cells: number }
  | { type: 'grass'; dark: string }
  | { type: 'water'; deep: string }
  | { type: 'stripes'; second: string; count: number }
  | { type: 'lattice'; second: string; count: number }
  | { type: 'rings'; second: string; count: number }
  | { type: 'linen' }
  | { type: 'brushed' }
  | { type: 'seam'; ribs: number }
  | { type: 'shingle'; rows: number; cols: number }
  | { type: 'clayTile'; rows: number; cols: number }
  | { type: 'rug'; style: 'medallion' | 'round' | 'kilim'; colors: readonly string[] };

/** One generated pixel: color, height (0..1, for normal maps) and roughness (0..1). */
export interface Px {
  c: RGB;
  h: number;
  r: number;
}

export type Shader = (u: number, v: number) => Px;

const tint = (base: RGB, n: number, amp: number): RGB => scale(base, 1 + (n - 0.5) * 2 * amp);

function paint(base: RGB, amp: number, rough: number): Shader {
  return (u, v) => {
    const n = fbm(u, v, 16, 4, 3);
    return { c: tint(base, n, amp), h: n, r: rough };
  };
}

function concrete(base: RGB): Shader {
  return (u, v) => {
    const n = fbm(u, v, 4, 6, 11);
    const pore = vnoise(u, v, 96, 12) > 0.84 ? 0.72 : 1;
    const h = n * 0.8 + (pore < 1 ? 0 : 0.2);
    return { c: scale(tint(base, n, 0.12), pore), h, r: 0.92 };
  };
}

function brick(base: RGB, mortarHex: string): Shader {
  const mortar = hexToRgb(mortarHex);
  const rows = 8;
  const cols = 2;
  return (u, v) => {
    const row = Math.floor(v * rows);
    const x = u * cols + (row % 2) * 0.5;
    const col = Math.floor(x) % cols;
    const fx = fract(x);
    const fy = fract(v * rows);
    const edge = Math.min(fx / 0.04, (1 - fx) / 0.04, fy / 0.15, (1 - fy) / 0.15);
    const grain = fbm(u, v, 32, 3, 21);
    if (edge < 0.5) return { c: tint(mortar, grain, 0.1), h: 0.1, r: 0.98 };
    const id = hash2(col, row, 5);
    const c = mix(scale(base, 0.82 + id * 0.3), scale(base, 0.6), smoothstep(0.55, 0.9, fbm(u, v, 8, 3, 22)) * 0.35);
    const h = 0.6 + 0.4 * smoothstep(0.5, 1.4, edge) - grain * 0.1;
    return { c: tint(c, grain, 0.1), h, r: 0.85 };
  };
}

function tile(base: RGB, n: number, groutHex: string, colors?: readonly string[]): Shader {
  const grout = hexToRgb(groutHex);
  const palette = colors?.map(hexToRgb);
  const gw = 0.018 * n;
  return (u, v) => {
    const cx = Math.floor(u * n);
    const cy = Math.floor(v * n);
    const fx = fract(u * n);
    const fy = fract(v * n);
    const e = Math.min(fx, 1 - fx, fy, 1 - fy);
    if (e < gw) return { c: grout, h: 0, r: 0.95 };
    const id = hash2(cx, cy, 9);
    const c0 = palette && palette.length ? (palette[Math.floor(id * palette.length)] ?? base) : base;
    const c = tint(c0, fbm(u, v, 8, 3, 31), 0.05);
    return { c: scale(c, 0.97 + id * 0.06), h: 0.7 + 0.3 * smoothstep(gw, gw * 1.6, e), r: 0.22 };
  };
}

function grain(base: RGB, dark: RGB, along: number, across: number, seed: number): Px {
  const distort = fbm2(along, across, 2, 8, 3, seed) * 4;
  const lines = 0.5 + 0.5 * Math.sin((across * 9 + distort) * Math.PI * 2);
  const fine = vnoise2(along, across, 4, 160, seed + 3);
  const t = clamp01(Math.pow(lines, 3) * 0.55 + fine * 0.2);
  return { c: mix(base, dark, t), h: 1 - t * 0.3, r: 0.6 };
}

function planks(base: RGB, darkHex: string, rows: number, joints: number): Shader {
  const dark = hexToRgb(darkHex);
  return (u, v) => {
    const row = Math.floor(v * rows);
    const fy = fract(v * rows);
    const offset = hash2(row, 0, 41);
    const x = fract(u + offset) * Math.max(1, joints);
    const seg = Math.floor(x);
    const fx = fract(x);
    const toneId = hash2(row, seg, 43);
    const g = grain(scale(base, 0.88 + toneId * 0.24), dark, u + toneId, fy, row * 13 + seg);
    const seamY = Math.min(fy, 1 - fy) < 0.02;
    const seamX = joints > 0 && Math.min(fx, 1 - fx) < 0.004 * joints;
    if (seamY || seamX) return { c: scale(g.c, 0.55), h: 0, r: 0.8 };
    return g;
  };
}

function parquet(base: RGB, darkHex: string): Shader {
  const dark = hexToRgb(darkHex);
  const blocks = 4;
  const strips = 3;
  return (u, v) => {
    const bx = Math.floor(u * blocks);
    const by = Math.floor(v * blocks);
    const horizontal = (bx + by) % 2 === 0;
    const lu = fract(u * blocks);
    const lv = fract(v * blocks);
    const across = horizontal ? lv : lu;
    const along = horizontal ? lu : lv;
    const s = Math.floor(across * strips);
    const fs = fract(across * strips);
    const id = hash2(bx * 3 + s, by, 51);
    const g = grain(scale(base, 0.85 + id * 0.3), dark, along * 0.5 + id, fs, bx * 7 + by * 3 + s);
    const seam = Math.min(fs, 1 - fs) < 0.035 || Math.min(along, 1 - along) < 0.01;
    return seam ? { c: scale(g.c, 0.55), h: 0, r: 0.8 } : g;
  };
}

function marble(base: RGB, veinHex: string): Shader {
  const vein = hexToRgb(veinHex);
  return (u, v) => {
    const turb = fbm(u, v, 3, 6, 61);
    const a = Math.pow(1 - Math.abs(Math.sin((u + v + turb * 1.6) * Math.PI * 2)), 10);
    const b = Math.pow(1 - Math.abs(Math.sin((u * 2 - v + fbm(u, v, 5, 5, 62) * 2) * Math.PI * 2)), 18) * 0.6;
    const t = clamp01(a + b);
    const cloud = fbm(u, v, 4, 4, 63);
    return { c: mix(tint(base, cloud, 0.04), vein, t * 0.85), h: 1 - t * 0.05, r: 0.12 };
  };
}

function granite(base: RGB, speckHex: readonly string[]): Shader {
  const specks = speckHex.map(hexToRgb);
  return (u, v) => {
    const n = fbm(u, v, 8, 3, 71);
    let c = tint(base, n, 0.08);
    specks.forEach((s, i) => {
      if (vnoise(u, v, 128 + i * 32, 72 + i) > 0.74 - i * 0.03) c = mix(c, s, 0.85);
    });
    return { c, h: 0.5 + n * 0.1, r: 0.28 };
  };
}

function paving(base: RGB, jointHex: string, cells: number): Shader {
  const joint = hexToRgb(jointHex);
  return (u, v) => {
    const cell = voronoi(u, v, cells, 81);
    const d = cell.f2 - cell.f1;
    const n = fbm(u, v, 16, 3, 82);
    if (d < 0.07) return { c: tint(joint, n, 0.15), h: 0, r: 1 };
    const id = hash2(cell.id, 0, 83);
    return { c: tint(scale(base, 0.82 + id * 0.3), n, 0.12), h: 0.5 + 0.5 * smoothstep(0.07, 0.25, d), r: 0.85 };
  };
}

function grass(base: RGB, darkHex: string): Shader {
  const dark = hexToRgb(darkHex);
  const dry: RGB = [176, 168, 92];
  return (u, v) => {
    const blades = vnoise2(u, v, 192, 48, 91);
    const patches = fbm(u, v, 4, 4, 92);
    const c = mix(mix(dark, base, blades), dry, smoothstep(0.62, 0.85, patches) * 0.4);
    return { c, h: blades, r: 0.95 };
  };
}

function water(base: RGB, deepHex: string): Shader {
  const deep = hexToRgb(deepHex);
  return (u, v) => {
    const n = fbm(u, v, 4, 5, 101);
    const ripple = 0.5 + 0.5 * Math.sin((v * 12 + n * 3) * Math.PI * 2);
    return { c: mix(deep, base, n * 0.7 + ripple * 0.15), h: ripple * 0.5 + n * 0.5, r: 0.05 };
  };
}

function stripes(base: RGB, secondHex: string, count: number): Shader {
  const second = hexToRgb(secondHex);
  return (u, v) => {
    const f = fract(u * count);
    const paper = fbm(u, v, 32, 2, 111);
    const band = f < 0.42 ? second : base;
    const line = Math.abs(f - 0.71) < 0.012 ? 0.85 : 1;
    return { c: scale(tint(band, paper, 0.03), line), h: paper * 0.3, r: 0.8 };
  };
}

function lattice(base: RGB, secondHex: string, count: number): Shader {
  const second = hexToRgb(secondHex);
  return (u, v) => {
    const a = fract((u + v) * count);
    const b = fract((u - v) * count);
    const line = Math.min(a, 1 - a, b, 1 - b) < 0.03;
    const motif = Math.hypot(a - 0.5, b - 0.5) < 0.16;
    const paper = fbm(u, v, 32, 2, 121);
    const c = line || motif ? second : base;
    return { c: tint(c, paper, 0.03), h: line || motif ? 0.6 : 0.4, r: 0.75 };
  };
}

function rings(base: RGB, secondHex: string, count: number): Shader {
  const second = hexToRgb(secondHex);
  return (u, v) => {
    const row = Math.floor(v * count);
    const fx = fract(u * count + (row % 2) * 0.5);
    const fy = fract(v * count);
    const d = Math.hypot(fx - 0.5, fy - 0.5);
    const on = Math.abs(d - 0.28) < 0.045;
    const paper = fbm(u, v, 32, 2, 131);
    return { c: tint(on ? second : base, paper, 0.03), h: on ? 0.6 : 0.4, r: 0.75 };
  };
}

function linen(base: RGB): Shader {
  return (u, v) => {
    const a = vnoise2(u, v, 4, 256, 141);
    const b = vnoise2(u, v, 256, 4, 142);
    const n = (a + b) / 2;
    return { c: tint(base, n, 0.07), h: n, r: 0.9 };
  };
}

function brushed(base: RGB): Shader {
  return (u, v) => {
    const n = fbm2(u, v, 2, 256, 3, 151);
    return { c: tint(base, n, 0.06), h: n * 0.4, r: 0.32 + n * 0.12 };
  };
}

function seam(base: RGB, ribs: number): Shader {
  return (u, v) => {
    const f = fract(u * ribs);
    const rib = smoothstep(0.06, 0.0, Math.abs(f - 0.03));
    const n = fbm(u, v, 8, 3, 161);
    return { c: scale(tint(base, n, 0.04), 1 + rib * 0.12), h: rib, r: 0.45 };
  };
}

function shingle(base: RGB, rows: number, cols: number): Shader {
  return (u, v) => {
    const row = Math.floor(v * rows);
    const fy = fract(v * rows);
    const x = u * cols + (row % 2) * 0.5;
    const fx = fract(x);
    const id = hash2(Math.floor(x) % cols, row, 171);
    const granules = vnoise(u, v, 256, 172);
    const gap = Math.min(fx, 1 - fx) < 0.025;
    const shade = 0.6 + 0.4 * smoothstep(0, 0.35, fy);
    const c = scale(tint(base, granules, 0.18), (0.85 + id * 0.25) * shade * (gap ? 0.45 : 1));
    return { c, h: gap ? 0 : fy, r: 0.95 };
  };
}

function clayTile(base: RGB, rows: number, cols: number): Shader {
  return (u, v) => {
    const fx = fract(u * cols);
    const fy = fract(v * rows);
    const id = hash2(Math.floor(u * cols), Math.floor(v * rows), 181);
    const barrel = Math.sin(fx * Math.PI);
    const shade = (0.55 + 0.45 * barrel) * (0.7 + 0.3 * smoothstep(0, 0.25, fy));
    const n = fbm(u, v, 16, 3, 182);
    return { c: scale(tint(base, n, 0.08), shade * (0.88 + id * 0.24)), h: barrel * 0.7 + fy * 0.3, r: 0.75 };
  };
}

function rug(style: 'medallion' | 'round' | 'kilim', hexes: readonly string[]): Shader {
  const [field, border, accent, gold] = [0, 1, 2, 3].map((i) => hexToRgb(hexes[i] ?? hexes[0] ?? '#8A2C2C'));
  const f = field as RGB;
  const b = border as RGB;
  const a = accent as RGB;
  const g = gold as RGB;
  return (u, v) => {
    const pile = vnoise(u, v, 256, 191);
    let c: RGB;
    if (style === 'kilim') {
      const band = Math.floor(v * 14);
      const zig = fract(u * 10 + Math.abs(fract(v * 14) - 0.5));
      const palette = [f, b, a, g];
      c = palette[band % 4] ?? f;
      if (band % 2 === 1 && zig < 0.25) c = a;
    } else if (style === 'round') {
      const r = Math.hypot(u - 0.5, v - 0.5) * 2;
      const ring = Math.floor(r * 8);
      c = r > 0.86 ? b : ring % 3 === 0 ? a : f;
      if (r < 0.2) c = g;
    } else {
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const diamond = Math.abs(u - 0.5) * 1.6 + Math.abs(v - 0.5);
      if (edge < 0.09) c = fract((u + v) * 24) < 0.5 ? b : a;
      else if (edge < 0.11) c = g;
      else if (diamond < 0.22) c = diamond < 0.12 ? g : b;
      else if (diamond < 0.25) c = a;
      else c = fract(u * 12) < 0.12 && fract(v * 12) < 0.12 ? a : f;
    }
    return { c: tint(c, pile, 0.08), h: pile, r: 0.98 };
  };
}

/** Returns the pixel shader for a pattern recipe on a base color. */
export function shaderFor(p: Pattern, baseHex: string): Shader {
  const base = hexToRgb(baseHex);
  switch (p.type) {
    case 'none': return () => ({ c: base, h: 0.5, r: 0.5 });
    case 'paint': return paint(base, p.amp ?? 0.025, 0.88);
    case 'plaster': return paint(base, p.amp ?? 0.07, 0.95);
    case 'concrete': return concrete(base);
    case 'brick': return brick(base, p.mortar);
    case 'tile': return tile(base, p.n, p.grout, p.colors);
    case 'planks': return planks(base, p.dark, p.rows, p.joints);
    case 'parquet': return parquet(base, p.dark);
    case 'marble': return marble(base, p.vein);
    case 'granite': return granite(base, p.specks);
    case 'paving': return paving(base, p.joint, p.cells);
    case 'grass': return grass(base, p.dark);
    case 'water': return water(base, p.deep);
    case 'stripes': return stripes(base, p.second, p.count);
    case 'lattice': return lattice(base, p.second, p.count);
    case 'rings': return rings(base, p.second, p.count);
    case 'linen': return linen(base);
    case 'brushed': return brushed(base);
    case 'seam': return seam(base, p.ribs);
    case 'shingle': return shingle(base, p.rows, p.cols);
    case 'clayTile': return clayTile(base, p.rows, p.cols);
    case 'rug': return rug(p.style, p.colors);
  }
}

/** How strongly the height field shows as relief in the normal map. */
export const NORMAL_STRENGTH: Readonly<Record<Pattern['type'], number>> = {
  none: 0, paint: 0.6, plaster: 2.5, concrete: 2, brick: 4, tile: 3, planks: 1.2, parquet: 1.2, marble: 0.3, granite: 0.4,
  paving: 4, grass: 2, water: 1.5, stripes: 0.3, lattice: 0.5, rings: 0.5, linen: 1.5, brushed: 0.6, seam: 5, shingle: 4,
  clayTile: 5, rug: 1.5,
};
