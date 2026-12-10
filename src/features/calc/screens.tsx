import { useMemo, useState } from 'react';
import { calculationsRepo, useLiveQuery, type Calculation } from '../../core/db';
import { formatMoney, formatNumber, formatDate } from '../../core/format';
import { common, useT } from '../../core/i18n';
import type { IconName } from '../../core/icons';
import { navigate, useParams, useQuery } from '../../core/router';
import { shareText } from '../../core/share';
import {
  Button, Card, Disclaimer, EmptyState, IconButton, ListGroup, ListItem, NumberField, Screen, SearchField, Tabs, confirmDialog, toast,
} from '../../core/ui';
import { addToEstimate } from '../estimate/api';
import { CALCULATORS, findCalculator, parseInputs, runCalculator, type CalcDef, type CategoryKey, type Out, type UnitSym } from './calculators';
import { calcI18n } from './i18n';

const CATEGORIES: readonly CategoryKey[] = ['walls', 'mixes', 'finish', 'roof', 'geometry', 'money', 'units'];
/** Units that have a translated label in common.unit. */
const COMMON_UNIT: Partial<Record<UnitSym, string>> = {
  m: 'm', 'm²': 'm2', 'm³': 'm3', mm: 'mm', cm: 'cm', ft: 'ft', in: 'in', kg: 'kg', t: 't', L: 'l', km: 'km',
  pcs: 'pcs', bag: 'pack', roll: 'roll', sheet: 'sheet', sotix: 'sotix',
};
const iconOf = (id: string): IconName => {
  const map: Record<string, IconName> = { plasterCement: 'plaster', gasBlock: 'block', foamBlock: 'block', cinderBlock: 'block', roofing: 'roof', wallArea: 'wall', floorArea: 'floor', ceilingArea: 'ceiling', roomVolume: 'volume', landArea: 'land', squareMeter: 'area', cubicMeter: 'volume', materialCost: 'price', labor: 'worker', transport: 'truck', converter: 'convert' };
  return map[id] ?? (id as IconName);
};

function useUnit() {
  const tc = useT(common);
  return (u: UnitSym) => (COMMON_UNIT[u] ? tc(`unit.${COMMON_UNIT[u]}` as never) : u);
}

function formatOut(o: Out, unit: (u: UnitSym) => string): string {
  return o.unit === 'UZS' ? formatMoney(o.value) : `${formatNumber(o.value, 2)} ${unit(o.unit)}`;
}

export function CalcHub() {
  const t = useT(calcI18n);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryKey | 'all'>('all');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CALCULATORS.filter((c) => (cat === 'all' || c.category === cat) && (!s || t(`names.${c.id}` as never).toLowerCase().includes(s)));
  }, [q, cat, t]);
  return (
    <Screen title={t('title')} back={false} large actions={<IconButton icon="save" label={t('saved')} onClick={() => navigate('savedCalculations')} />}>
      <div className="stack">
        <SearchField value={q} onChange={setQ} placeholder={t('search')} label={t('search')} />
        <Tabs label={t('title')} value={cat} onChange={setCat}
          options={[{ value: 'all', label: '∗' }, ...CATEGORIES.map((c) => ({ value: c, label: t(`categories.${c}` as never) }))]} />
        {list.length === 0 ? <EmptyState icon="search" title={t('noResults')} /> : (
          <ListGroup>
            {list.map((c) => <ListItem key={c.id} icon={iconOf(c.id)} title={t(`names.${c.id}` as never)} subtitle={t(`categories.${c.category}` as never)} chevron onPress={() => navigate('calcDetail', { id: c.id })} />)}
          </ListGroup>
        )}
      </div>
    </Screen>
  );
}

function NotFound() {
  const tc = useT(common);
  return <Screen title={tc('error.notFound')}><EmptyState icon="warning" title={tc('error.notFound')} /></Screen>;
}

export function CalcDetail() {
  const { id } = useParams<'calcDetail'>();
  const def = findCalculator(id);
  return def ? <CalcForm def={def} /> : <NotFound />;
}

function CalcForm({ def }: { def: CalcDef }) {
  const t = useT(calcI18n);
  const unit = useUnit();
  const query = useQuery();
  const [raw, setRaw] = useState<Record<string, string>>(() => Object.fromEntries(def.inputs.map((f) => [f.id, query[f.id] ?? String(f.def)])));
  const [invalid, setInvalid] = useState<string[]>([]);
  const submit = () => {
    const parsed = parseInputs(def, raw);
    if (!parsed.ok) { setInvalid(parsed.invalid); return; }
    navigate('calcResult', { id: def.id }, { query: raw });
  };
  return (
    <Screen title={t(`names.${def.id}` as never)} footer={<Button block onClick={submit}>{t('calculate')}</Button>}>
      <div className="stack">
        {def.inputs.map((f) => (
          <NumberField key={f.id} label={t(`fields.${f.id}` as never)} unit={unit(f.unit)} value={raw[f.id] ?? ''}
            error={invalid.includes(f.id) ? t('invalid') : undefined}
            onChange={(v) => { setRaw((r) => ({ ...r, [f.id]: v })); setInvalid((x) => x.filter((i) => i !== f.id)); }} />
        ))}
        <Card tone="soft"><strong>{t('formula')}</strong><p>{def.formula}</p></Card>
      </div>
    </Screen>
  );
}

