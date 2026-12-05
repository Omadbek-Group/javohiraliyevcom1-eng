import { useMemo, useState } from 'react';
import { formatNumber } from '../../../core/format';
import { translate, useT } from '../../../core/i18n';
import type { HouseModel, MaterialAssignments } from '../../../core/model';
import { Button, ListGroup, ListItem, Notice, NumberField, Segmented, TextField, toast } from '../../../core/ui';
import { addToEstimate } from '../../estimate/api';
import { MASONRY_PRESETS } from '../../estimate/masonry';
import { computeQuantities } from '../../estimate/quantities';
import { getFurnitureCatalog, getMaterialCatalog } from '../../library/api';
import { libraryI18n } from '../../library/i18n';
import type { MaterialSurface } from '../../library/types';
import { addFurniture, setHouseMaterial, updateRoom } from '../model/elementOps';
import type { Selection } from '../model/types';
import { setWallLength, updateOpening, updateWall } from '../model/wallOps';
import { wallLength } from '../../../core/geometry';
import type { Vec2 } from '../../../core/model';
import { studioI18n } from '../i18n';

type Apply = (next: HouseModel) => void;
const libName = (key: string) => translate(libraryI18n, key);

type Target = keyof MaterialAssignments | 'roomFloor' | 'roomWalls';
const SURFACE: Record<Target, MaterialSurface> = { facade: 'facade', interiorWalls: 'wall', floors: 'floor', ceilings: 'ceiling', roof: 'roof', roomFloor: 'floor', roomWalls: 'wall' };

export function MaterialsPanel({ house, selection, onApply }: { house: HouseModel; selection: Selection | null; onApply: Apply }) {
  const t = useT(studioI18n);
  const room = selection?.kind === 'room' ? house.rooms.find((r) => r.id === selection.id) : undefined;
  const [target, setTarget] = useState<Target>(room ? 'roomFloor' : 'facade');
  const targets: Target[] = room ? ['roomFloor', 'roomWalls'] : ['facade', 'interiorWalls', 'floors', 'ceilings', 'roof'];
  const current = target === 'roomFloor' ? room?.floorMaterial : target === 'roomWalls' ? room?.wallMaterial : house.materials[target];
  const list = getMaterialCatalog().filter((m) => m.surfaces.includes(SURFACE[target]));
  const pick = (id: string) => {
    if (room && target === 'roomFloor') onApply(updateRoom(house, room.id, { floorMaterial: id }));
    else if (room && target === 'roomWalls') onApply(updateRoom(house, room.id, { wallMaterial: id }));
    else if (target !== 'roomFloor' && target !== 'roomWalls') onApply(setHouseMaterial(house, target, id));
  };
  return (
    <div className="stack">
      <Segmented<Target> label={t('editor.materials')} value={targets.includes(target) ? target : targets[0]!} onChange={setTarget} size="sm"
        options={targets.map((x) => ({ value: x, label: x === 'roomFloor' ? t('editor.roomFloor') : x === 'roomWalls' ? t('editor.roomWalls') : t(`editor.slots.${x}`) }))} />
      <ListGroup>
        {list.map((m) => (
          <ListItem key={m.id} title={libName(m.nameKey)} onPress={() => pick(m.id)}
            leading={<span aria-hidden style={{ display: 'inline-block', width: 28, height: 28, borderRadius: 6, background: m.baseColor, border: '1px solid var(--c-border)' }} />}
            trailing={current === m.id ? '✓' : undefined} />
        ))}
      </ListGroup>
    </div>
  );
}

export function FurniturePanel({ house, floorId, at, onAdd }: { house: HouseModel; floorId: string; at: Vec2; onAdd: (next: HouseModel, sel: Selection) => void }) {
  return (
    <ListGroup>
      {getFurnitureCatalog().map((f) => (
        <ListItem key={f.id} icon={f.icon} title={libName(f.nameKey)} subtitle={`${f.size.w}×${f.size.d}×${f.size.h} m`}
          onPress={() => { const r = addFurniture(house, f.id, floorId, at); onAdd(r.house, { kind: 'furniture', id: r.id }); }} />
      ))}
    </ListGroup>
  );
}

