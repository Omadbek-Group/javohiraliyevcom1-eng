#!/usr/bin/env node
/**
 * One-off build tool: turns the bundled Manrope variable WOFF2 subsets (@fontsource-variable/manrope,
 * SIL OFL 1.1) into static TrueType fonts that jsPDF can embed (jsPDF reads only TTF).
 *
 *   node src/features/estimate/pdf/fonts/build-fonts.mjs
 *
 * Steps: WOFF2 decode (Brotli + glyf/loca transform) → instance the `wght` axis from gvar (with IUP)
 * → merge the latin, latin-ext, cyrillic and cyrillic-ext subsets into one font → write a minimal,
 * hint-free TTF (head hhea maxp OS/2 hmtx cmap glyf loca name post).
 * Output: Manrope-Regular.ttf (wght 400) and Manrope-Bold.ttf (wght 700) next to this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '../../../../../node_modules/@fontsource-variable/manrope/files');
const SUBSETS = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'];
const WEIGHTS = [
  { wght: 400, style: 'Regular' },
  { wght: 700, style: 'Bold' },
];

// ---------------------------------------------------------------- reading helpers
class Reader {
  constructor(buf, pos = 0) {
    this.b = buf;
    this.p = pos;
  }
  u8() { return this.b[this.p++]; }
  i8() { const v = this.b.readInt8(this.p); this.p += 1; return v; }
  u16() { const v = this.b.readUInt16BE(this.p); this.p += 2; return v; }
  i16() { const v = this.b.readInt16BE(this.p); this.p += 2; return v; }
  u32() { const v = this.b.readUInt32BE(this.p); this.p += 4; return v; }
  i32() { const v = this.b.readInt32BE(this.p); this.p += 4; return v; }
  bytes(n) { const v = this.b.subarray(this.p, this.p + n); this.p += n; return v; }
  base128() {
    let acc = 0;
    for (let i = 0; i < 5; i += 1) {
      const d = this.u8();
      acc = acc * 128 + (d & 0x7f);
      if (!(d & 0x80)) return acc;
    }
    throw new Error('bad UIntBase128');
  }
  u255() {
    const code = this.u8();
    if (code === 253) return this.u16();
    if (code === 255) return this.u8() + 253;
    if (code === 254) return this.u8() + 506;
    return code;
  }
}

const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

// ---------------------------------------------------------------- WOFF2
function readWoff2(file) {
  const buf = fs.readFileSync(file);
  const r = new Reader(buf);
  if (r.u32() !== 0x774f4632) throw new Error(`${file}: not WOFF2`);
  r.u32(); r.u32();
  const numTables = r.u16();
  r.u16(); r.u32();
  const totalCompressed = r.u32();
  r.p += 24;
  const tables = [];
  for (let i = 0; i < numTables; i += 1) {
    const flags = r.u8();
    const tag = (flags & 63) === 63 ? r.bytes(4).toString('latin1') : KNOWN_TAGS[flags & 63];
    const version = flags >> 6;
    const origLength = r.base128();
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    const length = transformed ? r.base128() : origLength;
    tables.push({ tag, length, transformed });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(r.p, r.p + totalCompressed));
  const out = {};
  let off = 0;
  for (const t of tables) {
    out[t.tag] = { data: data.subarray(off, off + t.length), transformed: t.transformed };
    off += t.length;
  }
  if (out.hmtx?.transformed) throw new Error('transformed hmtx is not supported');
  return out;
}

function decodeTriplet(flag, r) {
  const sign = (f, v) => (f & 1 ? v : -v);
  if (flag < 10) return [0, sign(flag, ((flag & 14) << 7) + r.u8())];
  if (flag < 20) return [sign(flag, (((flag - 10) & 14) << 7) + r.u8()), 0];
  if (flag < 84) {
    const b0 = flag - 20;
    const b1 = r.u8();
    return [sign(flag, 1 + (b0 & 0x30) + (b1 >> 4)), sign(flag >> 1, 1 + ((b0 & 0x0c) << 2) + (b1 & 0x0f))];
  }
  if (flag < 120) {
    const b0 = flag - 84;
    const a = r.u8();
    const b = r.u8();
    return [sign(flag, 1 + (Math.floor(b0 / 12) << 8) + a), sign(flag >> 1, 1 + (((b0 % 12) >> 2) << 8) + b)];
  }
  if (flag < 124) {
    const a = r.u8();
    const b = r.u8();
    const c = r.u8();
    return [sign(flag, (a << 4) + (b >> 4)), sign(flag >> 1, ((b & 0x0f) << 8) + c)];
  }
  const a = r.u16();
  const b = r.u16();
  return [sign(flag, a), sign(flag >> 1, b)];
}

/** Decodes the WOFF2 transformed glyf table into plain glyph objects (instructions dropped). */
function decodeGlyf(buf) {
  const h = new Reader(buf);
  h.u16();
  const optionFlags = h.u16();
  const numGlyphs = h.u16();
  h.u16();
  const sizes = Array.from({ length: 7 }, () => h.u32());
  let off = h.p;
  const streams = sizes.map((s) => {
    const rd = new Reader(buf, off);
    off += s;
    return rd;
  });
  const [nContour, nPoints, flagS, glyphS, compS, bboxS] = streams;
  const bitmapLen = 4 * Math.floor((numGlyphs + 31) / 32);
  const bboxBitmap = bboxS.bytes(bitmapLen);
  void optionFlags;
  const glyphs = [];
  for (let g = 0; g < numGlyphs; g += 1) {
    const nc = nContour.i16();
    const hasBbox = (bboxBitmap[g >> 3] & (0x80 >> (g & 7))) !== 0;
    if (nc === 0) {
      glyphs.push({ kind: 'empty' });
      continue;
    }
    if (nc > 0) {
      const ends = [];
      let total = 0;
      for (let c = 0; c < nc; c += 1) {
        total += nPoints.u255();
        ends.push(total - 1);
      }
      const points = [];
      let x = 0;
      let y = 0;
      for (let i = 0; i < total; i += 1) {
        const f = flagS.u8();
        const [dx, dy] = decodeTriplet(f & 0x7f, glyphS);
        x += dx;
        y += dy;
        points.push({ x, y, on: (f & 0x80) === 0 });
      }
      const instrLen = glyphS.u255();
      if (hasBbox) bboxS.bytes(8);
      void instrLen; // instruction bytes live in the instruction stream; hinting is not needed in a PDF
      glyphs.push({ kind: 'simple', ends, points });
      continue;
    }
    const components = [];
    let more = true;
    let haveInstructions = false;
    while (more) {
      const flags = compS.u16();
      const glyphIndex = compS.u16();
      const words = (flags & 1) !== 0;
      const xy = (flags & 2) !== 0;
      let a1;
      let a2;
      if (words) {
        a1 = xy ? compS.i16() : compS.u16();
        a2 = xy ? compS.i16() : compS.u16();
      } else {
        a1 = xy ? compS.i8() : compS.u8();
        a2 = xy ? compS.i8() : compS.u8();
      }
      const scaleLen = flags & 0x08 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0;
      const scale = Buffer.from(compS.bytes(scaleLen));
      components.push({ flags, glyphIndex, a1, a2, scale });
      if (flags & 0x100) haveInstructions = true;
      more = (flags & 0x20) !== 0;
    }
    if (haveInstructions) glyphS.u255();
    bboxS.bytes(8); // composite bboxes are recomputed after instancing
    glyphs.push({ kind: 'composite', components });
  }
  return glyphs;
}

