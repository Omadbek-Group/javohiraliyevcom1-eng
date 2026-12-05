import { distance, polygonArea, polygonSignedArea, projectOnSegment } from '../../../core/geometry';
import type { Vec2, Wall } from '../../../core/model';

/**
 * Planar graph of wall centerlines and face extraction (room detection).
 * Walls are never modified here: T-junctions and crossings only split the GRAPH edges, so a wall drawn
 * across the whole house still bounds rooms on both sides.
 */

/** Endpoints closer than this (m) are the same node. */
export const NODE_TOLERANCE = 0.03;
/** Faces smaller than this (m², centerline) are slivers, not rooms. */
const MIN_FACE_AREA = 0.25;

export interface GraphEdge {
  a: number;
  b: number;
  wallId: string;
  thickness: number;
}

export interface PlanGraph {
  nodes: Vec2[];
  edges: GraphEdge[];
}

/** A traced face: polygon on wall centerlines + the wall thickness of every edge (edge i = p[i] → p[i+1]). */
export interface PlanFace {
  polygon: Vec2[];
  thickness: number[];
  wallIds: string[];
}

function findOrAddNode(nodes: Vec2[], p: Vec2): number {
  const i = nodes.findIndex((n) => distance(n, p) <= NODE_TOLERANCE);
  if (i >= 0) return i;
  nodes.push({ x: p.x, y: p.y });
  return nodes.length - 1;
}

/** Proper intersection point of two segments (excluding touching endpoints), or null. */
export function segmentIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denom;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / denom;
  const eps = 1e-6;
  if (t <= eps || t >= 1 - eps || u <= eps || u >= 1 - eps) return null;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

/** Builds the graph: shared endpoints merged, walls split at T-junctions and crossings, dangling edges pruned. */
export function buildPlanGraph(walls: readonly Wall[]): PlanGraph {
  const nodes: Vec2[] = [];
  const usable = walls.filter((w) => distance(w.start, w.end) > NODE_TOLERANCE);
  for (const w of usable) {
    findOrAddNode(nodes, w.start);
    findOrAddNode(nodes, w.end);
  }
  for (let i = 0; i < usable.length; i += 1) {
    for (let j = i + 1; j < usable.length; j += 1) {
      const wi = usable[i] as Wall;
      const wj = usable[j] as Wall;
      const x = segmentIntersection(wi.start, wi.end, wj.start, wj.end);
      if (x) findOrAddNode(nodes, x);
    }
  }

  const seen = new Set<string>();
  let edges: GraphEdge[] = [];
  for (const w of usable) {
    const onWall = nodes
      .map((p, idx) => ({ idx, proj: projectOnSegment(p, w.start, w.end) }))
      .filter((x) => x.proj.distance <= NODE_TOLERANCE)
      .sort((x, y) => x.proj.t - y.proj.t);
    for (let k = 1; k < onWall.length; k += 1) {
      const a = (onWall[k - 1] as (typeof onWall)[number]).idx;
      const b = (onWall[k] as (typeof onWall)[number]).idx;
      if (a === b) continue;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ a, b, wallId: w.id, thickness: w.thickness });
    }
  }

  // prune dangling edges (open wall ends) so faces are clean polygons
  for (;;) {
    const degree = new Map<number, number>();
    edges.forEach((e) => {
      degree.set(e.a, (degree.get(e.a) ?? 0) + 1);
      degree.set(e.b, (degree.get(e.b) ?? 0) + 1);
    });
    const kept = edges.filter((e) => (degree.get(e.a) ?? 0) > 1 && (degree.get(e.b) ?? 0) > 1);
    if (kept.length === edges.length) break;
    edges = kept;
  }
  return { nodes, edges };
}

interface HalfEdge {
  from: number;
  to: number;
  edge: GraphEdge;
}

/**
 * Traces every face of the graph. With "turn to the next neighbour clockwise" bounded faces come out with
 * POSITIVE signed area and the outer boundary of each connected component with NEGATIVE area.
 */
export function traceFaces(graph: PlanGraph): { inner: PlanFace[]; outer: PlanFace[] } {
  const { nodes, edges } = graph;
  const out = new Map<number, HalfEdge[]>();
  for (const e of edges) {
    const ab: HalfEdge = { from: e.a, to: e.b, edge: e };
    const ba: HalfEdge = { from: e.b, to: e.a, edge: e };
    out.set(e.a, [...(out.get(e.a) ?? []), ab]);
    out.set(e.b, [...(out.get(e.b) ?? []), ba]);
  }
  const angle = (h: HalfEdge): number => {
    const p = nodes[h.from] as Vec2;
    const q = nodes[h.to] as Vec2;
    return Math.atan2(q.y - p.y, q.x - p.x);
  };
  out.forEach((list, k) => out.set(k, [...list].sort((x, y) => angle(x) - angle(y))));

  const visited = new Set<HalfEdge>();
  const inner: PlanFace[] = [];
  const outer: PlanFace[] = [];
  const limit = edges.length * 2 + 2;

  for (const list of out.values()) {
    for (const start of list) {
      if (visited.has(start)) continue;
      const face: HalfEdge[] = [];
      let h: HalfEdge | undefined = start;
      while (h && !visited.has(h) && face.length <= limit) {
        visited.add(h);
        face.push(h);
        const around: HalfEdge[] = out.get(h.to) ?? [];
        const back = around.findIndex((x) => x.to === h?.from && x.edge === h.edge);
        // next clockwise after the reverse edge = previous in the CCW-sorted list
        h = around[(back - 1 + around.length) % around.length];
      }
      if (face.length < 3) continue;
      const polygon = face.map((x) => nodes[x.from] as Vec2);
      const signed = polygonSignedArea(polygon);
      const f: PlanFace = {
        polygon,
        thickness: face.map((x) => x.edge.thickness),
        wallIds: face.map((x) => x.edge.wallId),
      };
      if (signed > MIN_FACE_AREA) inner.push(f);
      else if (signed < -MIN_FACE_AREA) outer.push(f);
    }
  }
  return { inner, outer };
}

