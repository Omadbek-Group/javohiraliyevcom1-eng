import { useLiveQuery, estimatesRepo } from '../../core/db';
import { useT } from '../../core/i18n';
import { navigate, useParams } from '../../core/router';
import { Button, Card, EmptyState, ListGroup, ListItem, Screen, toast } from '../../core/ui';
import { safeFileName } from '../../core/files';
import { shareFile } from '../../core/share';
import { estimateI18n } from './i18n';
import { estimatePdf, estimateSpent, estimateTotal, estimateXlsx } from './exports';

const money = (n: number) => `${n.toLocaleString()} UZS`;

export function EstimatesScreen() {
  const t = useT(estimateI18n);
  const { data } = useLiveQuery(() => estimatesRepo.findAll(), [estimatesRepo]);
  return (
    <Screen title={t('title')}>
      {data && data.length === 0 && <EmptyState icon="estimate" title={t('empty')} />}
      {data && data.length > 0 && (
        <ListGroup>
          {data.map((e) => (
            <ListItem key={e.id} icon="estimate" title={e.title} subtitle={`${t('total')}: ${money(estimateTotal(e))}`} chevron onPress={() => navigate('estimateDetail', { id: e.id })} />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

export function EstimateDetailScreen() {
  const t = useT(estimateI18n);
  const { id } = useParams<'estimateDetail'>();
  const { data: e, loading } = useLiveQuery(() => estimatesRepo.findById(id), [estimatesRepo], [id]);
  const exportFile = async (make: Promise<Blob>, name: string) => {
    try {
      await shareFile(await make, safeFileName(name), e?.title);
    } catch {
      toast.error(t('exportFailed'));
    }
  };
  return (
    <Screen title={e?.title ?? t('title')}>
      {!loading && !e && <EmptyState icon="estimate" title={t('empty')} />}
      {e && (
        <div className="stack">
          <Card>
            <p>{t('total')}: {money(estimateTotal(e))}</p>
            <p>{t('spent')}: {money(estimateSpent(e))}</p>
          </Card>
          <div className="row">
            <Button variant="secondary" icon="pdf" onClick={() => exportFile(estimatePdf(e), `${e.title}.pdf`)}>{t('pdf')}</Button>
            <Button variant="secondary" icon="excel" onClick={() => exportFile(estimateXlsx(e), `${e.title}.xlsx`)}>{t('excel')}</Button>
          </div>
          {e.items.map((i) => (
            <Card key={i.id}>
              <strong>{i.name}</strong>
              <p>{i.quantity} {i.unit} · {i.unitPrice === null ? t('noPrice') : money(i.unitPrice)}</p>
            </Card>
          ))}
        </div>
      )}
    </Screen>
  );
}