function readHmtx(font, numGlyphs) {
  const hhea = font.hhea.data;
  const nh = hhea.readUInt16BE(34);
  const r = new Reader(font.hmtx.data);
  const out = [];
  let last = 0;
  for (let i = 0; i < numGlyphs; i += 1) {
    if (i < nh) {
      last = r.u16();
      out.push({ advance: last, lsb: r.i16() });
    } else out.push({ advance: last, lsb: r.i16() });
  }
  return out;
}

function readCmap(buf) {
  const r = new Reader(buf);
  r.u16();
  const n = r.u16();
  const subs = [];
  for (let i = 0; i < n; i += 1) subs.push({ pid: r.u16(), eid: r.u16(), off: r.u32() });
  const map = new Map();
  for (const s of subs) {
    const t = new Reader(buf, s.off);
    const format = t.u16();
    if (format === 4) {
      t.u16(); t.u16();
      const segX2 = t.u16();
      t.p += 6;
      const seg = segX2 / 2;
      const ends = Array.from({ length: seg }, () => t.u16());
      t.u16();
      const starts = Array.from({ length: seg }, () => t.u16());
      const deltas = Array.from({ length: seg }, () => t.i16());
      const rangePos = t.p;
      const ranges = Array.from({ length: seg }, () => t.u16());
      for (let i = 0; i < seg; i += 1) {
        for (let c = starts[i]; c <= ends[i] && c !== 0xffff; c += 1) {
          let gid;
          if (ranges[i] === 0) gid = (c + deltas[i]) & 0xffff;
          else {
            const at = rangePos + i * 2 + ranges[i] + (c - starts[i]) * 2;
            gid = buf.readUInt16BE(at);
            if (gid) gid = (gid + deltas[i]) & 0xffff;
          }
          if (gid) map.set(c, gid);
        }
      }
    } else if (format === 12) {
      t.u16(); t.u32(); t.u32();
      const groups = t.u32();
      for (let i = 0; i < groups; i += 1) {
        const s0 = t.u32();
        const e0 = t.u32();
        const g0 = t.u32();
        for (let c = s0; c <= e0; c += 1) map.set(c, g0 + c - s0);
      }
    }
  }
  return map;
}

