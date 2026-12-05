import { useEffect, useMemo, useRef, useState } from 'react';
import { projectsRepo } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { useT } from '../../../core/i18n';
import { navigate } from '../../../core/router';
import { useGraphicsQuality, useSettings } from '../../../core/settings';
import { useStore } from '../../../core/store';
import { Badge, Button, Card, Chip, Disclaimer, EmptyState, ListGroup, ListItem, Notice, NumberField, Screen, SectionHeader, Segmented, Select, TextField, toast } from '../../../core/ui';
import { validationMessage } from '../../../core/validation';
import { aiErrorMessage, requestArchitect } from '../api';
import { aiI18n } from '../i18n';
import { AiGate, Waiting } from '../shared';
import { HOUSE_STYLES, MAX_DESCRIPTION, type Concept, type FloorPlan } from '../types';
import { EstimateSection } from './EstimateSection';
import { buildConceptHouse } from './house';
import { draftToRequest, type DraftErrors } from './request';
import { draftStore, loadArchitectResult, saveArchitectResult, type ArchitectDraft } from './store';

const EXAMPLES = ['architect.example1', 'architect.example2', 'architect.example3'] as const;

function ArchitectForm() {
  const t = useT(aiI18n);
  const f = useFormat();
  const lang = useSettings((s) => s.language);
  const d = useStore(draftStore);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [ctrl, setCtrl] = useState<AbortController | null>(null);
  const last = useMemo(loadArchitectResult, []);
  const set = <K extends keyof ArchitectDraft>(k: K) => (v: ArchitectDraft[K]) => draftStore.set({ [k]: v } as Partial<ArchitectDraft>);
  const tri = [{ value: 'any' as const, label: t('architect.any') }, { value: 'yes' as const, label: t('architect.yes') }, { value: 'no' as const, label: t('architect.no') }];

  const submit = async () => {
    const r = draftToRequest(d, lang);
    if (!r.ok) {
      setErrors(r.errors);
      toast.warning(t('architect.fixErrors'));
      return;
    }
    setErrors({});
    const c = new AbortController();
    setCtrl(c);
    try {
      const res = await requestArchitect(r.request, c.signal);
      if (!saveArchitectResult(r.request.description, res)) toast.warning(t('errors.storage'));
      navigate('aiArchitectResult');
    } catch (e) {
      if (!c.signal.aborted) toast.error(aiErrorMessage(e));
    } finally {
      setCtrl(null);
    }
  };

  if (ctrl) return <Waiting title={t('architect.generating')} hint={t('architect.generatingHint')} onCancel={() => ctrl.abort()} />;
  return (
    <div className="stack">
      <div>
        <p className="text-title">{t('architect.heroTitle')}</p>
        <p className="text-muted">{t('architect.heroBody')}</p>
      </div>
      {last && <ListItem icon="sparkles" title={t('architect.lastResult')} subtitle={t('architect.lastResultBody', { count: last.response.concepts.length, date: f.dateTime(last.savedAt) })} chevron onPress={() => navigate('aiArchitectResult')} />}
      <TextField label={t('architect.descriptionLabel')} value={d.description} onChange={set('description')} multiline rows={5} maxLength={MAX_DESCRIPTION} placeholder={t('architect.descriptionPlaceholder')} error={validationMessage(errors.description)} hint={`${d.description.length} / ${MAX_DESCRIPTION}`} />
      <SectionHeader title={t('architect.examplesTitle')} />
      <div className="row row--wrap">
        {EXAMPLES.map((k) => <Chip key={k} label={t(k).slice(0, 40) + '…'} onPress={() => set('description')(t(k))} />)}
      </div>
      <SectionHeader title={t('architect.hintsTitle')} />
      <div className="grid-2">
        <NumberField label={t('architect.area')} unit="m²" value={d.area} onChange={set('area')} error={validationMessage(errors.area)} />
        <NumberField label={t('architect.rooms')} integer value={d.rooms} onChange={set('rooms')} error={validationMessage(errors.rooms)} />
        <Select label={t('architect.floors')} value={d.floors} onChange={set('floors')} options={(['any', '1', '2', '3'] as const).map((v) => ({ value: v, label: v === 'any' ? t('architect.any') : v }))} />
        <Select label={t('architect.style')} value={d.style} onChange={set('style')} options={(['any', ...HOUSE_STYLES] as const).map((s) => ({ value: s, label: t(`architect.styles.${s}`) }))} />
        <Select label={t('architect.garage')} value={d.garage} onChange={set('garage')} options={tri} />
        <Select label={t('architect.balcony')} value={d.balcony} onChange={set('balcony')} options={tri} />
      </div>
      <NumberField label={t('architect.budget')} value={d.budget} onChange={set('budget')} error={validationMessage(errors.budget)} />
      <Segmented block label={t('architect.variants')} value={d.variants} onChange={set('variants')} options={[{ value: '2', label: '2' }, { value: '3', label: '3' }]} />
      <Notice icon="shield">{t('architect.privacy')}</Notice>
      <Button block icon="sparkles" onClick={() => void submit()}>{t('architect.submit')}</Button>
    </div>
  );
}

