import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { base64ToBlob, pickFile, saveBlob } from '../../../core/files';
import { useT } from '../../../core/i18n';
import { isNative, saveToGallery } from '../../../core/native';
import { Button, Chip, Disclaimer, Notice, ProgressBar, Screen, SectionHeader, Segmented, Switch, TextField, toast } from '../../../core/ui';
import { aiErrorMessage, requestRemont } from '../api';
import { aiI18n } from '../i18n';
import { AiGate, Waiting } from '../shared';
import { MAX_NOTES, REMONT_STYLES, type RemontResponse, type RemontStyle } from '../types';
import { PrepareImageError, prepareImage, type PreparedImage } from './image';
import { positionFromKey, positionFromPointer, toPercent } from './sliderMath';

type VariantCount = '1' | '2' | '3' | '4';

/** Blob → object URL that is revoked when the blob changes or the component unmounts. */
function useObjectUrl(blob: Blob | null): string | null {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

function BeforeAfter({ before, after, alt }: { before: string; after: string; alt: string }) {
  const t = useT(aiI18n);
  const [pos, setPos] = useState(0.5);
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    setPos(positionFromPointer(e.clientX, ref.current!.getBoundingClientRect()));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = positionFromKey(pos, e.key);
    if (next === null) return;
    e.preventDefault();
    setPos(next);
  };
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={t('remont.compareLabel')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={toPercent(pos)}
      onPointerDown={move}
      onPointerMove={move}
      onKeyDown={key}
      style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', touchAction: 'none', userSelect: 'none' }}
    >
      <img src={before} alt={t('remont.photoAlt')} style={{ display: 'block', width: '100%' }} draggable={false} />
      <img src={after} alt={alt} draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', clipPath: `inset(0 ${100 - toPercent(pos)}% 0 0)` }} />
      <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: `${toPercent(pos)}%`, width: 2, background: 'var(--c-on-primary)', boxShadow: '0 0 4px var(--c-overlay)' }} />
      <span className="badge" style={{ position: 'absolute', top: 8, left: 8 }}>{t('remont.after')}</span>
      <span className="badge" style={{ position: 'absolute', top: 8, right: 8 }}>{t('remont.before')}</span>
    </div>
  );
}