export function QuantitiesPanel({ house, projectId }: { house: HouseModel; projectId: string }) {
  const t = useT(studioI18n);
  const [busy, setBusy] = useState(false);
  const q = useMemo(() => computeQuantities(house, {
    wastePct: 5, brick: MASONRY_PRESETS[0]!.size, paint: { coverageM2PerL: 10, coats: 2 }, foundation: { widthM: 0.4, depthM: 0.8 },
  }), [house]);
  const m2 = (v: number | null) => (v === null ? '—' : `${formatNumber(v, 1)} m²`);
  const rows: [string, string][] = [
    [t('editor.qty.walls'), m2(q.wallsNetArea)], [t('editor.qty.wallsVolume'), `${formatNumber(q.wallsVolume, 2)} m³`],
    [t('editor.qty.floor'), m2(q.floorArea)], [t('editor.qty.ceiling'), m2(q.ceilingArea)], [t('editor.qty.facade'), m2(q.facadeArea)],
    [t('editor.qty.paint'), m2(q.paintArea)], [t('editor.qty.roof'), m2(q.roofArea)],
    [t('editor.qty.openings'), t('editor.qty.count', { doors: q.doorsCount, windows: q.windowsCount })],
  ];
  const add = async () => {
    setBusy(true);
    try {
      const line = (name: string, quantity: number | null, unit: string) => (quantity && quantity > 0 ? [{ category: 'material' as const, name, quantity: Math.round(quantity * 100) / 100, unit, unitPrice: null, source: { kind: 'model' as const, refId: house.id } }] : []);
      await addToEstimate(projectId, [
        ...line(t('editor.qty.wallsVolume'), q.wallsVolume, 'm³'), ...line(t('editor.qty.floor'), q.floorCoveringArea, 'm²'),
        ...line(t('editor.qty.paint'), q.paintLiters, 'L'), ...line(t('editor.qty.roof'), q.roofArea, 'm²'),
      ]);
      toast.success(t('editor.qty.added'));
    } catch { toast.error(t('editor.errors.generic')); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <Notice>{t('editor.qty.note')}</Notice>
      <ListGroup>{rows.map(([k, v]) => <ListItem key={k} title={k} trailing={v} />)}</ListGroup>
      <Button block icon="estimate" loading={busy} disabled={q.wallsVolume <= 0} onClick={() => void add()}>{t('editor.qty.addEstimate')}</Button>
    </div>
  );
}

const num = (s: string): number | null => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n > 0 ? n : null; };

export function PropertiesPanel({ house, selection, onApply, onError }: { house: HouseModel; selection: Selection | null; onApply: Apply; onError: (code: string) => void }) {
  const t = useT(studioI18n);
  const wall = selection?.kind === 'wall' ? house.walls.find((w) => w.id === selection.id) : undefined;
  const op = selection?.kind === 'opening' ? house.openings.find((o) => o.id === selection.id) : undefined;
  const room = selection?.kind === 'room' ? house.rooms.find((r) => r.id === selection.id) : undefined;
  const [a, setA] = useState(() => String(wall ? wallLength(wall).toFixed(2) : op?.width ?? ''));
  const [b, setB] = useState(() => String(wall?.thickness ?? op?.height ?? ''));
  const [name, setName] = useState(room?.name ?? '');
  const run = (fn: () => HouseModel) => { try { onApply(fn()); } catch (e) { onError(e instanceof Error && e.name === 'EditError' ? e.message : 'generic'); } };
  if (wall) return (
    <div className="stack">
      <NumberField label={t('editor.length')} unit="m" value={a} onChange={setA} />
      <NumberField label={t('editor.thickness')} unit="m" value={b} onChange={setB} />
      <Button block disabled={num(a) === null || num(b) === null} onClick={() => run(() => updateWall(setWallLength(house, wall.id, num(a)!), wall.id, { thickness: num(b)! }))}>{t('editor.apply')}</Button>
    </div>
  );
  if (op) return (
    <div className="stack">
      <NumberField label={t('editor.width')} unit="m" value={a} onChange={setA} />
      <NumberField label={t('editor.height')} unit="m" value={b} onChange={setB} />
      <Button block disabled={num(a) === null || num(b) === null} onClick={() => run(() => updateOpening(house, op.id, { width: num(a)!, height: num(b)! }))}>{t('editor.apply')}</Button>
    </div>
  );
  if (room) return (
    <div className="stack">
      <TextField label={t('editor.name')} value={name} onChange={setName} />
      <Button block disabled={!name.trim()} onClick={() => run(() => updateRoom(house, room.id, { name: name.trim() }))}>{t('editor.apply')}</Button>
    </div>
  );
  return <Notice>{selection ? t(`editor.kinds.${selection.kind}`) : t('editor.nothingSelected')}</Notice>;
}
