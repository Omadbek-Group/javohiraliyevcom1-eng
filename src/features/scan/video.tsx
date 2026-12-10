import { useEffect, useRef, useState } from 'react';
import { apiErrorMessage, isBackendConfigured } from '../../core/api';
import { pickFile } from '../../core/files';
import { formatFileSize, useFormat } from '../../core/format';
import { polygonArea } from '../../core/geometry';
import { common, useT } from '../../core/i18n';
import type { RoomScanResult } from '../../core/model';
import { navigate, useParams, useRoute } from '../../core/router';
import { Badge, Button, Card, EmptyState, ListGroup, ListItem, Notice, NumberField, PageSkeleton, ProgressBar, Screen, Select, Switch, toast } from '../../core/ui';
import { validateNumber, validationMessage } from '../../core/validation';
import { cancelJob, fetchCapabilities, fetchJob, fetchResult, scanErrorCode, TERMINAL, uploadScan, type ReferenceKind, type ScanCapabilities, type ScanJob } from './api';
import { scanI18n } from './i18n';
import { ScanGuide } from './ScanGuide';
import { SaveScanActions } from './SaveScan';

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
          <Button icon="edit" onClick={() => navigate('scanDims')}>{t('dims.open')}</Button>
          <Button variant="outline" icon="cube" onClick={() => navigate('studioHub')}>{t('studio')}</Button>
        </div>
      }
    />
  );
}

/** Video scan for phones without ARCore: guided recording, 3D rebuilt on the server. */

