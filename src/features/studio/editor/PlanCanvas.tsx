import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { boundingBox, distance, pointOnWall, snapPoint, wallLength } from '../../../core/geometry';
import type { HouseModel, Vec2 } from '../../../core/model';
import { getFurnitureCatalog } from '../../library/api';
import { syncRooms } from '../model/rooms';
import { OPENING_PRESETS, sameSelection, type Selection } from '../model/types';
import { addOpening, addRectRoom, addWall, findOpeningOffset, moveWall, nearestWall, slideOpening } from '../model/wallOps';
import { moveElementTo } from '../model/elementOps';
import { moveRoom } from '../model/roomOps';
import { roomAt } from '../model/rooms';

export type Tool = 'select' | 'wall' | 'room' | 'door' | 'window';
export interface View { x: number; y: number; w: number }

interface Props {
  house: HouseModel;
  floorId: string;
  tool: Tool;
  selection: Selection | null;
  view: View;
  onView: (v: View) => void;
  onSelect: (s: Selection | null) => void;
  /** key coalesces continuous drags into one undo step. */
  onChange: (next: HouseModel, key?: string) => void;
  onError: (code: string) => void;
}

type Drag =
  | { kind: 'draw'; start: Vec2; cur: Vec2 }
  | { kind: 'move'; sel: Selection; last: Vec2; key: string }
  | { kind: 'pan'; sx: number; sy: number; start: View };

const SNAP = 0.1;
const HIT = 0.4;
const MIN_W = 2;
const MAX_W = 200;

export function fitView(house: HouseModel, floorId: string): View {
  const pts = house.walls.filter((w) => w.floorId === floorId).flatMap((w) => [w.start, w.end]);
  const b = boundingBox(pts);
  if (!b) return { x: -2, y: -2, w: 16 };
  const w = Math.max(b.maxX - b.minX, b.maxY - b.minY) + 4;
  return { x: b.minX - 2, y: b.minY - 2, w };
}

const errCode = (e: unknown): string => (e instanceof Error && e.name === 'EditError' ? e.message : 'generic');

