import { useEffect, useState } from 'react';
import { measurementsRepo, useLiveQuery, type Measurement } from '../../core/db';
import { useFormat } from '../../core/format';
import { uid } from '../../core/geometry';
import { common, useT } from '../../core/i18n';
import { getMeasureAvailability, installArCore, startNativeMeasure, type MeasureAvailability, type MeasureMode, type NativeMeasureResult } from '../../core/native';
import { navigate } from '../../core/router';
import { useSettings } from '../../core/settings';
import { Button, Card, confirmDialog, Disclaimer, EmptyState, IconButton, ListGroup, ListItem, Notice, NumberField, PageSkeleton, Screen, Segmented, TextField, toast } from '../../core/ui';
import { parseDecimal } from '../../core/validation';
import { measureI18n } from './i18n';
import { arValues, MANUAL_FIELDS, MANUAL_KINDS, manualValues, type ManualKind } from './values';

const AR_MODES: readonly MeasureMode[] = ['distance', 'polyline', 'area', 'height', 'room'];
const CM_PER_M = 100;

/** Readable summary of stored values, e.g. "4.2 m · 12.6 m²". Metric only (stored SI). */
function useSummary() {
  const f = useFormat();
  return (v: Measurement['values']) =>
    [
      v.lengthM !== undefined && `${f.number(v.lengthM)} m`,
      v.widthM !== undefined && `${f.number(v.widthM)} m`,
      v.heightM !== undefined && `↕ ${f.number(v.heightM)} m`,
      v.areaM2 !== undefined && `${f.number(v.areaM2)} m²`,
      v.volumeM3 !== undefined && `${f.number(v.volumeM3)} m³`,
    ]
      .filter(Boolean)
      .join(' · ');
}

async function save(m: Omit<Measurement, 'id' | 'createdAt' | 'updatedAt'>, savedMsg: string): Promise<boolean> {
  try {
    await measurementsRepo.create({ ...m, id: uid('measure') });
    toast.success(savedMsg);
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
    return false;
  }
}

export function MeasureHub() {
  const t = useT(measureI18n);
  const tc = useT(common);
  const summary = useSummary();
  const units = useSettings((s) => s.units);
  const [avail, setAvail] = useState<MeasureAvailability | null>(null);
  const [result, setResult] = useState<NativeMeasureResult | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    void getMeasureAvailability().then(setAvail);
  }, []);

  const run = async (mode: MeasureMode) => {
    try {
      const r = await startNativeMeasure(mode, units);
      if (r) setResult(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    }
  };
  const install = async () => {
    try {
      await installArCore();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    } finally {
      setAvail(await getMeasureAvailability());
    }
  };
  const saveResult = async () => {
    if (!result) return;
    const { kind, values } = arValues(result);
    const ok = await save({ projectId: null, name: name.trim() || t('defaultName'), kind, method: 'ar', values, accuracyM: result.accuracyM }, tc('state.saved'));
    if (ok) {
      setResult(null);
      setName('');
    }
  };

  const listButton = <IconButton icon="list" label={t('list')} onClick={() => navigate('measurements')} />;
  if (!avail) return <Screen title={t('title')} actions={listButton}><PageSkeleton /></Screen>;
  return (
    <Screen title={t('title')} actions={listButton}>
      <div className="stack">
        {result ? (
          <Card>
            <div className="stack stack--sm">
              <p className="text-subtitle">{t('result')}: {t(`mode.${result.mode}`)}</p>
              <p className="text-title">{summary(arValues(result).values)}</p>
              {result.accuracyM !== null && <p className="text-muted">{t('accuracy', { value: Math.round(result.accuracyM * CM_PER_M) })}</p>}
              <TextField label={t('name')} value={name} onChange={setName} placeholder={t('defaultName')} maxLength={80} />
              <div className="row">
                <Button icon="save" onClick={() => void saveResult()}>{t('save')}</Button>
                <Button variant="ghost" onClick={() => setResult(null)}>{tc('action.cancel')}</Button>
              </div>
            </div>
          </Card>
        ) : avail.available ? (
          <>
            <Notice tone="success">{t('arReady')}</Notice>
            <ListGroup>
              {AR_MODES.map((m) => (
                <ListItem key={m} icon={m === 'area' || m === 'room' ? 'area' : 'ruler'} title={t(`mode.${m}`)} chevron onPress={() => void run(m)} />
              ))}
            </ListGroup>
          </>
        ) : avail.ar === 'needs_install' || avail.ar === 'unknown' ? (
          // unknown = Play couldn't answer yet; the install prompt gives a definitive yes/no
          <Notice tone="warning" action={<Button size="sm" onClick={() => void install()}>{t('install')}</Button>}>{t('arInstall')}</Notice>
        ) : (
          <>
            <Notice tone="warning">{t('arUnavailable')}{avail.reason ? ` [${avail.reason}]` : ''}</Notice>
            <Button icon="bolt" block onClick={() => navigate('scanQuick')}>{t('quickScan')}</Button>
          </>
        )}
        <Button variant="outline" icon="edit" block onClick={() => navigate('measureManual')}>{t('manual')}</Button>
        <Disclaimer kind="measurement" />
      </div>
    </Screen>
  );
}