// ---------------------------------------------------------------- gvar instancing
function readPackedPoints(r) {
  let count = r.u8();
  if (count === 0) return null; // all points
  if (count & 0x80) count = ((count & 0x7f) << 8) | r.u8();
  const pts = [];
  let last = 0;
  while (pts.length < count) {
    const ctrl = r.u8();
    const run = (ctrl & 0x7f) + 1;
    for (let i = 0; i < run && pts.length < count; i += 1) {
      last += ctrl & 0x80 ? r.u16() : r.u8();
      pts.push(last);
    }
  }
  return pts;
}

function readPackedDeltas(r, count) {
  const out = [];
  while (out.length < count) {
    const ctrl = r.u8();
    const run = (ctrl & 0x3f) + 1;
    for (let i = 0; i < run && out.length < count; i += 1) {
      if (ctrl & 0x80) out.push(0);
      else if (ctrl & 0x40) out.push(r.i16());
      else out.push(r.i8());
    }
  }
  return out;
}

function tupleScalar(coord, peak, start, end) {
  if (peak === 0) return 1;
  if (coord === 0 || Math.sign(coord) !== Math.sign(peak)) return 0;
  if (start !== undefined && end !== undefined) {
    if (coord < start || coord > end) return 0;
    if (coord < peak) return peak === start ? 1 : (coord - start) / (peak - start);
    if (coord > peak) return peak === end ? 1 : (end - coord) / (end - peak);
    return 1;
  }
  return Math.abs(coord) < Math.abs(peak) ? coord / peak : 1;
}