export function ArchitectScreen() {
  const t = useT(aiI18n);
  return (
    <Screen title={t('architect.title')}>
      <AiGate need="architect">
        <ArchitectForm />
      </AiGate>
    </Screen>
  );
}

/** Top-down plan of one floor; rooms are axis-aligned rectangles in meters. */
function PlanSvg({ floor }: { floor: FloorPlan }) {
  const pad = 0.5;
  return (
    <svg viewBox={`${-pad} ${-pad} ${floor.footprint_width + pad * 2} ${floor.footprint_depth + pad * 2}`} width="100%" role="img" aria-label={`${floor.footprint_width}×${floor.footprint_depth} m`} style={{ background: 'var(--c-canvas)', borderRadius: 12 }}>
      <rect x={0} y={0} width={floor.footprint_width} height={floor.footprint_depth} fill="none" stroke="var(--c-border-strong)" strokeWidth={0.15} />
      {floor.rooms.map((r, i) => (
        <g key={i}>
          <rect x={r.x} y={r.y} width={r.width} height={r.depth} fill="var(--c-primary-soft)" stroke="var(--c-primary)" strokeWidth={0.06} />
          <text x={r.x + r.width / 2} y={r.y + r.depth / 2} fontSize={Math.min(0.5, r.width / 6)} textAnchor="middle" dominantBaseline="middle" fill="currentColor">
            {r.name} · {Math.round(r.width * r.depth)} m²
          </text>
        </g>
      ))}
    </svg>
  );
}

