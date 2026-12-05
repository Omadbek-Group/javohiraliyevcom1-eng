import { useState } from 'react';
import { materialsRepo, useLiveQuery, type Material, type MaterialCategory } from '../../core/db';
import { useFormat } from '../../core/format';
import { common, useT } from '../../core/i18n';
import { goBack, navigate, useParams } from '../../core/router';
import { Badge, Button, Card, Chip, confirmDialog, EmptyState, IconButton, ListGroup, ListItem, Notice, NumberField, PageSkeleton, Screen, SearchField, Select, Sheet, Switch, TextField, toast } from '../../core/ui';
import { parseDecimal } from '../../core/validation';
import { createMaterial, deleteMaterial, searchMaterials, updateMaterial, validateMaterialInput, type MaterialInput } from './api';
import { MATERIAL_TYPES } from './catalog';
import { materialsI18n } from './i18n';

const CATEGORIES: readonly MaterialCategory[] = ['brick', 'block', 'concrete', 'cement', 'sand', 'gravel', 'rebar', 'tile', 'laminate', 'parquet', 'linoleum', 'paint', 'wallpaper', 'drywall', 'plaster', 'putty', 'roofing', 'insulation', 'wood', 'metal', 'glass', 'plumbing', 'electrical', 'other'];
const MAX_COMPARE = 3;
const NEW_ID = 'new';
/** i18n leaf key per category ("other" would be read as a plural form by the i18n engine). */
const catKey = (c: MaterialCategory) => `cat.${c === 'other' ? 'misc' : c}` as const;

/** Cheapest priced material id among those of the same unit, or null when prices are missing/mixed units. */
export function cheapestId(items: readonly Material[]): string | null {
  const priced = items.filter((m) => m.price !== null);
  if (priced.length < 2 || new Set(priced.map((m) => m.unit)).size > 1) return null;
  return priced.reduce((a, b) => (b.price! < a.price! ? b : a)).id;
}

export function MaterialsList() {
  const t = useT(materialsI18n);
  const tc = useT(common);
  const f = useFormat();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<MaterialCategory | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const { data, loading } = useLiveQuery(() => searchMaterials(q, cat ?? undefined), [materialsRepo], [q, cat]);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < MAX_COMPARE ? [...s, id] : s));
  const compared = (data ?? []).filter((m) => selected.includes(m.id));
  const best = cheapestId(compared);

  return (
    <Screen title={t('title')} actions={<IconButton icon="plus" label={t('add')} onClick={() => navigate('materialDetail', { id: NEW_ID })} />}>
      <div className="stack">
        <Notice icon="info">{t('banner')}</Notice>
        <SearchField value={q} onChange={setQ} placeholder={t('search')} />
        <Select label={t('f.category')} value={cat ?? ''} onChange={(v) => setCat(v || null)} options={[{ value: '' as const, label: t('all') }, ...CATEGORIES.map((c) => ({ value: c, label: t(catKey(c)) }))]} />
        {loading ? (
          <PageSkeleton />
        ) : !data?.length ? (
          <EmptyState icon="materials" title={t('empty')} description={t('emptyHint')} action={<Button icon="plus" onClick={() => navigate('materialDetail', { id: NEW_ID })}>{t('add')}</Button>} />
        ) : (
          <>
            <p className="text-caption text-muted">{t('compareHint')}</p>
            <ListGroup>
              {data.map((m) => (
                <ListItem
                  key={m.id}
                  icon="materials"
                  title={m.name}
                  subtitle={[t(catKey(m.category)), m.size, m.seller].filter(Boolean).join(' · ')}
                  leading={<Switch checked={selected.includes(m.id)} onChange={() => toggle(m.id)} label={t('select')} />}
                  trailing={m.price === null ? t('noPrice') : `${f.money(m.price)} / ${m.unit}`}
                  onPress={() => navigate('materialDetail', { id: m.id })}
                />
              ))}
            </ListGroup>
          </>
        )}
        {selected.length >= 2 && <Button block icon="chartBar" onClick={() => setComparing(true)}>{t('compare', { n: selected.length })}</Button>}
      </div>
      <Sheet open={comparing} onClose={() => setComparing(false)} title={t('compareTitle')}>
        <div className="stack">
          {compared.map((m) => (
            <Card key={m.id} tone={m.id === best ? 'primary' : 'default'}>
              <div className="row row--between">
                <p className="text-subtitle">{m.name}</p>
                {m.id === best && <Badge tone="success">{t('cheapest')}</Badge>}
              </div>
              <p className="text-title">{m.price === null ? t('noPrice') : `${f.money(m.price)} / ${m.unit}`}</p>
              <p className="text-caption text-muted">{[m.manufacturer, m.seller, m.priceUpdatedAt ? t('priceDate', { date: f.date(m.priceUpdatedAt, 'short') }) : null].filter(Boolean).join(' · ')}</p>
            </Card>
          ))}
          <Button variant="ghost" onClick={() => setSelected([])}>{tc('action.clear')}</Button>
        </div>
      </Sheet>
    </Screen>
  );
}