/** Interpolates deltas of untouched points inside one contour (OpenType "IUP"). */
function iupContour(orig, deltas, touched, start, end) {
  const idx = [];
  for (let i = start; i <= end; i += 1) if (touched[i]) idx.push(i);
  if (idx.length === 0) return;
  if (idx.length === 1) {
    for (let i = start; i <= end; i += 1) if (!touched[i]) deltas[i] = { ...deltas[idx[0]] };
    return;
  }
  for (let k = 0; k < idx.length; k += 1) {
    const p1 = idx[k];
    const p2 = idx[(k + 1) % idx.length];
    let i = p1 === end ? start : p1 + 1;
    while (i !== p2) {
      const d = {};
      for (const ax of ['x', 'y']) {
        const c1 = orig[p1][ax];
        const c2 = orig[p2][ax];
        const d1 = deltas[p1][ax];
        const d2 = deltas[p2][ax];
        const c = orig[i][ax];
        if (c1 === c2) d[ax] = d1 === d2 ? d1 : 0;
        else {
          const [lo, hi, dlo, dhi] = c1 < c2 ? [c1, c2, d1, d2] : [c2, c1, d2, d1];
          if (c <= lo) d[ax] = dlo;
          else if (c >= hi) d[ax] = dhi;
          else d[ax] = dlo + ((c - lo) * (dhi - dlo)) / (hi - lo);
        }
      }
      deltas[i] = d;
      i = i === end ? start : i + 1;
    }
  }
}

