import { useEffect, useRef, useState } from 'react';
import { apiErrorMessage, isBackendConfigured } from '../../core/api';
import { projectsRepo } from '../../core/db';
import { pickFile } from '../../core/files';
import { formatFileSize, useFormat } from '../../core/format';
import { polygonArea } from '../../core/geometry';
import { common, useT } from '../../core/i18n';
import type { RoomScanResult } from '../../core/model';
import { navigate, useParams, useRoute } from '../../core/router';
import { Badge, Button, Card, EmptyState, ListGroup, ListItem, Notice, NumberField, PageSkeleton, ProgressBar, Screen, Select, Switch, toast } from '../../core/ui';
import { validateNumber, validationMessage } from '../../core/validation';
import { houseFromRoomScan } from '../studio/convert';
import { cancelJob, fetchCapabilities, fetchJob, fetchResult, scanErrorCode, TERMINAL, uploadScan, type ReferenceKind, type ScanCapabilities, type ScanJob } from './api';
import { scanI18n } from './i18n';

const POLL_MS = 2500;
const LOW_CONFIDENCE = 0.5;
const REF_KINDS: readonly ReferenceKind[] = ['ceiling_height', 'room_length', 'room_width'];

/** Loads capabilities; `null` caps + error = server not configured / unreachable. */
function useCapabilities() {
  const [state, setState] = useState<{ caps: ScanCapabilities | null; error: unknown; loading: boolean }>({ caps: null, error: null, loading: isBackendConfigured() });
  useEffect(() => {
    if (!isBackendConfigured()) return;
    const ctrl = new AbortController();
    fetchCapabilities(ctrl.signal).then(
      (caps) => setState({ caps, error: null, loading: false }),
      (error: unknown) => !ctrl.signal.aborted && setState({ caps: null, error, loading: false }),
    );
    return () => ctrl.abort();
  }, []);
  return state;
}

/** Honest fallback when scanning is impossible: manual measure or drawing in Studio. */
function Unavailable({ message }: { message: string }) {
  const t = useT(scanI18n);
  return (
    <EmptyState
      icon="scan"
      tone="warning"
      title={t('title')}
      description={message}
      action={
        <div className="stack stack--sm">
          <Button icon="bolt" onClick={() => navigate('scanQuick')}>{t('quick.open')}</Button>
          <Button variant="outline" icon="ruler" onClick={() => navigate('measureManual')}>{t('manual')}</Button>
          <Button variant="outline" icon="cube" onClick={() => navigate('studioHub')}>{t('studio')}</Button>
        </div>
      }
    />
  );
}

export function ScanHub() {
  const t = useT(scanI18n);
  const { caps, error, loading } = useCapabilities();
  let body;
  if (!isBackendConfigured()) body = <Unavailable message={t('notConfigured')} />;
  else if (loading) body = <PageSkeleton />;
  else if (!caps) body = <Unavailable message={apiErrorMessage(error)} />;
  else if (!caps.engine.available) body = <Unavailable message={t('engineMissing')} />;
  else
    body = (
      <div className="stack">
        <Button icon="bolt" block onClick={() => navigate('scanQuick')}>{t('quick.open')}</Button>
        <p className="text-body">{t('intro')}</p>
        <Notice icon="info">{t('tips', { min: caps.limits.minDurationS, max: caps.limits.maxDurationS })}</Notice>
        <Button variant="outline" icon="record" block onClick={() => navigate('scanRecord')}>{t('record')}</Button>
        <Button variant="outline" icon="upload" block onClick={() => navigate('scanUpload')}>{t('upload')}</Button>
      </div>
    );
  return <Screen title={t('title')}>{body}</Screen>;
}

/** Shared by scanRecord (camera capture) and scanUpload (file picker). */
export function ScanStart() {
  const t = useT(scanI18n);
  const tc = useT(common);
  const record = useRoute().name === 'scanRecord';
  const { caps, error, loading } = useCapabilities();
  const [consent, setConsent] = useState(false);
  const [kind, setKind] = useState<ReferenceKind>('ceiling_height');
  const [raw, setRaw] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const title = record ? t('record') : t('upload');
  if (!isBackendConfigured()) return <Screen title={title}><Unavailable message={t('notConfigured')} /></Screen>;
  if (loading) return <Screen title={title}><PageSkeleton /></Screen>;
  if (!caps || !caps.engine.available) return <Screen title={title}><Unavailable message={caps ? t('engineMissing') : apiErrorMessage(error)} /></Screen>;

  const parsed = validateNumber(raw, { min: 0.3, max: 50 });
  const start = async () => {
    if (!parsed.ok) return;
    const file = await pickFile('video/*', record ? { capture: 'environment' } : {});
    if (!file) return;
    if (file.size > caps.limits.maxVideoBytes) {
      toast.error(t('tooLarge', { max: formatFileSize(caps.limits.maxVideoBytes) }));
      return;
    }
    ctrl.current = new AbortController();
    setProgress(0);
    try {
      const job = await uploadScan(file, { kind, meters: parsed.value }, caps.limits.chunkBytes, setProgress, ctrl.current.signal);
      navigate('scanJob', { jobId: job.id }, { replace: true });
    } catch (e) {
      setProgress(null);
      if (!ctrl.current.signal.aborted) toast.error(scanErrorCode(e) ?? apiErrorMessage(e));
    }
  };

  return (
    <Screen title={title}>
      <div className="stack">
        <Notice icon="info">{t('tips', { min: caps.limits.minDurationS, max: caps.limits.maxDurationS })}</Notice>
        <Card>
          <div className="stack stack--sm">
            <p className="text-subtitle">{t('reference')}</p>
            <Select label={t('refKind')} value={kind} onChange={setKind} options={REF_KINDS.map((k) => ({ value: k, label: t(`ref.${k}`) }))} />
            <NumberField label={t('refMeters')} unit={tc('unit.m')} value={raw} onChange={setRaw} error={raw ? validationMessage(parsed.ok ? null : parsed.error) : undefined} />
          </div>
        </Card>
        <Switch checked={consent} onChange={setConsent} label={t('consent', { hours: caps.retentionHours })} hideLabel={false} />
        {progress !== null ? (
          <>
            <ProgressBar value={progress} label={t('uploading')} />
            <Button variant="outline" onClick={() => ctrl.current?.abort()}>{tc('action.cancel')}</Button>
          </>
        ) : (
          <Button block icon={record ? 'record' : 'upload'} disabled={!consent || !parsed.ok} onClick={() => void start()}>{t('pick')}</Button>
        )}
      </div>
    </Screen>
  );
}