function RemontFlow() {
  const t = useT(aiI18n);
  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [style, setStyle] = useState<RemontStyle>('modern');
  const [notes, setNotes] = useState('');
  const [count, setCount] = useState<VariantCount>('2');
  const [consent, setConsent] = useState(false);
  const [job, setJob] = useState<{ ctrl: AbortController; upload: number } | null>(null);
  const [result, setResult] = useState<RemontResponse | null>(null);
  const [variant, setVariant] = useState(0);
  const photoUrl = useObjectUrl(photo?.blob ?? null);
  const afterBlob = useMemo(() => (result?.variants[variant] ? base64ToBlob(result.variants[variant].data_base64, result.variants[variant].mime) : null), [result, variant]);
  const afterUrl = useObjectUrl(afterBlob);

  const pick = async (camera: boolean) => {
    const file = await pickFile('image/*', camera ? { capture: 'environment' } : {});
    if (!file) return;
    setPreparing(true);
    try {
      setPhoto(await prepareImage(file));
      setResult(null);
    } catch (e) {
      toast.error(e instanceof PrepareImageError ? t(`remont.errors.${e.code}`) : t('remont.errors.decode_failed'));
    } finally {
      setPreparing(false);
    }
  };

  const generate = async () => {
    if (!photo) return;
    const ctrl = new AbortController();
    setJob({ ctrl, upload: 0 });
    try {
      const res = await requestRemont({ image: photo.blob, style, notes, variants: Number(count) }, (upload) => setJob((j) => (j ? { ...j, upload } : j)), ctrl.signal);
      setResult(res);
      setVariant(0);
    } catch (e) {
      if (!ctrl.signal.aborted) toast.error(aiErrorMessage(e));
    } finally {
      setJob(null);
    }
  };

  const save = async () => {
    if (!afterBlob) return;
    const name = `usta360-remont-${style}-${Date.now()}.${afterBlob.type.split('/')[1] ?? 'png'}`;
    try {
      if (isNative()) await saveToGallery(afterBlob, name, 'image');
      else await saveBlob(afterBlob, name);
      toast.success(t('remont.saved'));
    } catch {
      toast.error(t('remont.saveFailed'));
    }
  };

  if (job)
    return (
      <div className="stack">
        {job.upload < 1 && <ProgressBar value={job.upload} label={t('remont.uploading')} />}
        <Waiting title={t('remont.generating')} hint={t('remont.generatingHint')} onCancel={() => job.ctrl.abort()} />
      </div>
    );

  if (result && photoUrl && afterUrl)
    return (
      <div className="stack">
        {result.variants.length > 1 && (
          <div className="row row--wrap">
            {result.variants.map((_, i) => <Chip key={i} label={t('remont.variant', { n: i + 1 })} selected={i === variant} onPress={() => setVariant(i)} />)}
          </div>
        )}
        <BeforeAfter before={photoUrl} after={afterUrl} alt={t('remont.afterAlt', { n: variant + 1 })} />
        <Notice tone="warning">{t('remont.aiNote')}</Notice>
        <Button block icon="download" onClick={() => void save()}>{t('remont.save')}</Button>
        <div className="grid-2">
          <Button variant="outline" onClick={() => setResult(null)}>{t('remont.again')}</Button>
          <Button variant="outline" onClick={() => { setResult(null); setPhoto(null); }}>{t('remont.newPhoto')}</Button>
        </div>
      </div>
    );

  return (
    <div className="stack">
      <div>
        <p className="text-title">{t('remont.heroTitle')}</p>
        <p className="text-muted">{t('remont.heroBody')}</p>
      </div>
      {photoUrl ? (
        <img src={photoUrl} alt={t('remont.photoAlt')} style={{ width: '100%', borderRadius: 12 }} />
      ) : (
        <p className="text-muted">{preparing ? t('remont.preparing') : t('remont.pickHint')}</p>
      )}
      <div className="grid-2">
        <Button icon="camera" variant={photo ? 'outline' : 'primary'} loading={preparing} onClick={() => void pick(true)}>{photo ? t('remont.changePhoto') : t('remont.takePhoto')}</Button>
        <Button icon="image" variant="outline" disabled={preparing} onClick={() => void pick(false)}>{t('remont.fromGallery')}</Button>
      </div>
      {photo && (
        <>
          <SectionHeader title={t('remont.styleTitle')} />
          <div className="row row--wrap">
            {REMONT_STYLES.map((s) => <Chip key={s} label={t(`remont.styles.${s}`)} selected={s === style} onPress={() => setStyle(s)} />)}
          </div>
          <TextField label={t('remont.notes')} value={notes} onChange={setNotes} multiline rows={2} maxLength={MAX_NOTES} placeholder={t('remont.notesPlaceholder')} />
          <Segmented block label={t('remont.variants')} value={count} onChange={setCount} options={(['1', '2', '3', '4'] as const).map((v) => ({ value: v, label: v }))} />
          <p className="text-caption text-muted">{t('remont.variantsHint')}</p>
          <Notice icon="shield" title={t('remont.consentTitle')}>{t('remont.consentBody')}</Notice>
          <Switch checked={consent} onChange={setConsent} label={t('remont.consentLabel')} hideLabel={false} />
          <Button block icon="magic" disabled={!consent} onClick={() => void generate()}>{t('remont.generate')}</Button>
        </>
      )}
      <Disclaimer kind="ai" />
    </div>
  );
}

export function RemontScreen() {
  const t = useT(aiI18n);
  return (
    <Screen title={t('remont.title')}>
      <AiGate need="remont">
        <RemontFlow />
      </AiGate>
    </Screen>
  );
}