function glyphPointsForVariation(glyph, metric) {
  let base = [];
  if (glyph.kind === 'simple') base = glyph.points.map((p) => ({ x: p.x, y: p.y }));
  else if (glyph.kind === 'composite') base = glyph.components.map((c) => ({ x: c.a1, y: c.a2 }));
  const xMin = glyph.kind === 'simple' ? Math.min(...glyph.points.map((p) => p.x)) : metric.lsb;
  const p0 = xMin - metric.lsb;
  return [...base, { x: p0, y: 0 }, { x: p0 + metric.advance, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
}

function instanceGlyph(gvarBuf, gvar, gid, glyph, metric, coord) {
  const pts = glyphPointsForVariation(glyph, metric);
  const n = pts.length;
  const total = pts.map(() => ({ x: 0, y: 0 }));
  const start = gvar.offsets[gid];
  const end = gvar.offsets[gid + 1];
  if (end > start) {
    const base = gvar.dataStart + start;
    const r = new Reader(gvarBuf, base);
    const countWord = r.u16();
    const dataOffset = r.u16();
    const tupleCount = countWord & 0x0fff;
    const headers = [];
    for (let i = 0; i < tupleCount; i += 1) {
      const size = r.u16();
      const index = r.u16();
      const peak = index & 0x8000 ? r.i16() / 16384 : gvar.shared[index & 0x0fff];
      let s;
      let e;
      if (index & 0x4000) {
        s = r.i16() / 16384;
        e = r.i16() / 16384;
      }
      headers.push({ size, privatePoints: (index & 0x2000) !== 0, peak, s, e });
    }
    const d = new Reader(gvarBuf, base + dataOffset);
    const sharedPoints = countWord & 0x8000 ? readPackedPoints(d) : null;
    for (const t of headers) {
      const next = d.p + t.size;
      const scalar = tupleScalar(coord, t.peak, t.s, t.e);
      if (scalar !== 0) {
        const pointSet = t.privatePoints ? readPackedPoints(d) : sharedPoints;
        const ids = pointSet ?? pts.map((_, i) => i);
        const dx = readPackedDeltas(d, ids.length);
        const dy = readPackedDeltas(d, ids.length);
        const deltas = pts.map(() => ({ x: 0, y: 0 }));
        const touched = pts.map(() => false);
        ids.forEach((pi, k) => {
          if (pi < n) {
            deltas[pi] = { x: dx[k], y: dy[k] };
            touched[pi] = true;
          }
        });
        if (pointSet && glyph.kind === 'simple') {
          let s0 = 0;
          for (const e0 of glyph.ends) {
            iupContour(pts, deltas, touched, s0, e0);
            s0 = e0 + 1;
          }
        }
        for (let i = 0; i < n; i += 1) {
          total[i].x += deltas[i].x * scalar;
          total[i].y += deltas[i].y * scalar;
        }
      }
      d.p = next;
    }
  }
  const moved = pts.map((p, i) => ({ x: Math.round(p.x + total[i].x), y: Math.round(p.y + total[i].y) }));
  const ph = moved.slice(n - 4);
  const advance = Math.max(0, ph[1].x - ph[0].x);
  if (glyph.kind === 'simple') {
    const points = glyph.points.map((p, i) => ({ ...p, x: moved[i].x - ph[0].x, y: moved[i].y }));
    return { glyph: { ...glyph, points }, advance };
  }
  if (glyph.kind === 'composite') {
    const components = glyph.components.map((c, i) => (c.flags & 2 ? { ...c, a1: moved[i].x - ph[0].x, a2: moved[i].y } : c));
    return { glyph: { ...glyph, components }, advance };
  }
  return { glyph, advance };
}

function readGvar(buf) {
  const r = new Reader(buf);
  r.u16(); r.u16();
  const axisCount = r.u16();
  if (axisCount !== 1) throw new Error('expected a single wght axis');
  const sharedCount = r.u16();
  const sharedOff = r.u32();
  const glyphCount = r.u16();
  const flags = r.u16();
  const dataStart = r.u32();
  const offsets = [];
  for (let i = 0; i <= glyphCount; i += 1) offsets.push(flags & 1 ? r.u32() : r.u16() * 2);
  const shared = [];
  for (let i = 0; i < sharedCount; i += 1) shared.push(buf.readInt16BE(sharedOff + i * 2) / 16384);
  return { offsets, shared, dataStart };
}

function readAxis(fvar) {
  const off = fvar.readUInt16BE(4);
  return { min: fvar.readInt32BE(off + 4) / 65536, def: fvar.readInt32BE(off + 8) / 65536, max: fvar.readInt32BE(off + 12) / 65536 };
}

// ---------------------------------------------------------------- loading + merging
function loadInstance(subset, wght) {
  const font = readWoff2(path.join(SRC, `manrope-${subset}-wght-normal.woff2`));
  const glyphs = decodeGlyf(font.glyf.data);
  const metrics = readHmtx(font, glyphs.length);
  const axis = readAxis(font.fvar.data);
  if (font.avar) throw new Error('avar mapping not supported');
  const coord = wght >= axis.def ? (wght - axis.def) / (axis.max - axis.def) : (wght - axis.def) / (axis.def - axis.min);
  const gvarBuf = font.gvar.data;
  const gvar = readGvar(gvarBuf);
  const inst = glyphs.map((g, gid) => instanceGlyph(gvarBuf, gvar, gid, g, metrics[gid], coord));
  return { font, glyphs: inst.map((x) => x.glyph), advances: inst.map((x) => x.advance), cmap: readCmap(font.cmap.data) };
}

function merge(parts) {
  const glyphs = [];
  const advances = [];
  const cmap = new Map();
  parts.forEach((part, pi) => {
    const remap = new Map();
    part.glyphs.forEach((g, gid) => {
      if (pi > 0 && gid === 0) {
        remap.set(0, 0);
        return;
      }
      remap.set(gid, glyphs.length);
      glyphs.push(g);
      advances.push(part.advances[gid]);
    });
    for (let i = glyphs.length - part.glyphs.length + (pi > 0 ? 1 : 0); i < glyphs.length; i += 1) {
      const g = glyphs[i];
      if (g.kind === 'composite') glyphs[i] = { ...g, components: g.components.map((c) => ({ ...c, glyphIndex: remap.get(c.glyphIndex) })) };
    }
    for (const [cp, gid] of part.cmap) if (!cmap.has(cp) && remap.has(gid)) cmap.set(cp, remap.get(gid));
  });
  // Manrope has no U+02BB/U+02BC (Uzbek oʻ gʻ, tutuq belgisi); typographically they are the ‘ and ’ shapes.
  for (const [cp, alias] of [[0x02bb, 0x2018], [0x02bc, 0x2019]]) if (!cmap.has(cp) && cmap.has(alias)) cmap.set(cp, cmap.get(alias));
  return { glyphs, advances, cmap };
}

// ---------------------------------------------------------------- bounding boxes
function f2dot14(buf, at) { return buf.readInt16BE(at) / 16384; }

function componentMatrix(c) {
  if (c.flags & 0x08) { const s = f2dot14(c.scale, 0); return [s, 0, 0, s]; }
  if (c.flags & 0x40) return [f2dot14(c.scale, 0), 0, 0, f2dot14(c.scale, 2)];
  if (c.flags & 0x80) return [f2dot14(c.scale, 0), f2dot14(c.scale, 2), f2dot14(c.scale, 4), f2dot14(c.scale, 6)];
  return [1, 0, 0, 1];
}

function outlinePoints(glyphs, gid, depth = 0) {
  const g = glyphs[gid];
  if (!g || depth > 8 || g.kind === 'empty') return [];
  if (g.kind === 'simple') return g.points;
  const out = [];
  for (const c of g.components) {
    const [a, b, cc, d] = componentMatrix(c);
    const dx = c.flags & 2 ? c.a1 : 0;
    const dy = c.flags & 2 ? c.a2 : 0;
    for (const p of outlinePoints(glyphs, c.glyphIndex, depth + 1)) out.push({ x: p.x * a + p.y * cc + dx, y: p.x * b + p.y * d + dy });
  }
  return out;
}

function bbox(points) {
  if (!points.length) return [0, 0, 0, 0];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys)), Math.ceil(Math.max(...xs)), Math.ceil(Math.max(...ys))];
}