export function ScanJobScreen() {
  const t = useT(scanI18n);
  const { jobId } = useParams<'scanJob'>();
  const [job, setJob] = useState<ScanJob | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = () =>
      fetchJob(jobId, ctrl.signal).then(
        (j) => {
          setJob(j);
          setError(null);
          if (!TERMINAL.includes(j.state)) timer = setTimeout(poll, POLL_MS);
        },
        (e: unknown) => {
          if (ctrl.signal.aborted) return;
          setError(e);
          timer = setTimeout(poll, POLL_MS * 2);
        },
      );
    void poll();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [jobId]);

  const cancel = async () => {
    try {
      setJob(await cancelJob(jobId));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  };

  if (!job) return <Screen title={t('job')}>{error ? <Notice tone="danger">{apiErrorMessage(error)}</Notice> : <PageSkeleton />}</Screen>;
  const running = !TERMINAL.includes(job.state);
  return (
    <Screen title={t('job')} subtitle={job.fileName}>
      <div className="stack">
        <Badge tone={job.state === 'done' ? 'success' : job.state === 'failed' ? 'danger' : 'neutral'}>{t(`state.${job.state}`)}</Badge>
        {error ? <Notice tone="warning">{apiErrorMessage(error)}</Notice> : null}
        {job.state === 'uploading' && <ProgressBar value={job.received / job.size} label={t('state.uploading')} />}
        <ListGroup>
          {job.stages.map((s) => (
            <ListItem key={s.key} title={t(`stage.${s.key}` as 'stage.validate')} subtitle={s.status === 'running' ? <ProgressBar value={s.progress} /> : undefined} icon={s.status === 'done' ? 'checkCircle' : s.status === 'failed' ? 'xCircle' : 'clock'} />
          ))}
        </ListGroup>
        {job.state === 'failed' && <Notice tone="danger">{t('failed', { code: job.error?.code ?? '?' })}</Notice>}
        {job.state === 'done' && <Button block icon="arrowRight" onClick={() => navigate('scanResult', { jobId }, { replace: true })}>{t('openResult')}</Button>}
        {running && <Button variant="outline" block onClick={() => void cancel()}>{t('cancel')}</Button>}
        {(job.state === 'failed' || job.state === 'cancelled') && <Button variant="outline" block onClick={() => navigate('scanHub')}>{t('title')}</Button>}
      </div>
    </Screen>
  );
}

export function ScanResultScreen() {
  const t = useT(scanI18n);
  const tc = useT(common);
  const f = useFormat();
  const { jobId } = useParams<'scanResult'>();
  const [result, setResult] = useState<RoomScanResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchResult(jobId).then(setResult, setError);
  }, [jobId]);

  const openStudio = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const house = houseFromRoomScan(result);
      const project = await projectsRepo.create({ name: t('projectName'), type: 'apartment', status: 'planning', archived: false, totalArea: polygonArea(result.polygon), floorsCount: 1, house });
      navigate('studioEditor', { projectId: project.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  if (!result) return <Screen title={t('result')}>{error ? <Notice tone="danger">{apiErrorMessage(error)}</Notice> : <PageSkeleton />}</Screen>;
  return (
    <Screen title={t('result')}>
      <div className="stack">
        {result.confidence < LOW_CONFIDENCE && <Notice tone="warning">{t('lowConfidence')}</Notice>}
        <ListGroup>
          <ListItem icon="area" title={t('area')} trailing={`${f.number(polygonArea(result.polygon), 2)} m²`} />
          <ListItem icon="ruler" title={t('height')} trailing={result.height === null ? t('unknown') : `${f.number(result.height, 2)} ${tc('unit.m')}`} />
          <ListItem icon="wall" title={t('walls')} trailing={String(result.polygon.length)} />
          <ListItem icon="checkCircle" title={t('confidence')} trailing={f.percent(result.confidence)} />
        </ListGroup>
        <Button block icon="cube" loading={busy} onClick={() => void openStudio()}>{t('openStudio')}</Button>
      </div>
    </Screen>
  );
}
