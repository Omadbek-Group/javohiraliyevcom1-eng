import { HOUSE_MODEL_VERSION, type Floor, type HouseModel, type Opening, type Vec2, type Wall } from './model';

/** Pure 2D plan geometry in meters. No three.js here — usable in tests, workers and quantity takeoff. */

export const EPS = 1e-9;

export function uid(prefix = ''): string {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${id}` : id;
}

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);
export const wallLength = (w: Pick<Wall, 'start' | 'end'>): number => distance(w.start, w.end);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Shoelace signed area (positive = counter-clockwise in a y-up frame). */
export function polygonSignedArea(poly: readonly Vec2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i] as Vec2;
    const b = poly[(i + 1) % poly.length] as Vec2;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Absolute polygon area (m²). Fewer than 3 points → 0. */
export const polygonArea = (poly: readonly Vec2[]): number => (poly.length < 3 ? 0 : Math.abs(polygonSignedArea(poly)));

/** Closed perimeter (m). */
export function polygonPerimeter(poly: readonly Vec2[]): number {
  if (poly.length < 2) return 0;
  let p = 0;
  for (let i = 0; i < poly.length; i += 1) p += distance(poly[i] as Vec2, poly[(i + 1) % poly.length] as Vec2);
  return p;
}

/** Open polyline length (fences). */
export function polylineLength(points: readonly Vec2[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) len += distance(points[i - 1] as Vec2, points[i] as Vec2);
  return len;
}

/** Area centroid; falls back to the vertex average for degenerate polygons. */
export function polygonCentroid(poly: readonly Vec2[]): Vec2 {
  const a = polygonSignedArea(poly);
  if (Math.abs(a) < EPS) {
    const n = Math.max(1, poly.length);
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i] as Vec2;
    const q = poly[(i + 1) % poly.length] as Vec2;
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boundingBox(points: readonly Vec2[]): BBox | null {
  if (!points.length) return null;
  return points.reduce<BBox>(
    (b, p) => ({ minX: Math.min(b.minX, p.x), minY: Math.min(b.minY, p.y), maxX: Math.max(b.maxX, p.x), maxY: Math.max(b.maxY, p.y) }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

/** Ray-casting point-in-polygon. */
export function pointInPolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i] as Vec2;
    const b = poly[j] as Vec2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Axis-aligned rectangle polygon (counter-clockwise in y-up). */
export const rectPolygon = (x: number, y: number, w: number, h: number): Vec2[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

/** Unit direction start→end; zero vector for degenerate walls. */
export function wallDirection(w: Pick<Wall, 'start' | 'end'>): Vec2 {
  const len = wallLength(w);
  return len < EPS ? { x: 0, y: 0 } : { x: (w.end.x - w.start.x) / len, y: (w.end.y - w.start.y) / len };
}

/** Left-hand unit normal of start→end. */
export function wallNormal(w: Pick<Wall, 'start' | 'end'>): Vec2 {
  const d = wallDirection(w);
  return { x: -d.y, y: d.x };
}

/** Point at `offset` meters from wall.start along the centerline (clamped to the wall). */
export function pointOnWall(w: Pick<Wall, 'start' | 'end'>, offset: number): Vec2 {
  const len = wallLength(w);
  if (len < EPS) return { ...w.start };
  return lerp(w.start, w.end, Math.min(1, Math.max(0, offset / len)));
}

export interface Projection {
  /** 0..1 along the segment. */
  t: number;
  /** Distance along the segment from `a` (m). */
  offset: number;
  point: Vec2;
  /** Perpendicular distance from the input point (m). */
  distance: number;
}

/** Closest point on segment a→b to p (used for snapping and placing openings on walls). */
export function projectOnSegment(p: Vec2, a: Vec2, b: Vec2): Projection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 < EPS ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { t, offset: t * Math.sqrt(len2), point, distance: distance(p, point) };
}

export const wallHeight = (w: Wall, floor: Pick<Floor, 'height'>): number => w.height ?? floor.height;

/** [start, end] distances of the opening along its wall. */
export const openingSpan = (o: Pick<Opening, 'offset' | 'width'>): [number, number] => [o.offset - o.width / 2, o.offset + o.width / 2];

export const openingArea = (o: Pick<Opening, 'width' | 'height'>): number => Math.max(0, o.width) * Math.max(0, o.height);

/** Whether an opening fits inside its wall (with end margins) and does not overlap the others. */
export function openingFits(wall: Wall, wallH: number, o: Opening, others: readonly Opening[], margin = 0.05): boolean {
  const [s, e] = openingSpan(o);
  if (o.width <= 0 || o.height <= 0 || o.sillHeight < 0) return false;
  if (s < margin || e > wallLength(wall) - margin) return false;
  if (o.sillHeight + o.height > wallH + EPS) return false;
  return others.every((x) => {
    if (x.id === o.id || x.wallId !== o.wallId) return true;
    const [xs, xe] = openingSpan(x);
    return e <= xs || s >= xe;
  });
}

/** One face of the wall: length × height (m²). */
export const wallGrossArea = (w: Wall, floor: Pick<Floor, 'height'>): number => wallLength(w) * wallHeight(w, floor);

/** One face minus its openings (never negative). */
export function wallNetArea(w: Wall, floor: Pick<Floor, 'height'>, openings: readonly Opening[]): number {
  const holes = openings.filter((o) => o.wallId === w.id).reduce((s, o) => s + openingArea(o), 0);
  return Math.max(0, wallGrossArea(w, floor) - holes);
}

/** Wall body volume (m³) excluding openings. */
export const wallVolume = (w: Wall, floor: Pick<Floor, 'height'>, openings: readonly Opening[]): number =>
  wallNetArea(w, floor, openings) * w.thickness;

/** Rounds to a grid step (default 5 cm) for snapping in editors. */
export const snap = (v: number, step = 0.05): number => Math.round(v / step) * step;
export const snapPoint = (p: Vec2, step = 0.05): Vec2 => ({ x: snap(p.x, step), y: snap(p.y, step) });

export function createFloor(level: number, elevation: number, height = 2.8, slabThickness = 0.2): Floor {
  return { id: uid('floor'), name: '', level, elevation, height, slabThickness };
}

/** An empty but valid model with one ground floor. */
export function createEmptyHouse(name: string, source: HouseModel['meta']['source'] = 'manual'): HouseModel {
  const now = Date.now();
  return {
    version: HOUSE_MODEL_VERSION,
    id: uid('house'),
    name,
    floors: [createFloor(0, 0)],
    walls: [],
    openings: [],
    rooms: [],
    stairs: [],
    balconies: [],
    roof: null,
    site: { plot: null, features: [], fences: [] },
    furniture: [],
    materials: {},
    meta: { source, unknownRegions: [], createdAt: now, updatedAt: now },
  };
}

/** Basic structural validation for models coming from storage, backup or the backend. */
export function isHouseModel(v: unknown): v is HouseModel {
  if (!v || typeof v !== 'object') return false;
  const h = v as Partial<HouseModel>;
  return (
    h.version === HOUSE_MODEL_VERSION &&
    typeof h.id === 'string' &&
    Array.isArray(h.floors) && h.floors.length > 0 &&
    Array.isArray(h.walls) &&
    Array.isArray(h.openings) &&
    Array.isArray(h.rooms) &&
    Array.isArray(h.furniture) &&
    !!h.site && typeof h.site === 'object' &&
    !!h.meta && typeof h.meta === 'object'
  );
}