// ---------------------------------------------------------------- writing
class Writer {
  constructor() { this.parts = []; }
  u8(v) { const b = Buffer.alloc(1); b.writeUInt8(v & 0xff); this.parts.push(b); }
  i8(v) { const b = Buffer.alloc(1); b.writeInt8(v); this.parts.push(b); }
  u16(v) { const b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); this.parts.push(b); }
  i16(v) { const b = Buffer.alloc(2); b.writeInt16BE(v); this.parts.push(b); }
  u32(v) { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); this.parts.push(b); }
  raw(buf) { this.parts.push(Buffer.from(buf)); }
  done() { return Buffer.concat(this.parts); }
}

function encodeSimple(g, box) {
  const w = new Writer();
  w.i16(g.ends.length);
  box.forEach((v) => w.i16(v));
  g.ends.forEach((e) => w.u16(e));
  w.u16(0);
  const flags = [];
  const xs = new Writer();
  const ys = new Writer();
  let px = 0;
  let py = 0;
  for (const p of g.points) {
    let f = p.on ? 1 : 0;
    const dx = p.x - px;
    const dy = p.y - py;
    if (dx === 0) f |= 0x10;
    else if (Math.abs(dx) < 256) { f |= 0x02 | (dx > 0 ? 0x10 : 0); xs.u8(Math.abs(dx)); }
    else xs.i16(dx);
    if (dy === 0) f |= 0x20;
    else if (Math.abs(dy) < 256) { f |= 0x04 | (dy > 0 ? 0x20 : 0); ys.u8(Math.abs(dy)); }
    else ys.i16(dy);
    flags.push(f);
    px = p.x;
    py = p.y;
  }
  flags.forEach((f) => w.u8(f));
  w.raw(xs.done());
  w.raw(ys.done());
  return w.done();
}

function encodeComposite(g, box) {
  const w = new Writer();
  w.i16(-1);
  box.forEach((v) => w.i16(v));
  g.components.forEach((c, i) => {
    const last = i === g.components.length - 1;
    let flags = (c.flags | 0x01) & ~0x100 & ~0x20;
    if (!last) flags |= 0x20;
    w.u16(flags);
    w.u16(c.glyphIndex);
    if (flags & 2) { w.i16(c.a1); w.i16(c.a2); } else { w.u16(c.a1); w.u16(c.a2); }
    w.raw(c.scale);
  });
  return w.done();
}

function pad4(buf) {
  const extra = (4 - (buf.length % 4)) % 4;
  return extra ? Buffer.concat([buf, Buffer.alloc(extra)]) : buf;
}

