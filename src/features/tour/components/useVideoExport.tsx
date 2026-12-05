import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../../../core/db';
import { haptics } from '../../../core/haptics';
import { common, useT } from '../../../core/i18n';
import { Button, confirmDialog, Modal, ProgressBar, toast } from '../../../core/ui';
import { tourI18n } from '../i18n';
import type { ExportCapabilities, ResolutionOption } from '../lib/encoderConfig';
import type { CameraPath } from '../lib/path';
import { ExportAbortedError } from '../lib/videoEncode';
import { extensionFor, saveTourMedia, storageErrorMessage } from '../media';
import type { TourEngine } from '../three/engine';
import { exportPathVideo } from '../three/exportVideo';

export interface VideoExportState {
  running: boolean;
  done: number;
  total: number;
  method: ExportCapabilities['method'];
  cancel: () => void;
}

export interface VideoExportControls extends VideoExportState {
  start: (path: CameraPath, option: ResolutionOption, caps: ExportCapabilities) => Promise<MediaItem | null>;
}

/** Runs a real export (WebCodecs or MediaRecorder), saves it to the media library, cancelable. */
export function useVideoExport(engine: TourEngine | null, projectId: string): VideoExportControls {
  const t = useT(tourI18n);
  const tc = useT(common);
  const [state, setState] = useState<{ running: boolean; done: number; total: number; method: ExportCapabilities['method'] }>({
    running: false,
    done: 0,
    total: 0,
    method: 'none',
  });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const cancel = useCallback(async () => {
    if (!abort.current) return;
    const ok = await confirmDialog({
      title: t('export.confirmCancel.title'),
      message: t('export.confirmCancel.message'),
      confirmLabel: t('export.confirmCancel.confirm'),
      tone: 'danger',
      icon: 'stop',
    });
    if (ok) abort.current?.abort();
  }, [t]);

  const start = async (path: CameraPath, option: ResolutionOption, caps: ExportCapabilities): Promise<MediaItem | null> => {
    if (!engine || abort.current) return null;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setState({ running: true, done: 0, total: 0, method: caps.method });
    void haptics.medium();
    try {
      const video = await exportPathVideo(engine, path, option, caps, (done, total) => setState((s) => ({ ...s, done, total })), ctrl.signal);
      try {
        const item = await saveTourMedia({
          projectId,
          kind: 'video',
          blob: video.blob,
          ext: extensionFor(video.blob.type),
          width: video.width,
          height: video.height,
          durationSec: video.durationSec,
          thumbnail: video.thumbnail,
        });
        void haptics.success();
        toast.success(t('result.inLibrary'));
        return item;
      } catch (e) {
        toast.error(storageErrorMessage(e));
        return null;
      }
    } catch (e) {
      if (e instanceof ExportAbortedError || ctrl.signal.aborted) {
        toast.info(t('export.cancelled'));
      } else {
        void haptics.error();
        toast.error(t('export.failed', { msg: e instanceof Error && e.message ? e.message : tc('error.generic') }));
      }
      return null;
    } finally {
      abort.current = null;
      setState((s) => ({ ...s, running: false }));
    }
  };

  return { ...state, cancel: () => void cancel(), start };
}

/** Progress dialog with real frame counts; back / scrim / button ask before cancelling. */
export function ExportProgress({ state }: { state: VideoExportState }) {
  const t = useT(tourI18n);
  const tc = useT(common);
  const fraction = state.total > 0 ? state.done / state.total : 0;
  return (
    <Modal
      open={state.running}
      onClose={state.cancel}
      title={t(state.method === 'recorder' ? 'export.realtime' : 'export.encoding')}
      footer={
        <Button variant="secondary" block icon="close" onClick={state.cancel}>
          {tc('action.cancel')}
        </Button>
      }
    >
      <div className="stack">
        <ProgressBar value={fraction} label={<span className="num">{t('export.progress', { done: state.done, total: state.total || '…' })}</span>} />
        <p className="text-small text-muted">{t('export.keepOpen')}</p>
      </div>
    </Modal>
  );
}
