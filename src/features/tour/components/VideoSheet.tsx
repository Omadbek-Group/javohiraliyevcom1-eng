import { useEffect, useState } from 'react';
import { useFormat } from '../../../core/format';
import { useT } from '../../../core/i18n';
import { Button, Card, IconButton, Notice, Segmented, Sheet, Skeleton } from '../../../core/ui';
import { tourI18n } from '../i18n';
import {
  VIDEO_FPS,
  browserCapabilityEnv,
  detectExportCapabilities,
  estimateBytes,
  type ExportCapabilities,
  type ResolutionId,
  type ResolutionOption,
} from '../lib/encoderConfig';
import type { CameraPath } from '../lib/path';

interface VideoSheetProps {
  open: boolean;
  onClose: () => void;
  path: CameraPath | null;
  maxVideoHeight: number;
  onRecord: () => void;
  onOrbit: () => void;
  onWalkthrough: () => void;
  onPreview: () => void;
  onClear: () => void;
  onExport: (option: ResolutionOption, caps: ExportCapabilities) => void;
}

export function VideoSheet(props: VideoSheetProps) {
  const { open, onClose, path, maxVideoHeight } = props;
  const t = useT(tourI18n);
  const f = useFormat();
  const [caps, setCaps] = useState<ExportCapabilities | null>(null);
  const [res, setRes] = useState<ResolutionId | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    detectExportCapabilities(browserCapabilityEnv(), maxVideoHeight)
      .then((c) => {
        if (!alive) return;
        setCaps(c);
        const ok = c.options.filter((o) => o.status === 'ok');
        setRes((cur) => (cur && ok.some((o) => o.id === cur) ? cur : (ok[ok.length - 1]?.id ?? null)));
      })
      .catch(() => alive && setCaps({ method: 'none', options: [], recorder: null }));
    return () => {
      alive = false;
    };
  }, [open, maxVideoHeight]);

  const okOptions = caps?.options.filter((o) => o.status === 'ok') ?? [];
  const selected = okOptions.find((o) => o.id === res) ?? null;
  const methodText =
    caps?.method === 'webcodecs' ? t('export.method.webcodecs') : caps?.recorder?.container === 'mp4' ? t('export.method.recorderMp4') : t('export.method.recorderWebm');

  return (
    <Sheet open={open} onClose={onClose} title={t('actions.video')} height="full">
      <div className="stack stack--lg">
        <section className="stack" aria-labelledby="tour-path-h">
          <h3 id="tour-path-h" className="text-subtitle">{t('path.title')}</h3>
          <Card tone="soft" padding="md">
            {path ? (
              <div className="row row--between">
                <div>
                  <div className="text-body">{t(`path.kind.${path.kind}`)}</div>
                  <div className="text-small text-muted">{t('path.duration', { d: f.duration(path.duration) })}</div>
                </div>
                <div className="row">
                  <Button size="sm" variant="secondary" icon="play" onClick={props.onPreview}>
                    {t('path.preview')}
                  </Button>
                  <IconButton icon="trash" variant="soft" label={t('path.clear')} onClick={props.onClear} />
                </div>
              </div>
            ) : (
              <p className="text-small text-muted">{t('path.none')}</p>
            )}
          </Card>
          <Button block variant="outline" icon="record" onClick={props.onRecord}>
            {t('path.record')}
          </Button>
          <p className="text-caption text-muted">{t('path.recordHint')}</p>
          <div className="grid-2">
            <Button variant="secondary" icon="orbit" onClick={props.onOrbit}>
              {t('path.orbit')}
            </Button>
            <Button variant="secondary" icon="room" onClick={props.onWalkthrough}>
              {t('path.walkthrough')}
            </Button>
          </div>
        </section>

        <section className="stack" aria-labelledby="tour-export-h">
          <h3 id="tour-export-h" className="text-subtitle">{t('export.title')}</h3>
          {!caps && (
            <div className="stack stack--sm" aria-busy="true">
              <Skeleton height={44} radius="var(--r-pill)" />
              <span className="text-small text-muted">{t('export.checking')}</span>
            </div>
          )}
          {caps?.method === 'none' && <Notice tone="warning">{t('export.unsupported')}</Notice>}
          {caps && caps.method !== 'none' && (
            <>
              {okOptions.length > 0 && selected && (
                <Segmented label={t('export.resolution')} block value={selected.id} onChange={setRes} options={okOptions.map((o) => ({ value: o.id, label: o.id }))} />
              )}
              <p className="text-small">{methodText}</p>
              {caps.options
                .filter((o) => o.status !== 'ok')
                .map((o) => (
                  <p key={o.id} className="text-caption text-muted">
                    {t(o.status === 'capped' ? 'export.cappedRes' : 'export.unsupportedRes', { res: o.id })}
                  </p>
                ))}
              {selected && path && (
                <p className="text-small text-muted">
                  {t('export.estimate', { size: f.fileSize(estimateBytes(selected.bitrate, path.duration)), fps: VIDEO_FPS })}
                </p>
              )}
              {!path && <Notice tone="info">{t('export.needPath')}</Notice>}
              <Button block size="lg" icon="video" disabled={!path || !selected} onClick={() => selected && props.onExport(selected, caps)}>
                {t('export.start')}
              </Button>
            </>
          )}
        </section>
      </div>
    </Sheet>
  );
}