function encodeCmap(map) {
  const codes = [...map.keys()].filter((c) => c < 0xffff).sort((a, b) => a - b);
  const segs = [];
  for (const c of codes) {
    const g = map.get(c);
    const last = segs[segs.length - 1];
    if (last && c === last.end + 1 && g === last.gid + (c - last.start)) last.end = c;
    else segs.push({ start: c, end: c, gid: g });
  }
  segs.push({ start: 0xffff, end: 0xffff, gid: 1 - 0xffff });
  const n = segs.length;
  const sub = new Writer();
  sub.u16(4);
  sub.u16(16 + n * 8);
  sub.u16(0);
  sub.u16(n * 2);
  const pow = 2 ** Math.floor(Math.log2(n));
  sub.u16(pow * 2);
  sub.u16(Math.log2(pow));
  sub.u16(n * 2 - pow * 2);
  segs.forEach((s) => sub.u16(s.end));
  sub.u16(0);
  segs.forEach((s) => sub.u16(s.start));
  segs.forEach((s) => sub.u16((s.gid - s.start) & 0xffff));
  segs.forEach(() => sub.u16(0));
  const w = new Writer();
  w.u16(0);
  w.u16(1);
  w.u16(3);
  w.u16(1);
  w.u32(12);
  w.raw(sub.done());
  return w.done();
}