/** Drops vertices between collinear edges of equal thickness (T-junction nodes on straight runs). */
export function simplifyFace(face: PlanFace): PlanFace {
  const n = face.polygon.length;
  const keep: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const prev = face.polygon[(i - 1 + n) % n] as Vec2;
    const cur = face.polygon[i] as Vec2;
    const next = face.polygon[(i + 1) % n] as Vec2;
    const cross = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
    const sameThickness = Math.abs((face.thickness[(i - 1 + n) % n] ?? 0) - (face.thickness[i] ?? 0)) < 1e-6;
    const collinear = Math.abs(cross) < 1e-6 * Math.max(1, distance(prev, cur) * distance(cur, next));
    if (!(collinear && sameThickness)) keep.push(i);
  }
  if (keep.length < 3 || keep.length === n) return face;
  return {
    polygon: keep.map((i) => face.polygon[i] as Vec2),
    // merged edges share one thickness, so the kept vertex's own edge value applies to the whole run
    thickness: keep.map((i) => face.thickness[i] ?? 0),
    wallIds: keep.map((i) => face.wallIds[i] ?? ''),
  };
}

/**
 * Offsets every edge to its LEFT by its own distance (for a positive-area polygon that is inward, for the
 * negative-area outer boundary it is outward) and intersects neighbouring offset lines.
 */
export function offsetPolygon(polygon: readonly Vec2[], distances: readonly number[]): Vec2[] {
  const n = polygon.length;
  const line = (i: number) => {
    const a = polygon[i] as Vec2;
    const b = polygon[(i + 1) % n] as Vec2;
    const len = distance(a, b) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const d = distances[i] ?? 0;
    return { p: { x: a.x + nx * d, y: a.y + ny * d }, dir: { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, n: { x: nx, y: ny }, d };
  };
  const result: Vec2[] = [];
  for (let i = 0; i < n; i += 1) {
    const l1 = line((i - 1 + n) % n);
    const l2 = line(i);
    const denom = l1.dir.x * l2.dir.y - l1.dir.y * l2.dir.x;
    if (Math.abs(denom) < 1e-9) {
      const v = polygon[i] as Vec2;
      const p1 = { x: v.x + l1.n.x * l1.d, y: v.y + l1.n.y * l1.d };
      const p2 = { x: v.x + l2.n.x * l2.d, y: v.y + l2.n.y * l2.d };
      result.push(p1);
      if (distance(p1, p2) > 1e-6) result.push(p2);
      continue;
    }
    const t = ((l2.p.x - l1.p.x) * l2.dir.y - (l2.p.y - l1.p.y) * l2.dir.x) / denom;
    result.push({ x: l1.p.x + l1.dir.x * t, y: l1.p.y + l1.dir.y * t });
  }
  return result;
}

export interface DetectedRoom {
  /** Inner wall faces (what you walk on). */
  polygon: Vec2[];
  /** Centerline polygon (for matching). */
  centerline: Vec2[];
  area: number;
}

/** Rooms = bounded faces, inset by half the wall thickness. Collapsed / inverted insets are dropped. */
export function detectRooms(walls: readonly Wall[]): DetectedRoom[] {
  const { inner } = traceFaces(buildPlanGraph(walls));
  const rooms: DetectedRoom[] = [];
  for (const raw of inner) {
    const face = simplifyFace(raw);
    const polygon = offsetPolygon(face.polygon, face.thickness.map((t) => t / 2));
    const signed = polygonSignedArea(polygon);
    if (signed <= 0.1) continue;
    rooms.push({ polygon: polygon.map(round), centerline: face.polygon, area: polygonArea(polygon) });
  }
  return rooms;
}

/** Outer outlines (outer wall faces) of every connected wall group — slabs and flat roofs use them. */
export function detectFootprints(walls: readonly Wall[]): Vec2[][] {
  const { outer } = traceFaces(buildPlanGraph(walls));
  return outer.map((raw) => {
    const face = simplifyFace(raw);
    return offsetPolygon(face.polygon, face.thickness.map((t) => t / 2)).map(round);
  });
}

const round = (p: Vec2): Vec2 => ({ x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 });