type Draft = Omit<MaterialInput, 'price'> & { price: string };
const toDraft = (m?: Material): Draft => ({ name: m?.name ?? '', category: m?.category ?? 'brick', unit: m?.unit ?? '', price: m?.price == null ? '' : String(m.price), size: m?.size ?? '', manufacturer: m?.manufacturer ?? '', seller: m?.seller ?? '', notes: m?.notes ?? '', photoMediaId: m?.photoMediaId ?? null });

function MaterialForm({ initial }: { initial?: Material }) {
  const t = useT(materialsI18n);
  const tc = useT(common);
  const [d, setD] = useState<Draft>(() => toDraft(initial));
  const [busy, setBusy] = useState(false);
  const price = d.price.trim() ? parseDecimal(d.price) : null;
  const input: MaterialInput = { ...d, price: d.price.trim() && price === null ? Number.NaN : price };
  const error = validateMaterialInput(input);
  const set = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const sizes = MATERIAL_TYPES.filter((m) => m.category === d.category).flatMap((m) => m.sizes);

  const submit = async () => {
    if (error) return;
    setBusy(true);
    try {
      if (initial) await updateMaterial(initial.id, input);
      else await createMaterial(input);
      toast.success(tc('state.saved'));
      goBack();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!initial || !(await confirmDialog({ title: t('deleteTitle'), message: initial.name, tone: 'danger', confirmLabel: tc('action.delete') }))) return;
    await deleteMaterial(initial.id);
    goBack();
  };

  return (
    <Screen title={initial ? t('edit') : t('add')} actions={initial && <IconButton icon="trash" label={tc('action.delete')} onClick={() => void remove()} />}>
      <div className="stack">
        <TextField label={t('f.name')} value={d.name} onChange={set('name')} required maxLength={120} />
        <Select label={t('f.category')} value={d.category} onChange={set('category')} options={CATEGORIES.map((c) => ({ value: c, label: t(catKey(c)) }))} />
        <div className="grid-2">
          <TextField label={t('f.unit')} value={d.unit} onChange={set('unit')} required maxLength={20} />
          <NumberField label={t('f.price')} value={d.price} onChange={set('price')} error={error === 'invalidPrice' ? t('err.invalidPrice') : undefined} />
        </div>
        <TextField label={t('f.size')} value={d.size ?? ''} onChange={set('size')} maxLength={60} />
        {sizes.length > 0 && (
          <div className="row row--wrap">
            {sizes.map((s) => <Chip key={s} label={s} selected={d.size === s} onPress={() => set('size')(s)} />)}
          </div>
        )}
        <TextField label={t('f.manufacturer')} value={d.manufacturer ?? ''} onChange={set('manufacturer')} maxLength={120} />
        <TextField label={t('f.seller')} value={d.seller ?? ''} onChange={set('seller')} maxLength={120} />
        <TextField label={t('f.notes')} value={d.notes ?? ''} onChange={set('notes')} multiline maxLength={1000} />
        {error === 'nameAndUnitRequired' && (d.name || d.unit) ? <p className="text-small text-danger">{t('err.nameAndUnitRequired')}</p> : null}
        <Button block icon="save" loading={busy} disabled={Boolean(error)} onClick={() => void submit()}>{tc('action.save')}</Button>
      </div>
    </Screen>
  );
}

export function MaterialDetail() {
  const t = useT(materialsI18n);
  const { id } = useParams<'materialDetail'>();
  const { data, loading } = useLiveQuery(() => (id === NEW_ID ? Promise.resolve(null) : materialsRepo.findById(id)), [], [id]);
  if (id === NEW_ID) return <MaterialForm />;
  if (loading) return <Screen title={t('title')}><PageSkeleton /></Screen>;
  if (!data) return <Screen title={t('title')}><EmptyState icon="materials" title={t('notFound')} /></Screen>;
  return <MaterialForm key={data.id} initial={data} />;
}