function encodeName(origName, style) {
  const keep = new Map();
  const r = new Reader(origName);
  r.u16();
  const count = r.u16();
  const strOff = r.u16();
  for (let i = 0; i < count; i += 1) {
    const pid = r.u16();
    const eid = r.u16();
    const lang = r.u16();
    const id = r.u16();
    const len = r.u16();
    const off = r.u16();
    if (pid === 3 && eid === 1 && lang === 0x409 && [0, 5, 13, 14].includes(id)) {
      keep.set(id, origName.subarray(strOff + off, strOff + off + len).swap16().toString('utf16le'));
    }
  }
  const records = new Map([
    [0, keep.get(0) ?? 'Copyright 2018 The Manrope Project Authors'],
    [1, 'Manrope'],
    [2, style],
    [3, `Manrope-${style};USTA360 PDF instance`],
    [4, `Manrope ${style}`],
    [5, keep.get(5) ?? 'Version 4.505'],
    [6, `Manrope-${style}`],
    [13, keep.get(13) ?? 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'],
    [14, keep.get(14) ?? 'https://openfontlicense.org'],
  ]);
  const ids = [...records.keys()].sort((a, b) => a - b);
  const strings = ids.map((id) => Buffer.from(records.get(id), 'utf16le').swap16());
  const w = new Writer();
  w.u16(0);
  w.u16(ids.length);
  w.u16(6 + ids.length * 12);
  let off = 0;
  ids.forEach((id, i) => {
    w.u16(3); w.u16(1); w.u16(0x409); w.u16(id); w.u16(strings[i].length); w.u16(off);
    off += strings[i].length;
  });
  strings.forEach((s) => w.raw(s));
  return w.done();
}

function checksum(buf) {
  const b = pad4(buf);
  let sum = 0;
  for (let i = 0; i < b.length; i += 4) sum = (sum + b.readUInt32BE(i)) >>> 0;
  return sum;
}

function buildFont(base, merged, wght, style) {
  const { glyphs, advances, cmap } = merged;
  const boxes = glyphs.map((_, gid) => bbox(outlinePoints(glyphs, gid)));
  const glyf = [];
  const loca = [0];
  let maxPoints = 0;
  let maxContours = 0;
  let maxComponents = 0;
  glyphs.forEach((g, gid) => {
    let data = Buffer.alloc(0);
    if (g.kind === 'simple') {
      data = pad4(encodeSimple(g, boxes[gid]));
      maxPoints = Math.max(maxPoints, g.points.length);
      maxContours = Math.max(maxContours, g.ends.length);
    } else if (g.kind === 'composite') {
      data = pad4(encodeComposite(g, boxes[gid]));
      maxComponents = Math.max(maxComponents, g.components.length);
    }
    glyf.push(data);
    loca.push(loca[loca.length - 1] + data.length);
  });
  const glyfBuf = Buffer.concat(glyf);
  const locaW = new Writer();
  loca.forEach((o) => locaW.u32(o));

  const hmtx = new Writer();
  glyphs.forEach((g, gid) => {
    hmtx.u16(advances[gid]);
    hmtx.i16(g.kind === 'empty' ? 0 : boxes[gid][0]);
  });
  const nonEmpty = boxes.filter((_, i) => glyphs[i].kind !== 'empty');
  const fontBox = [Math.min(...nonEmpty.map((b) => b[0])), Math.min(...nonEmpty.map((b) => b[1])), Math.max(...nonEmpty.map((b) => b[2])), Math.max(...nonEmpty.map((b) => b[3]))];

  const head = Buffer.from(base.font.head.data);
  head.writeUInt32BE(0, 8);
  fontBox.forEach((v, i) => head.writeInt16BE(v, 36 + i * 2));
  head.writeUInt16BE(wght >= 700 ? 1 : 0, 44);
  head.writeInt16BE(1, 50);

  const hhea = Buffer.from(base.font.hhea.data);
  hhea.writeUInt16BE(Math.max(...advances), 10);
  hhea.writeInt16BE(Math.min(...nonEmpty.map((b) => b[0])), 12);
  hhea.writeUInt16BE(glyphs.length, 34);

  const maxp = Buffer.from(base.font.maxp.data);
  maxp.writeUInt16BE(glyphs.length, 4);
  if (maxp.length >= 32) {
    maxp.writeUInt16BE(maxPoints, 6);
    maxp.writeUInt16BE(maxContours, 8);
    maxp.writeUInt16BE(maxComponents, 28);
  }

  const os2 = Buffer.from(base.font['OS/2'].data);
  os2.writeUInt16BE(wght, 4);
  os2.writeUInt16BE(wght >= 700 ? 0x20 : 0x40, 62);

  const post = new Writer();
  post.u32(0x00030000);
  post.u32(0); post.i16(-100); post.i16(50);
  post.u32(0); post.u32(0); post.u32(0); post.u32(0); post.u32(0);

  const tables = {
    'OS/2': os2,
    cmap: encodeCmap(cmap),
    glyf: glyfBuf,
    head,
    hhea,
    hmtx: hmtx.done(),
    loca: locaW.done(),
    maxp,
    name: encodeName(base.font.name.data, style),
    post: post.done(),
  };
  const tags = Object.keys(tables).sort();
  const n = tags.length;
  const pow = 2 ** Math.floor(Math.log2(n));
  const dir = new Writer();
  dir.u32(0x00010000);
  dir.u16(n);
  dir.u16(pow * 16);
  dir.u16(Math.log2(pow));
  dir.u16(n * 16 - pow * 16);
  let offset = 12 + n * 16;
  const bodies = [];
  const offsets = {};
  for (const tag of tags) {
    offsets[tag] = offset;
    const data = tables[tag];
    dir.raw(Buffer.from(tag, 'latin1'));
    dir.u32(checksum(data));
    dir.u32(offset);
    dir.u32(data.length);
    const padded = pad4(data);
    bodies.push(padded);
    offset += padded.length;
  }
  const font = Buffer.concat([dir.done(), ...bodies]);
  font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, offsets.head + 8);
  return font;
}

for (const { wght, style } of WEIGHTS) {
  const parts = SUBSETS.map((s) => loadInstance(s, wght));
  const merged = merge(parts);
  const out = buildFont(parts[0], merged, wght, style);
  const file = path.join(HERE, `Manrope-${style}.ttf`);
  fs.writeFileSync(file, out);
  process.stdout.write(`${path.basename(file)}: ${merged.glyphs.length} glyphs, ${merged.cmap.size} code points, ${out.length} bytes\n`);
}
