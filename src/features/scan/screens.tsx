import { useEffect, useState } from 'react';
import { useFormat } from '../../core/format';
import { polygonArea } from '../../core/geometry';
import { useLang, useT } from '../../core/i18n';
import type { RoomScanResult } from '../../core/model';
import { getMeasureAvailability, installArCore, startNativeMeasure, type MeasureAvailability, type NativeMeasureResult } from '../../core/native';
import { navigate } from '../../core/router';
import { useSettings } from '../../core/settings';
import { Button, Card, ListGroup, ListItem, Notice, PageSkeleton, Screen, toast } from '../../core/ui';
import { scanI18n } from './i18n';
import { AR_LABELS, roomFromLiveScan } from './live';
import { SaveScanActions } from './SaveScan';

const STEPS = ['floor', 'ceiling', 'openings', 'done'] as const;

function Result({ scan, room, onAgain }: { scan: NativeMeasureResult; room: RoomScanResult; onAgain: () => void }) {
  const t = useT(scanI18n);
  const f = useFormat();
  const count = (kind: 'door' | 'window') => String(room.openings.filter((o) => o.kind === kind).length);
  return (
    <div className="stack">
      <ListGroup title={t('result')}>
        <ListItem icon="area" title={t('area')} trailing={`${f.number(polygonArea(room.polygon), 2)} m²`} />
        <ListItem icon="ruler" title={t('height')} trailing={`${f.number(room.height ?? 0, 2)} m`} />
        <ListItem icon="wall" title={t('walls')} trailing={String(room.polygon.length)} />
        <ListItem icon="door" title={t('doors')} trailing={count('door')} />
        <ListItem icon="window" title={t('windows')} trailing={count('window')} />
        {scan.accuracyM !== null && <ListItem icon="checkCircle" title={t('accuracy')} trailing={`±${f.number(scan.accuracyM * 100, 0)} cm`} />}
      </ListGroup>
      <SaveScanActions getRoom={() => room} />
      <Button block variant="ghost" icon="refresh" onClick={onAgain}>{t('again')}</Button>
    </div>
  );
}

/** Live AR room scanner (ARCore phones only; others get an honest notice, never a fake scan). */
export function ScanHub() {
  const t = useT(scanI18n);
  const lang = useLang();
  const units = useSettings((s) => s.units);
  const [avail, setAvail] = useState<MeasureAvailability | null>(null);
  const [scan, setScan] = useState<{ raw: NativeMeasureResult; room: RoomScanResult } | null>(null);

  const check = () => void getMeasureAvailability().then(setAvail);
  useEffect(check, []);

  const start = async () => {
    const labels = Object.fromEntries(Object.entries(AR_LABELS).map(([k, v]) => [k, t(`ar.${v}` as 'ar.title')]));
    try {
      const raw = await startNativeMeasure('scan', units, { lang, labels });
      if (!raw) return;
      const room = roomFromLiveScan(raw);
      if (room) setScan({ raw, room });
      else toast.error(t('tooSmall'));
    } catch (e) {
      toast.error(t('failed', { code: (e as { code?: string })?.code ?? (e instanceof Error ? e.message : 'error') }));
    }
  };
  const install = async () => {
    try {
      await installArCore();
    } finally {
      check();
    }
  };

  let body;
  if (!avail) body = <PageSkeleton />;
  else if (scan) body = <Result scan={scan.raw} room={scan.room} onAgain={() => setScan(null)} />;
  else if (avail.ar === 'needs_install') {
    body = (
      <div className="stack">
        <Notice icon="info">{t('needsInstall')}</Notice>
        <Button block icon="download" onClick={() => void install()}>{t('install')}</Button>
      </div>
    );
  } else if (!avail.available) {
    body = (
      <div className="stack">
        <Notice tone="warning">{avail.reason === 'not_native' ? t('notNative') : t('unsupported', { reason: avail.reason ?? avail.ar })}</Notice>
        <Button block icon="edit" onClick={() => navigate('scanDims')}>{t('dims.open')}</Button>
        <Button block variant="outline" icon="video" onClick={() => navigate('scanVideo')}>{t('video.open')}</Button>
        <Button block variant="ghost" icon="cube" onClick={() => navigate('studioHub')}>{t('studio')}</Button>
      </div>
    );
  } else {
    body = (
      <div className="stack">
        <p className="text-body">{t('intro')}</p>
        <Card>
          <ol className="stack stack--sm text-body" style={{ margin: 0, paddingInlineStart: '1.2em' }}>
            {STEPS.map((s) => <li key={s}>{t(`steps.${s}`)}</li>)}
          </ol>
        </Card>
        <Button block icon="scan" onClick={() => void start()}>{t('start')}</Button>
      </div>
    );
  }
  return <Screen title={t('title')}>{body}</Screen>;
}
