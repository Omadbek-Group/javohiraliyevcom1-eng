import { polygonArea } from '../../core/geometry';
import type { RoomScanResult, Vec2 } from '../../core/model';

/**
 * Quick room scan without ARCore: the user stands still, aims the screen-centre crosshair at each floor corner and
 * taps. Device tilt + phone height give the distance (h / tan(angle below horizon)); heading gives the direction.
 * World frame: x/y horizontal, z up. Angles are W3C DeviceOrientation (degrees, intrinsic Z-X'-Y'').
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Rays closer than this to the horizon (sin of the angle, ~6°) give unusable distances. */
export const MIN_RAY_SLOPE = 0.1;
export const MIN_ROOM_AREA_M2 = 1;
/** Fixed: the method's accuracy depends on how steady and how level the user holds the phone. */
const QUICK_CONFIDENCE = 0.6;

const RAD = Math.PI / 180;

/** Direction the back camera looks in world coordinates (device −Z rotated by R = Rz(α)·Rx(β)·Ry(γ)). */
export function cameraRay(alpha: number, beta: number, gamma: number): Vec3 {
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(alpha * RAD), Math.sin(alpha * RAD), Math.cos(beta * RAD), Math.sin(beta * RAD), Math.cos(gamma * RAD), Math.sin(gamma * RAD)];
  // third column of R, negated
  return { x: -(ca * sg + sa * sb * cg), y: -(sa * sg - ca * sb * cg), z: -(cb * cg) };
}

/** Mean direction of several rays (averaging vectors avoids the 359°→0° heading wrap). */
export function averageRay(rays: readonly Vec3[]): Vec3 | null {
  if (rays.length === 0) return null;
  const s = rays.reduce((a, r) => ({ x: a.x + r.x, y: a.y + r.y, z: a.z + r.z }), { x: 0, y: 0, z: 0 });
  const n = Math.hypot(s.x, s.y, s.z);
  return n > 0 ? { x: s.x / n, y: s.y / n, z: s.z / n } : null;
}

/** Where the ray from a phone held `phoneHeight` m above the floor hits the floor; null when not aimed low enough. */
export function floorPoint(ray: Vec3, phoneHeight: number): Vec2 | null {
  if (ray.z > -MIN_RAY_SLOPE) return null;
  const t = phoneHeight / -ray.z;
  return { x: ray.x * t, y: ray.y * t };
}

/**
 * Ceiling height from a ray aimed at the wall/ceiling junction above one of the marked corners: the corner whose
 * bearing is closest to the ray gives the horizontal distance. Null when aimed too low or no corners yet.
 */
export function ceilingHeight(ray: Vec3, phoneHeight: number, corners: readonly Vec2[]): number | null {
  const r = Math.hypot(ray.x, ray.y);
  if (ray.z < MIN_RAY_SLOPE || r === 0 || corners.length === 0) return null;
  const bearing = Math.atan2(ray.y, ray.x);
  const angleTo = (c: Vec2) => Math.abs(Math.atan2(Math.sin(Math.atan2(c.y, c.x) - bearing), Math.cos(Math.atan2(c.y, c.x) - bearing)));
  const nearest = corners.reduce((best, c) => (angleTo(c) < angleTo(best) ? c : best));
  return phoneHeight + (Math.hypot(nearest.x, nearest.y) * ray.z) / r;
}

/** Room in the Smart Scan result shape (so the existing Studio conversion is reused); null if it is not a room. */
export function roomFromCorners(corners: readonly Vec2[], height: number): RoomScanResult | null {
  if (corners.length < 3 || polygonArea(corners) < MIN_ROOM_AREA_M2) return null;
  return {
    jobId: 'quick',
    polygon: corners.map((c) => ({ x: c.x, y: c.y })),
    height,
    openings: [],
    edgeConfidence: corners.map(() => QUICK_CONFIDENCE),
    confidence: QUICK_CONFIDENCE,
    unknownRegions: [],
    scaleMethod: 'ar',
  };
}

/** Distances (m) from the phone to the base of the front, back, right and left walls. */
export type WallDistances = readonly [front: number, back: number, right: number, left: number];

/**
 * Tilt-only phones (no gyroscope/compass) cannot tell directions apart, so the room is taken as a rectangle:
 * the user faces each wall squarely in turn and aims at its base.
 */
export function roomFromWalls([front, back, right, left]: WallDistances, height: number): RoomScanResult | null {
  return roomFromCorners([{ x: -left, y: -back }, { x: right, y: -back }, { x: right, y: front }, { x: -left, y: front }], height);
}