export function MeasureManual() {
  const t = useT(measureI18n);
  const tc = useT(common);
  const summary = useSummary();
  const [kind, setKind] = useState<ManualKind>('room');
  const [raw, setRaw] = useState({ length: '', width: '', height: '' });
  const [name, setName] = useState('');
  const values = manualValues(kind, { length: parseDecimal(raw.length), width: parseDecimal(raw.width), height: parseDecimal(raw.height) });
  const label = { length: t('length'), width: t('width'), height: t('heightField') };

  const submit = async () => {
    if (!values) return;
    if (await save({ projectId: null, name: name.trim() || t('defaultName'), kind, method: 'manual', values, accuracyM: null }, tc('state.saved'))) navigate('measurements', {}, { replace: true });
  };

  return (
    <Screen title={t('manual')}>
      <div className="stack">
        <Segmented block label={t('result')} value={kind} onChange={setKind} options={MANUAL_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} />
        {MANUAL_FIELDS[kind].map((k) => (
          <NumberField key={k} label={label[k]} unit="m" value={raw[k]} onChange={(v) => setRaw((r) => ({ ...r, [k]: v }))} />
        ))}
        {values && <Card><p className="text-title">{summary(values)}</p></Card>}
        <TextField label={t('name')} value={name} onChange={setName} placeholder={t('defaultName')} maxLength={80} />
        <Button block icon="save" disabled={!values} onClick={() => void submit()}>{t('save')}</Button>
      </div>
    </Screen>
  );
}

export function Measurements() {
  const t = useT(measureI18n);
  const tc = useT(common);
  const f = useFormat();
  const summary = useSummary();
  const { data, loading } = useLiveQuery(() => measurementsRepo.findAll(), [measurementsRepo]);

  const remove = async (m: Measurement) => {
    if (!(await confirmDialog({ title: t('deleteTitle'), message: m.name, tone: 'danger', confirmLabel: tc('action.delete') }))) return;
    await measurementsRepo.delete(m.id);
  };

  const add = <IconButton icon="plus" label={tc('action.add')} onClick={() => navigate('measure')} />;
  if (loading) return <Screen title={t('list')}><PageSkeleton /></Screen>;
  const items = [...(data ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <Screen title={t('list')} actions={add}>
      {items.length === 0 ? (
        <EmptyState icon="ruler" title={t('empty')} description={t('emptyHint')} action={<Button onClick={() => navigate('measure')}>{t('title')}</Button>} />
      ) : (
        <ListGroup>
          {items.map((m) => (
            <ListItem
              key={m.id}
              icon="ruler"
              title={m.name}
              subtitle={`${t(`kind.${m.kind}`)} · ${t(`method.${m.method}`)} · ${f.date(m.createdAt, 'short')} — ${summary(m.values)}`}
              trailing={<IconButton icon="trash" label={tc('action.delete')} onClick={() => void remove(m)} />}
            />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}
