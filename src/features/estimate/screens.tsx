import { useState } from 'react';
import { useLiveQuery, estimatesRepo, type EstimateItem } from '../../core/db';
import { useT } from '../../core/i18n';
import { navigate, useParams } from '../../core/router';
import { Button, Card, confirmDialog, EmptyState, ListGroup, ListItem, NumberField, Screen, toast } from '../../core/ui';
import { safeFileName } from '../../core/files';
import { shareFile } from '../../core/share';
import { useFormat } from '../../core/format';
import { parseDecimal } from '../../core/validation';
import { estimateI18n } from './i18n';
import { refreshEstimatePrices, removeEstimateItem, updateEstimateItem, type EstimateItemPatch } from './api';
import { estimatePdf, estimateSpent, estimateTotal, estimateXlsx, unitLabel } from './exports';

const toRaw = (n: number | null): string => (n === null ? '' : String(n));

export function EstimatesScreen() {
  const t = useT(estimateI18n);
  const fmt = useFormat();
  const { data } = useLiveQuery(() => estimatesRepo.findAll(), [estimatesRepo]);
  return (
    <Screen title={t('title')}>
      {data && data.length === 0 && (
        <EmptyState
          icon="estimate"
          title={t('empty')}
          description={t('emptyHint')}
          action={<Button icon="calculator" onClick={() => navigate('calcHub')}>{t('openCalc')}</Button>}
        />
      )}
      {data && data.length > 0 && (
        <ListGroup>
          {data.map((e) => (
            <ListItem key={e.id} icon="estimate" title={e.title} subtitle={`${t('total')}: ${fmt.money(estimateTotal(e))}`} chevron onPress={() => navigate('estimateDetail', { id: e.id })} />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

/** One line of the estimate: price and spent are edited in place and saved on blur. */
function EstimateItemCard({ estimateId, item }: { estimateId: string; item: EstimateItem }) {
  const t = useT(estimateI18n);
  const fmt = useFormat();
  const [price, setPrice] = useState(toRaw(item.unitPrice));
  const [spent, setSpent] = useState(toRaw(item.spent));
  const [error, setError] = useState<{ price?: string; spent?: string }>({});

  const save = async (patch: EstimateItemPatch, field: 'price' | 'spent') => {
    try {
      await updateEstimateItem(estimateId, item.id, patch);
      setError((cur) => ({ ...cur, [field]: undefined }));
    } catch {
      setError((cur) => ({ ...cur, [field]: t('invalidMoney') }));
    }
  };

  const savePrice = () => {
    const n = price.trim() === '' ? null : parseDecimal(price);
    if (price.trim() !== '' && n === null) return setError((cur) => ({ ...cur, price: t('invalidMoney') }));
    if (n !== item.unitPrice) void save({ unitPrice: n }, 'price');
  };

  const saveSpent = () => {
    const n = spent.trim() === '' ? 0 : parseDecimal(spent);
    if (n === null) return setError((cur) => ({ ...cur, spent: t('invalidMoney') }));
    if (n !== item.spent) void save({ spent: n }, 'spent');
  };

  const remove = async () => {
    const ok = await confirmDialog({ title: t('removeConfirm'), message: item.name, tone: 'danger', confirmLabel: t('remove') });
    if (ok) await removeEstimateItem(estimateId, item.id);
  };

  const lineTotal = item.unitPrice === null ? null : item.quantity * item.unitPrice;
  return (
    <Card>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{item.name}</strong>
        <Button variant="ghost" icon="trash" aria-label={t('remove')} onClick={() => void remove()} />
      </div>
      <p>{fmt.number(item.quantity)} {unitLabel(item.unit)} · {lineTotal === null ? t('noPrice') : `${t('total')}: ${fmt.money(lineTotal)}`}</p>
      <div className="row">
        <NumberField label={t('unitPrice')} value={price} onChange={setPrice} onBlur={savePrice} unit="UZS" error={error.price} />
        <NumberField label={t('spent')} value={spent} onChange={setSpent} onBlur={saveSpent} unit="UZS" error={error.spent} />
      </div>
    </Card>
  );
}

export function EstimateDetailScreen() {
  const t = useT(estimateI18n);
  const fmt = useFormat();
  const { id } = useParams<'estimateDetail'>();
  const { data: e, loading } = useLiveQuery(() => estimatesRepo.findById(id), [estimatesRepo], [id]);
  const exportFile = async (make: Promise<Blob>, name: string) => {
    try {
      await shareFile(await make, safeFileName(name), e?.title);
    } catch {
      toast.error(t('exportFailed'));
    }
  };
  const refreshPrices = async () => {
    try {
      await refreshEstimatePrices(id);
      toast.success(t('pricesUpdated'));
    } catch {
      toast.error(t('exportFailed'));
    }
  };
  const hasCatalogLinks = Boolean(e?.items.some((i) => i.materialId));
  return (
    <Screen title={e?.title ?? t('title')}>
      {!loading && !e && <EmptyState icon="estimate" title={t('empty')} />}
      {e && (
        <div className="stack">
          <Card>
            <p>{t('total')}: {fmt.money(estimateTotal(e))}</p>
            <p>{t('spent')}: {fmt.money(estimateSpent(e))}</p>
          </Card>
          <div className="row">
            <Button variant="secondary" icon="pdf" onClick={() => exportFile(estimatePdf(e), `${e.title}.pdf`)}>{t('pdf')}</Button>
            <Button variant="secondary" icon="excel" onClick={() => exportFile(estimateXlsx(e), `${e.title}.xlsx`)}>{t('excel')}</Button>
          </div>
          {hasCatalogLinks && <Button variant="outline" icon="refresh" onClick={() => void refreshPrices()}>{t('refreshPrices')}</Button>}
          {e.items.length === 0 && <EmptyState compact icon="estimate" title={t('empty')} description={t('emptyHint')} />}
          {e.items.map((i) => <EstimateItemCard key={i.id} estimateId={e.id} item={i} />)}
        </div>
      )}
    </Screen>
  );
}