export function CalcResult() {
  const { id } = useParams<'calcResult'>();
  const def = findCalculator(id);
  return def ? <ResultView def={def} /> : <NotFound />;
}

function ResultView({ def }: { def: CalcDef }) {
  const t = useT(calcI18n);
  const unit = useUnit();
  const query = useQuery();
  const [busy, setBusy] = useState(false);
  const parsed = parseInputs(def, query);
  const outs = parsed.ok ? runCalculator(def, parsed.values) : null;
  const name = t(`names.${def.id}` as never);
  if (!parsed.ok || !outs) {
    return <Screen title={name}><EmptyState icon="warning" title={t('noValue')} action={<Button onClick={() => navigate('calcDetail', { id: def.id }, { query, replace: true })}>{t('recalculate')}</Button>} /></Screen>;
  }
  const values = parsed.values;
  const text = `${name}\n${outs.map((o) => `${t(`out.${o.key}` as never)}: ${formatOut(o, unit)}`).join('\n')}\n${t('formula')}: ${def.formula}`;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); } catch { toast.error(t('invalid')); } finally { setBusy(false); }
  };
  const save = () => run(() => calculationsRepo.create({
    projectId: null, calculatorId: def.id, title: name, inputs: values,
    result: Object.fromEntries(outs.map((o) => [o.key, o.value])),
  }), t('savedOk'));
  const main = def.estimate ? outs.find((o) => o.key === def.estimate) : undefined;
  const toEstimate = main && (() => run(() => addToEstimate(null, [{
    category: 'material', name, quantity: Math.round(main.value * 100) / 100, unit: unit(main.unit), unitPrice: null,
    source: { kind: 'calculation' },
  }]), t('addedEstimate')));
  return (
    <Screen title={t('result')} subtitle={name}>
      <div className="stack">
        {outs.map((o, i) => (
          <Card key={o.key} tone={i === outs.length - 1 ? 'primary' : 'default'}>
            <p className="text-muted">{t(`out.${o.key}` as never)}</p>
            <h2>{formatOut(o, unit)}</h2>
          </Card>
        ))}
        <Card tone="soft"><strong>{t('formula')}</strong><p>{def.formula}</p></Card>
        <ListGroup title={t('parameters')}>
          {def.inputs.map((f) => <ListItem key={f.id} title={t(`fields.${f.id}` as never)} trailing={`${formatNumber(values[f.id], 3)} ${unit(f.unit)}`} />)}
        </ListGroup>
        <Disclaimer kind="engineering" />
        <Button block icon="save" loading={busy} onClick={() => void save()}>{t('save')}</Button>
        {toEstimate && <Button block variant="secondary" icon="estimate" disabled={busy} onClick={() => void toEstimate()}>{t('addEstimate')}</Button>}
        <Button block variant="outline" icon="share" onClick={() => void shareText(text, name)}>{t('share')}</Button>
        <Button block variant="ghost" icon="refresh" onClick={() => navigate('calcDetail', { id: def.id }, { query })}>{t('recalculate')}</Button>
      </div>
    </Screen>
  );
}

export function SavedCalculations() {
  const t = useT(calcI18n);
  const tc = useT(common);
  const { data } = useLiveQuery(() => calculationsRepo.findAll(), [calculationsRepo]);
  const remove = async (c: Calculation) => {
    if (await confirmDialog({ title: tc('confirmDelete.title'), message: tc('confirmDelete.message', { name: c.title }), tone: 'danger', confirmLabel: tc('action.delete') })) {
      await calculationsRepo.delete(c.id);
      toast.success(tc('state.deleted'));
    }
  };
  const open = (c: Calculation) => {
    if (!findCalculator(c.calculatorId)) return;
    const query = Object.fromEntries(Object.entries(c.inputs).map(([k, v]) => [k, String(v ?? '')]));
    navigate('calcResult', { id: c.calculatorId }, { query });
  };
  return (
    <Screen title={t('saved')}>
      {!data ? <p>{tc('state.loading')}</p> : data.length === 0 ? <EmptyState icon="save" title={t('savedEmpty')} description={t('savedEmptyBody')} /> : (
        <ListGroup>
          {data.map((c) => (
            <ListItem key={c.id} icon={iconOf(c.calculatorId)} title={c.title} subtitle={formatDate(c.createdAt)} onPress={() => open(c)}
              trailing={<IconButton icon="trash" label={tc('action.delete')} onClick={(e) => { e.stopPropagation(); void remove(c); }} />} />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}
