import { EPS, openingSpan, projectOnSegment, wallLength } from '../../../core/geometry';
import type { HouseModel, Opening, Vec2 } from '../../../core/model';

/** A solid wall piece in plan coordinates: centerline a→b with half thickness. */
export interface Segment {
  a: Vec2;
  b: Vec2;
  halfThickness: number;
}

/** Walker body radius (m) and the eye height above the floor surface (m). */
export const BODY_RADIUS = 0.25;
export const EYE_HEIGHT = 1.6;
/** Openings whose bottom edge is below this height count as walk-through (doors, arches). */
export const DOOR_SILL_MAX = 0.3;

/** A door the walker can pass (collision and generated walk-throughs share this rule). */
export const isWalkableOpening = (o: Pick<Opening, 'kind' | 'sillHeight'>): boolean => o.kind === 'door' && o.sillHeight < DOOR_SILL_MAX;

/**
 * Solid wall pieces of one floor. Door spans are cut out so the walker can pass from room to room;
 * windows stay solid. Pieces are capsules, so next to a door their round end cap would bulge into the
 * doorway: those ends are pulled back by the half thickness and a flat jamb (zero-thickness segment
 * across the wall) closes the gap edge, so the doorway keeps its real width.
 */
export function wallSegments(house: HouseModel, floorId: string): Segment[] {
  const out: Segment[] = [];
  for (const w of house.walls) {
    if (w.floorId !== floorId) continue;
    const len = wallLength(w);
    if (len < EPS) continue;
    const ht = w.thickness / 2;
    const gaps = house.openings
      .filter((o) => o.wallId === w.id && isWalkableOpening(o))
      .map((o) => openingSpan(o).map((v) => Math.min(len, Math.max(0, v))) as [number, number])
      .sort((p, q) => p[0] - q[0]);
    const dx = (w.end.x - w.start.x) / len;
    const dy = (w.end.y - w.start.y) / len;
    /** Point at `off` along the wall, `side` metres along its left normal. */
    const at = (off: number, side = 0): Vec2 => ({ x: w.start.x + dx * off - dy * side, y: w.start.y + dy * off + dx * side });
    const piece = (from: number, to: number): void => {
      const s0 = from > EPS ? from + ht : from;
      const e0 = to < len - EPS ? to - ht : to;
      if (s0 <= e0) out.push({ a: at(s0), b: at(e0), halfThickness: ht });
      else {
        const mid = (from + to) / 2;
        out.push({ a: at(mid), b: at(mid), halfThickness: (to - from) / 2 });
      }
    };
    const jamb = (off: number): void => {
      if (off > EPS && off < len - EPS && ht > EPS) out.push({ a: at(off, ht), b: at(off, -ht), halfThickness: 0 });
    };
    let cursor = 0;
    for (const [g0, g1] of gaps) {
      if (g0 > cursor + EPS) {
        piece(cursor, g0);
        jamb(g0);
      }
      if (g1 > cursor + EPS) jamb(g1);
      cursor = Math.max(cursor, g1);
    }
    if (len > cursor + EPS) piece(cursor, len);
  }
  return out;
}

/** Pushes a body (circle) out of every segment it overlaps. Iterated so corners resolve cleanly. */
export function resolveCollision(pos: Vec2, segments: readonly Segment[], radius = BODY_RADIUS, iterations = 4): Vec2 {
  let p = pos;
  for (let it = 0; it < iterations; it += 1) {
    let moved = false;
    for (const s of segments) {
      const minDist = radius + s.halfThickness;
      const proj = projectOnSegment(p, s.a, s.b);
      if (proj.distance >= minDist) continue;
      let nx: number;
      let ny: number;
      if (proj.distance > EPS) {
        nx = (p.x - proj.point.x) / proj.distance;
        ny = (p.y - proj.point.y) / proj.distance;
      } else {
        // exactly on the centerline: push along the segment's left normal
        const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) || 1;
        nx = -(s.b.y - s.a.y) / len;
        ny = (s.b.x - s.a.x) / len;
      }
      p = { x: proj.point.x + nx * minDist, y: proj.point.y + ny * minDist };
      moved = true;
    }
    if (!moved) break;
  }
  return p;
}

/**
 * Moves by `delta` with wall sliding. Large steps are split into sub-steps no longer than half the
 * body radius so fast movement (low frame rate) cannot tunnel through thin walls.
 */
export function moveWithCollision(from: Vec2, delta: Vec2, segments: readonly Segment[], radius = BODY_RADIUS): Vec2 {
  const dist = Math.hypot(delta.x, delta.y);
  if (!Number.isFinite(dist) || dist < EPS) return from;
  const steps = Math.max(1, Math.ceil(dist / (radius / 2)));
  let p = from;
  for (let i = 0; i < steps; i += 1) {
    p = resolveCollision({ x: p.x + delta.x / steps, y: p.y + delta.y / steps }, segments, radius);
  }
  return p;
}
