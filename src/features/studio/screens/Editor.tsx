import { useEffect, useRef, useState } from 'react';
import { projectsRepo } from '../../../core/db';
import { createEmptyHouse, polygonArea } from '../../../core/geometry';
import { common, useT } from '../../../core/i18n';
import type { HouseModel } from '../../../core/model';
import { useParams } from '../../../core/router';
import { shareFile } from '../../../core/share';
import { useGraphicsQuality } from '../../../core/settings';
import { EmptyState, IconButton, Screen, Segmented, Select, Sheet, Spinner, toast } from '../../../core/ui';
import { mountHouseViewer } from '../build3d';
import { houseToGlb } from '../exportGlb';
import { fitView, PlanCanvas, type Tool, type View } from '../editor/PlanCanvas';
import { FurniturePanel, MaterialsPanel, PropertiesPanel, QuantitiesPanel } from '../editor/Panels';
import { canRotate, canDuplicate, deleteElement, duplicateElement, rotateElement, selectionExists, setRoof } from '../model/elementOps';
import { addFloor, removeFloor, sortedFloors } from '../model/floorOps';
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from '../model/history';
import type { Selection } from '../model/types';
import { studioI18n } from '../i18n';

type Panel = 'materials' | 'furniture' | 'quantities' | 'properties';
const AUTOSAVE_MS = 800;
const TOOLS: readonly { id: Tool; icon: 'move' | 'wall' | 'room' | 'door' | 'window' }[] = [
  { id: 'select', icon: 'move' }, { id: 'wall', icon: 'wall' }, { id: 'room', icon: 'room' }, { id: 'door', icon: 'door' }, { id: 'window', icon: 'window' },
];

export function StudioEditor() {
  const { projectId } = useParams<'studioEditor'>();
  const t = useT(studioI18n);
  const tc = useT(common);
  const [initial, setInitial] = useState<{ name: string; house: HouseModel } | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    projectsRepo.findById(projectId).then(
      (p) => live && setInitial(p ? { name: p.name, house: p.house ?? createEmptyHouse(p.name) } : null),
      () => live && setInitial(null),
    );
    return () => { live = false; };
  }, [projectId]);
  if (initial === undefined) return <Screen title={t('title')}><p>{tc('state.loading')}</p></Screen>;
  if (initial === null) return <Screen title={t('title')}><EmptyState icon="warning" title={t('editor.notFound')} /></Screen>;
  return <Editor projectId={projectId} name={initial.name} initial={initial.house} />;
}