function Viewer3d({ concept }: { concept: Concept }) {
  const t = useT(aiI18n);
  const quality = useGraphicsQuality();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    import('../../studio/build3d')
      .then(({ mountHouseViewer }) => {
        if (!cancelled) dispose = mountHouseViewer(el, buildConceptHouse(concept, (n) => t('result.floorName', { n: n + 1 })), { quality });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [concept, quality, t]);
  if (failed) return <Notice tone="warning">{t('result.viewerFailed')}</Notice>;
  return <div ref={ref} style={{ height: 320, borderRadius: 12, overflow: 'hidden', background: 'var(--c-canvas)' }} />;
}

export function ArchitectResultScreen() {
  const t = useT(aiI18n);
  const f = useFormat();
  const stored = useMemo(loadArchitectResult, []);
  const [index, setIndex] = useState('0');
  const [view, setView] = useState<'2d' | '3d'>('2d');
  const [floor, setFloor] = useState(0);
  const [busy, setBusy] = useState(false);

  if (!stored?.response.concepts.length)
    return (
      <Screen title={t('result.title')}>
        <EmptyState icon="sparkles" title={t('result.emptyTitle')} description={t('result.emptyBody')} action={<Button onClick={() => navigate('aiArchitect')}>{t('result.emptyAction')}</Button>} />
      </Screen>
    );
  const concepts = stored.response.concepts;
  const c = concepts[Math.min(Number(index), concepts.length - 1)]!;
  const area = c.floors.reduce((s, fl) => s + fl.rooms.reduce((a, r) => a + r.width * r.depth, 0), 0);
  const plan = c.floors[Math.min(floor, c.floors.length - 1)];
  const house = buildConceptHouse(c, (n) => t('result.floorName', { n: n + 1 }));

  const create = async () => {
    setBusy(true);
    try {
      const p = await projectsRepo.create({ name: c.title, type: 'house', status: 'planning', archived: false, totalArea: Math.round(area), floorsCount: c.floors.length, notes: `${c.summary}\n\n${stored.description}`, house });
      toast.success(t('result.created'));
      navigate('studioEditor', { projectId: p.id });
    } catch {
      toast.error(t('result.createFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('result.title')}>
      <div className="stack">
        {concepts.length > 1 && <Segmented block label={t('result.title')} value={index} onChange={(v) => { setIndex(v); setFloor(0); }} options={concepts.map((_, i) => ({ value: String(i), label: t('result.variant', { n: i + 1 }) }))} />}
        {stored.response.repaired && <Notice tone="info">{t('result.repaired')}</Notice>}
        <div>
          <p className="text-title">{c.title}</p>
          <p className="text-muted">{c.summary}</p>
        </div>
        <Segmented block label={t('result.viewLabel')} value={view} onChange={setView} options={[{ value: '2d', label: t('result.view2d') }, { value: '3d', label: t('result.view3d') }]} />
        {view === '2d' ? (
          <>
            {c.floors.length > 1 && (
              <div className="row">
                {c.floors.map((fl, i) => <Chip key={fl.level} label={t('result.floorName', { n: fl.level + 1 })} selected={i === floor} onPress={() => setFloor(i)} />)}
              </div>
            )}
            {plan && <PlanSvg floor={plan} />}
          </>
        ) : (
          <Viewer3d concept={c} />
        )}
        <ListGroup>
          <ListItem icon="area" title={t('result.area')} trailing={`${f.number(area, 0)} m²`} />
          <ListItem icon="layers" title={t('result.floors')} trailing={String(c.floors.length)} />
          <ListItem icon="room" title={t('result.rooms')} trailing={String(c.floors.reduce((s, fl) => s + fl.rooms.length, 0))} />
          <ListItem icon="roof" title={t('result.roof')} trailing={t(`result.roofTypes.${c.roof_type}`)} />
        </ListGroup>
        <SectionHeader title={t('result.exterior')} />
        <p className="text-body">{c.exterior_description}</p>
        {c.interior_notes.length > 0 && (
          <>
            <SectionHeader title={t('result.interior')} />
            <ul className="text-body">{c.interior_notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </>
        )}
        <SectionHeader title={t('result.palette')} />
        <div className="row row--wrap">
          {c.palette.map((p) => (
            <Badge key={p.hex + p.name}>
              <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, background: p.hex, marginInlineEnd: 6 }} />
              {p.name} · {p.usage}
            </Badge>
          ))}
        </div>
        <SectionHeader title={t('result.materials')} />
        <ListGroup>
          {c.materials.map((m, i) => <ListItem key={i} title={m.name} subtitle={`${t(`result.materialCategories.${m.category}`)}${m.note ? ` · ${m.note}` : ''}`} />)}
        </ListGroup>
        <EstimateSection house={house} />
        <Notice>{t('result.stairsNote')}</Notice>
        <Card>
          <p className="text-muted">{t('result.createHint')}</p>
          <Button block icon="cube" loading={busy} onClick={() => void create()}>{t('result.createProject')}</Button>
        </Card>
        <Button variant="outline" block onClick={() => navigate('aiArchitect')}>{t('result.newRequest')}</Button>
        <Disclaimer kind="ai" />
      </div>
    </Screen>
  );
}