const UPLOAD_ERRORS = ['RATE_LIMITED', 'SCAN_BUSY', 'UNSUPPORTED_FILE_TYPE', 'VIDEO_TOO_LARGE'] as const;
const isUploadError = (code: string): code is (typeof UPLOAD_ERRORS)[number] => (UPLOAD_ERRORS as readonly string[]).includes(code);
export function VideoScanHub() {
  const t = useT(scanI18n);
  const { caps, error, loading } = useCapabilities();
  let body;
  if (!isBackendConfigured()) body = <Unavailable message={t('video.notConfigured')} />;
  else if (loading) body = <PageSkeleton />;
  else if (!caps) body = <Unavailable message={apiErrorMessage(error)} />;
  else if (!caps.engine.available) body = <Unavailable message={t('video.engineMissing')} />;
  else
    body = (
      <div className="stack">
        <p className="text-body">{t('video.intro')}</p>
        <ScanGuide />
        <Notice icon="info">{t('video.tips', { min: caps.limits.minDurationS, max: caps.limits.maxDurationS })}</Notice>
        <Button variant="outline" icon="record" block onClick={() => navigate('scanRecord')}>{t('video.record')}</Button>
        <Button variant="outline" icon="upload" block onClick={() => navigate('scanUpload')}>{t('video.upload')}</Button>
      </div>
    );
  return <Screen title={t('video.open')}>{body}</Screen>;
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

  const title = record ? t('video.record') : t('video.upload');
  if (!isBackendConfigured()) return <Screen title={title}><Unavailable message={t('video.notConfigured')} /></Screen>;
  if (loading) return <Screen title={title}><PageSkeleton /></Screen>;
  if (!caps || !caps.engine.available) return <Screen title={title}><Unavailable message={caps ? t('video.engineMissing') : apiErrorMessage(error)} /></Screen>;

  const parsed = validateNumber(raw, { min: 0.3, max: 50 });
  const start = async () => {
    if (!parsed.ok) return;
    const file = await pickFile('video/*', record ? { capture: 'environment' } : {});
    if (!file) return;
    if (file.size > caps.limits.maxVideoBytes) {
      toast.error(t('video.tooLarge', { max: formatFileSize(caps.limits.maxVideoBytes) }));
      return;
    }
    ctrl.current = new AbortController();
    setProgress(0);
    try {
      const job = await uploadScan(file, { kind, meters: parsed.value }, caps.limits.chunkBytes, setProgress, ctrl.current.signal);
      navigate('scanJob', { jobId: job.id }, { replace: true });
    } catch (e) {
      setProgress(null);
      if (ctrl.current.signal.aborted) return;
      const code = scanErrorCode(e);
      toast.error(code && isUploadError(code) ? t(`uploadError.${code}`) : apiErrorMessage(e));
    }
  };

  return (
    <Screen title={title}>
      <div className="stack">
        <Notice icon="info">{t('video.tips', { min: caps.limits.minDurationS, max: caps.limits.maxDurationS })}</Notice>
        <Card>
          <div className="stack stack--sm">
            <p className="text-subtitle">{t('video.reference')}</p>
            <Select label={t('video.refKind')} value={kind} onChange={setKind} options={REF_KINDS.map((k) => ({ value: k, label: t(`video.ref.${k}`) }))} />
            <NumberField label={t('video.refMeters')} unit={tc('unit.m')} value={raw} onChange={setRaw} error={raw ? validationMessage(parsed.ok ? null : parsed.error) : undefined} />
          </div>
        </Card>
        <Switch checked={consent} onChange={setConsent} label={t('video.consent', { hours: caps.retentionHours })} hideLabel={false} />
        {progress !== null ? (
          <>
            <ProgressBar value={progress} label={t('video.uploading')} />
            <Button variant="outline" onClick={() => ctrl.current?.abort()}>{tc('action.cancel')}</Button>
          </>
        ) : (
          <Button block icon={record ? 'record' : 'upload'} disabled={!consent || !parsed.ok} onClick={() => void start()}>{t('video.pick')}</Button>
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

  if (!job) return <Screen title={t('video.job')}>{error ? <Notice tone="danger">{apiErrorMessage(error)}</Notice> : <PageSkeleton />}</Screen>;
  const running = !TERMINAL.includes(job.state);
  return (
    <Screen title={t('video.job')} subtitle={job.fileName}>
      <div className="stack">
        <Badge tone={job.state === 'done' ? 'success' : job.state === 'failed' ? 'danger' : 'neutral'}>{t(`video.state.${job.state}`)}</Badge>
        {error ? <Notice tone="warning">{apiErrorMessage(error)}</Notice> : null}
        {job.state === 'uploading' && <ProgressBar value={job.received / job.size} label={t('video.state.uploading')} />}
        <ListGroup>
          {job.stages.map((s) => (
            <ListItem key={s.key} title={t(`video.stage.${s.key}` as 'video.stage.validate')} subtitle={s.status === 'running' ? <ProgressBar value={s.progress} /> : undefined} icon={s.status === 'done' ? 'checkCircle' : s.status === 'failed' ? 'xCircle' : 'clock'} />
          ))}
        </ListGroup>
        {job.state === 'failed' && <Notice tone="danger">{t('video.failed', { code: job.error?.code ?? '?' })}</Notice>}
        {job.state === 'done' && <Button block icon="arrowRight" onClick={() => navigate('scanResult', { jobId }, { replace: true })}>{t('video.openResult')}</Button>}
        {running && <Button variant="outline" block onClick={() => void cancel()}>{t('video.cancel')}</Button>}
        {(job.state === 'failed' || job.state === 'cancelled') && <Button variant="outline" block onClick={() => navigate('scanVideo')}>{t('video.open')}</Button>}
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

  useEffect(() => {
    fetchResult(jobId).then(setResult, setError);
  }, [jobId]);

  if (!result) return <Screen title={t('result')}>{error ? <Notice tone="danger">{apiErrorMessage(error)}</Notice> : <PageSkeleton />}</Screen>;
  return (
    <Screen title={t('result')}>
      <div className="stack">
        {result.confidence < LOW_CONFIDENCE && <Notice tone="warning">{t('video.lowConfidence')}</Notice>}
        <ListGroup>
          <ListItem icon="area" title={t('area')} trailing={`${f.number(polygonArea(result.polygon), 2)} m²`} />
          <ListItem icon="ruler" title={t('height')} trailing={result.height === null ? t('video.unknown') : `${f.number(result.height, 2)} ${tc('unit.m')}`} />
          <ListItem icon="wall" title={t('walls')} trailing={String(result.polygon.length)} />
          <ListItem icon="door" title={t('doors')} trailing={String(result.openings.filter((o) => o.kind === 'door').length)} />
          <ListItem icon="window" title={t('windows')} trailing={String(result.openings.filter((o) => o.kind === 'window').length)} />
          <ListItem icon="checkCircle" title={t('video.confidence')} trailing={f.percent(result.confidence)} />
        </ListGroup>
        <SaveScanActions getRoom={() => result} />
      </div>
    </Screen>
  );
}