function Editor({ projectId, name, initial }: { projectId: string; name: string; initial: HouseModel }) {
  const t = useT(studioI18n);
  const [history, setHistory] = useState<History>(() => createHistory(initial));
  const house = history.present;
  const [floorId, setFloorId] = useState(() => sortedFloors(initial)[0]!.id);
  const [tool, setTool] = useState<Tool>('select');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [view, setView] = useState<View>(() => fitView(initial, sortedFloors(initial)[0]!.id));
  const [mode, setMode] = useState<'2d' | '3d'>('2d');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [exporting, setExporting] = useState(false);
  const quality = useGraphicsQuality();

  const apply = (next: HouseModel, key?: string) => setHistory((h) => commit(h, next, key ?? null));
  const onError = (code: string) => toast.error(t(`editor.errors.${code === 'wallTooShort' || code === 'noSpace' ? code : 'generic'}`));

  // Autosave (debounced) — never on the untouched initial model.
  useEffect(() => {
    if (house === initial) return;
    setSave('saving');
    const id = setTimeout(() => {
      const area = house.rooms.reduce((s, r) => s + polygonArea(r.polygon), 0);
      projectsRepo.update(projectId, { house, floorsCount: house.floors.length, totalArea: area > 0 ? Math.round(area * 10) / 10 : null })
        .then(() => setSave('saved'), () => setSave('error'));
    }, AUTOSAVE_MS);
    return () => clearTimeout(id);
  }, [house, initial, projectId]);

  // Drop a selection whose element was removed by undo/redo/delete.
  useEffect(() => { if (selection && !selectionExists(house, selection)) setSelection(null); }, [house, selection]);

  const floors = sortedFloors(house);
  if (!floors.some((f) => f.id === floorId)) setFloorId(floors[0]!.id);
  const center = { x: view.x + view.w / 2, y: view.y + view.w / 2 };
  const status = save === 'saving' ? t('editor.saving') : save === 'saved' ? t('editor.saved') : save === 'error' ? t('editor.saveError') : undefined;
  const hasWalls = house.walls.some((w) => w.floorId === floorId);

  const exportGlb = async () => {
    setExporting(true);
    try {
      if ((await shareFile(await houseToGlb(house, quality), `${name}.glb`, name)) === 'saved') toast.success(t('editor.exportSaved'));
    } catch {
      toast.error(t('editor.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const actions = (
    <>
      <IconButton icon="undo" label={t('editor.undo')} disabled={!canUndo(history)} onClick={() => setHistory(undo)} />
      <IconButton icon="redo" label={t('editor.redo')} disabled={!canRedo(history)} onClick={() => setHistory(redo)} />
    </>
  );
  return (
    <Screen title={name} subtitle={status} actions={actions}>
      <div className="stack" style={{ height: '100%' }}>
        <div className="row row--between">
          <Segmented label={t('title')} size="sm" value={mode} onChange={setMode}
            options={[{ value: '2d', label: t('editor.view2d'), icon: 'plan' }, { value: '3d', label: t('editor.view3d'), icon: 'cube' }]} />
          <div className="row">
            <Select label={t('editor.floor', { n: '' })} value={floorId} onChange={(id) => { setFloorId(id); setSelection(null); }}
              options={floors.map((f) => ({ value: f.id, label: t('editor.floor', { n: f.level + 1 }) }))} />
            <IconButton icon="plus" label={t('editor.addFloor')} onClick={() => { const r = addFloor(house); apply(r.house); setFloorId(r.floorId); }} />
            {floors.length > 1 && <IconButton icon="minus" label={t('editor.removeFloor')} onClick={() => apply(removeFloor(house, floorId))} />}
            <IconButton icon="roof" label={t('editor.roof')} active={!!house.roof}
              onClick={() => apply(setRoof(house, house.roof ? null : { type: 'gable', pitchDeg: 30, overhang: 0.5, ridgeAxis: 'x', thickness: 0.2 }))} />
          </div>
        </div>
        {mode === '2d' && (
          <>
            <Segmented<Tool> label={t('editor.tools.select')} size="sm" block value={tool} onChange={setTool}
              options={TOOLS.map((x) => ({ value: x.id, label: t(`editor.tools.${x.id}`), icon: x.icon }))} />
            <p className="text-muted">{hasWalls ? t(`editor.hints.${tool}`) : t('editor.emptyPlan')}</p>
          </>
        )}
        <div style={{ position: 'relative', flex: 1, minHeight: 320, borderRadius: 'var(--r-lg)', overflow: 'hidden', border: '1px solid var(--c-border)' }}>
          {mode === '2d'
            ? <PlanCanvas house={house} floorId={floorId} tool={tool} selection={selection} view={view} onView={setView}
                onSelect={setSelection} onChange={apply} onError={onError} />
            : <Viewer3D house={house} />}
          {mode === '2d' && (
            <div style={{ position: 'absolute', right: 8, bottom: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <IconButton icon="zoomIn" variant="overlay" label={t('editor.zoomIn')} onClick={() => setView((v) => ({ x: v.x + v.w * 0.1, y: v.y + v.w * 0.1, w: v.w * 0.8 }))} />
              <IconButton icon="zoomOut" variant="overlay" label={t('editor.zoomOut')} onClick={() => setView((v) => ({ x: v.x - v.w * 0.125, y: v.y - v.w * 0.125, w: v.w * 1.25 }))} />
            </div>
          )}
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <IconButton icon="rotate" label={t('editor.rotate')} disabled={!canRotate(selection)} onClick={() => selection && apply(rotateElement(house, selection, Math.PI / 2))} />
          <IconButton icon="copy" label={t('editor.duplicate')} disabled={!canDuplicate(selection)}
            onClick={() => { const r = selection && duplicateElement(house, selection); if (r) { apply(r.house); setSelection(r.selection); } }} />
          <IconButton icon="trash" label={t('editor.delete')} disabled={!selection} onClick={() => { if (selection) { apply(deleteElement(house, selection)); setSelection(null); } }} />
          <IconButton icon="edit" label={t('editor.properties')} disabled={!selection} onClick={() => setPanel('properties')} />
          <IconButton icon="paint" label={t('editor.materials')} onClick={() => setPanel('materials')} />
          <IconButton icon="sofa" label={t('editor.furniture')} onClick={() => setPanel('furniture')} />
          <IconButton icon="chartBar" label={t('editor.quantities')} onClick={() => setPanel('quantities')} />
          <IconButton icon="download" label={t('editor.exportGlb')} disabled={exporting || !house.walls.length} onClick={() => void exportGlb()} />
        </div>
      </div>
      <Sheet open={panel !== null} onClose={() => setPanel(null)} title={panel ? t(`editor.${panel}`) : ''} height="auto">
        {panel === 'materials' && <MaterialsPanel house={house} selection={selection} onApply={(h) => apply(h)} />}
        {panel === 'furniture' && <FurniturePanel house={house} floorId={floorId} at={center}
          onAdd={(h, sel) => { apply(h); setSelection(sel); setPanel(null); setMode('2d'); setTool('select'); }} />}
        {panel === 'quantities' && <QuantitiesPanel house={house} projectId={projectId} />}
        {panel === 'properties' && <PropertiesPanel key={selection?.id} house={house} selection={selection} onApply={(h) => { apply(h); setPanel(null); }} onError={onError} />}
      </Sheet>
    </Screen>
  );
}

const REMOUNT_MS = 250;

function Viewer3D({ house }: { house: HouseModel }) {
  const ref = useRef<HTMLDivElement>(null);
  const quality = useGraphicsQuality();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let dispose: (() => void) | null = null;
    const id = setTimeout(() => {
      if (!ref.current) return;
      try { dispose = mountHouseViewer(ref.current, house, { quality, interactive: true }); setReady(true); } catch { setReady(true); }
    }, REMOUNT_MS);
    return () => { clearTimeout(id); dispose?.(); };
  }, [house, quality]);
  return (
    <div ref={ref} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      {!ready && <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><Spinner /></div>}
    </div>
  );
}