export function PlanCanvas({ house, floorId, tool, selection, view, onView, onSelect, onChange, onError }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; w: number } | null>(null);
  const catalog = getFurnitureCatalog();

  const toPlan = (e: { clientX: number; clientY: number }): Vec2 => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const hitTest = (p: Vec2): Selection | null => {
    const furn = house.furniture.find((f) => f.floorId === floorId && distance(f.position, p) < HIT + 0.3);
    if (furn) return { kind: 'furniture', id: furn.id };
    const near = nearestWall(house, floorId, p, HIT);
    if (near) {
      const op = house.openings.find((o) => o.wallId === near.wall.id && Math.abs(o.offset - near.offset) < o.width / 2);
      return op ? { kind: 'opening', id: op.id } : { kind: 'wall', id: near.wall.id };
    }
    const room = roomAt(house, floorId, p);
    return room ? { kind: 'room', id: room.id } : null;
  };

  const placeOpening = (p: Vec2) => {
    const near = nearestWall(house, floorId, p, HIT * 1.5);
    if (!near) return;
    const preset = OPENING_PRESETS.find((x) => x.id === (tool === 'door' ? 'door-interior' : 'window-standard'))!;
    const offset = findOpeningOffset(house, near.wall, preset.width, near.offset);
    if (offset === null) { onError('noSpace'); return; }
    try {
      const res = addOpening(house, near.wall.id, preset, offset);
      onChange(res.house);
      onSelect({ kind: 'opening', id: res.openingId });
    } catch (e) { onError(errCode(e)); }
  };

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    svg.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), w: view.w };
      setDrag(null);
      return;
    }
    const p = toPlan(e);
    if (tool === 'wall' || tool === 'room') { const s = snapPoint(p, SNAP); setDrag({ kind: 'draw', start: s, cur: s }); return; }
    if (tool === 'door' || tool === 'window') { placeOpening(p); return; }
    const hit = hitTest(p);
    onSelect(hit);
    if (hit && (hit.kind === 'wall' || hit.kind === 'opening' || hit.kind === 'furniture' || hit.kind === 'room') && sameSelection(hit, selection)) {
      setDrag({ kind: 'move', sel: hit, last: snapPoint(p, SNAP), key: `move:${hit.id}:${Date.now()}` });
    } else if (!hit) setDrag({ kind: 'pan', sx: e.clientX, sy: e.clientY, start: view });
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      zoomTo((pinch.current.w * pinch.current.d) / Math.max(d, 1));
      return;
    }
    if (!drag) return;
    if (drag.kind === 'pan') {
      const rect = svg.current!.getBoundingClientRect();
      const k = drag.start.w / rect.width;
      onView({ ...drag.start, x: drag.start.x - (e.clientX - drag.sx) * k, y: drag.start.y - (e.clientY - drag.sy) * k });
      return;
    }
    const p = snapPoint(toPlan(e), SNAP);
    if (drag.kind === 'draw') { setDrag({ ...drag, cur: p }); return; }
    const d = { x: p.x - drag.last.x, y: p.y - drag.last.y };
    if (!d.x && !d.y) return;
    try {
      if (drag.sel.kind === 'wall') onChange(moveWall(house, drag.sel.id, d), drag.key);
      else if (drag.sel.kind === 'furniture') onChange(moveElementTo(house, drag.sel, p), drag.key);
      else if (drag.sel.kind === 'room') onChange(moveRoom(house, drag.sel.id, d), drag.key);
      else if (drag.sel.kind === 'opening') {
        const op = house.openings.find((o) => o.id === drag.sel.id);
        const near = op && nearestWall(house, floorId, p, 5);
        if (op && near && near.wall.id === op.wallId) onChange(slideOpening(house, op.id, near.offset), drag.key);
      }
    } catch { /* invalid intermediate position: keep the last valid state */ }
    setDrag({ ...drag, last: p });
  };

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (drag?.kind === 'draw') {
      try {
        if (tool === 'wall') onChange(syncRooms(addWall(house, floorId, drag.start, drag.cur).house));
        else if (Math.abs(drag.cur.x - drag.start.x) > 0.5 && Math.abs(drag.cur.y - drag.start.y) > 0.5) {
          onChange(syncRooms(addRectRoom(house, floorId, drag.start, drag.cur, house.walls.some((w) => w.floorId === floorId) ? 'interior' : 'exterior')));
        }
      } catch (err) { onError(errCode(err)); }
    } else if (drag?.kind === 'move' && drag.sel.kind === 'wall') onChange(syncRooms(house), drag.key);
    setDrag(null);
  };

  const zoomTo = (w: number) => {
    const nw = Math.min(MAX_W, Math.max(MIN_W, w));
    onView({ x: view.x + (view.w - nw) / 2, y: view.y + (view.w - nw) / 2, w: nw });
  };

  const walls = house.walls.filter((w) => w.floorId === floorId);
  const isSel = (kind: string, id: string) => selection?.kind === kind && selection.id === id;
  const fs = view.w / 40;
  return (
    <svg ref={svg} className="plan-canvas" viewBox={`${view.x} ${view.y} ${view.w} ${view.w}`} preserveAspectRatio="xMidYMid meet"
      style={{ width: '100%', height: '100%', touchAction: 'none', background: 'var(--c-canvas)', display: 'block' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onWheel={(e) => zoomTo(view.w * (e.deltaY > 0 ? 1.15 : 1 / 1.15))}>
      <defs>
        <pattern id="plan-grid" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M 1 0 L 0 0 0 1" fill="none" stroke="var(--c-canvas-grid)" strokeWidth={view.w / 800} />
        </pattern>
      </defs>
      <rect x={view.x - view.w} y={view.y - view.w} width={view.w * 3} height={view.w * 3} fill="url(#plan-grid)" />
      {house.rooms.filter((r) => r.floorId === floorId).map((r) => {
        const c = boundingBox(r.polygon);
        return (
          <g key={r.id}>
            <polygon points={r.polygon.map((p) => `${p.x},${p.y}`).join(' ')} fill={isSel('room', r.id) ? 'var(--c-primary-soft-2)' : 'var(--c-primary-soft)'} />
            {c && <text x={(c.minX + c.maxX) / 2} y={(c.minY + c.maxY) / 2} fontSize={fs} textAnchor="middle" fill="var(--c-text-2)">{r.name}</text>}
          </g>
        );
      })}
      {walls.map((w) => (
        <g key={w.id}>
          <line x1={w.start.x} y1={w.start.y} x2={w.end.x} y2={w.end.y} strokeWidth={w.thickness} strokeLinecap="square"
            stroke={isSel('wall', w.id) ? 'var(--c-primary)' : 'var(--c-text)'} />
          {isSel('wall', w.id) && <text x={(w.start.x + w.end.x) / 2} y={(w.start.y + w.end.y) / 2 - w.thickness} fontSize={fs} textAnchor="middle" fill="var(--c-primary)">{wallLength(w).toFixed(2)} m</text>}
        </g>
      ))}
      {house.openings.map((o) => {
        const w = walls.find((x) => x.id === o.wallId);
        if (!w) return null;
        const a = pointOnWall(w, o.offset - o.width / 2);
        const b = pointOnWall(w, o.offset + o.width / 2);
        return <line key={o.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness * 0.7}
          stroke={isSel('opening', o.id) ? 'var(--c-primary)' : o.kind === 'door' ? 'var(--c-warning)' : 'var(--c-info)'} />;
      })}
      {house.furniture.filter((f) => f.floorId === floorId).map((f) => {
        const size = catalog.find((c) => c.id === f.catalogId)?.size ?? { w: 0.6, d: 0.6, h: 0.6 };
        return <rect key={f.id} x={-size.w / 2} y={-size.d / 2} width={size.w} height={size.d} rx={0.05}
          transform={`translate(${f.position.x} ${f.position.y}) rotate(${(f.rotation * 180) / Math.PI})`}
          fill="var(--c-surface-3)" stroke={isSel('furniture', f.id) ? 'var(--c-primary)' : 'var(--c-border-strong)'} strokeWidth={view.w / 300} />;
      })}
      {drag?.kind === 'draw' && (tool === 'wall'
        ? <line x1={drag.start.x} y1={drag.start.y} x2={drag.cur.x} y2={drag.cur.y} stroke="var(--c-primary)" strokeWidth={0.25} opacity={0.7} />
        : <rect x={Math.min(drag.start.x, drag.cur.x)} y={Math.min(drag.start.y, drag.cur.y)} width={Math.abs(drag.cur.x - drag.start.x)} height={Math.abs(drag.cur.y - drag.start.y)}
          fill="none" stroke="var(--c-primary)" strokeWidth={0.2} opacity={0.7} />)}
    </svg>
  );
}
