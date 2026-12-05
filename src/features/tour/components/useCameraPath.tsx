import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatDuration } from '../../../core/format';
import { haptics } from '../../../core/haptics';
import { useT } from '../../../core/i18n';
import { useBackHandler } from '../../../core/router';
import { Button, toast } from '../../../core/ui';
import { tourI18n } from '../i18n';
import { PathRecorder, RECORD_INTERVAL_SEC, type CameraPath } from '../lib/path';
import { setPath } from '../state';
import type { TourEngine } from '../three/engine';

export type PathMode = 'idle' | 'recording' | 'preview';

export interface CameraPathControls {
  mode: PathMode;
  banner: ReactNode;
  startRecording: () => void;
  startPreview: () => void;
  applyPreset: (kind: 'orbit' | 'walkthrough') => void;
  clear: () => void;
}

/** Recording a walk, generating keyframe paths and previewing them in the live view. */
export function useCameraPath(engine: TourEngine | null, projectId: string, path: CameraPath | null): CameraPathControls {
  const t = useT(tourI18n);
  const [mode, setMode] = useState<PathMode>('idle');
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<PathRecorder | null>(null);

  const stopRecording = useCallback(
    (reason?: 'max') => {
      const rec = recorder.current;
      recorder.current = null;
      setMode('idle');
      if (!rec) return;
      const recorded = rec.finish();
      // stairs and room jumps are off while recording, so the walker's floor is the path's floor
      const result = recorded && engine ? { ...recorded, floorId: engine.walkState().floorId } : recorded;
      if (!result) {
        void haptics.warning();
        toast.warning(t('path.tooShort'));
        return;
      }
      setPath(projectId, result);
      void haptics.success();
      toast.success(reason === 'max' ? t('path.maxReached') : t('path.saved'));
    },
    [projectId, t, engine],
  );

  useEffect(() => {
    if (mode !== 'recording' || !engine) return undefined;
    const id = window.setInterval(() => {
      const rec = recorder.current;
      if (!rec) return;
      const now = performance.now();
      if (!rec.push(engine.pose(), now)) stopRecording('max');
      else setElapsed(rec.elapsed(now));
    }, RECORD_INTERVAL_SEC * 1000);
    return () => window.clearInterval(id);
  }, [mode, engine, stopRecording]);

  const stopPreview = useCallback(() => {
    engine?.stopPath();
    setMode('idle');
  }, [engine]);

  // a rebuilt or disposed engine ends any recording / preview
  useEffect(
    () => () => {
      recorder.current = null;
      setMode('idle');
    },
    [engine],
  );

  useBackHandler(() => {
    if (mode === 'recording') stopRecording();
    else stopPreview();
  }, mode !== 'idle');

  const startRecording = () => {
    if (!engine) return;
    const rec = new PathRecorder();
    rec.push(engine.pose(), performance.now());
    recorder.current = rec;
    setElapsed(0);
    setMode('recording');
    void haptics.medium();
  };

  const startPreview = () => {
    if (!engine || !path) return;
    setElapsed(0);
    setMode('preview');
    engine.playPath(
      path,
      (s) => setElapsed(Math.floor(s * 10) / 10),
      () => setMode('idle'),
    );
  };

  const applyPreset = (kind: 'orbit' | 'walkthrough') => {
    const p = engine ? (kind === 'orbit' ? engine.orbitPreset() : engine.walkthroughPreset()) : null;
    if (!p) {
      toast.warning(t('path.noPreset'));
      return;
    }
    setPath(projectId, p);
    void haptics.success();
    toast.success(t('path.saved'));
  };

  const clear = () => {
    setPath(projectId, null);
    void haptics.tap();
  };

  let banner: ReactNode = null;
  if (mode === 'recording') {
    banner = (
      <div className="tour-banner tour-banner--rec" role="status">
        <span className="tour-banner__dot" aria-hidden="true" />
        <span className="num">
          {t('path.recording')} {formatDuration(elapsed)}
        </span>
        <Button size="sm" variant="danger" icon="stop" onClick={() => stopRecording()}>
          {t('path.stop')}
        </Button>
      </div>
    );
  } else if (mode === 'preview' && path) {
    banner = (
      <div className="tour-banner" role="status">
        <span className="num">
          {t('path.previewing')} {formatDuration(elapsed)} / {formatDuration(path.duration)}
        </span>
        <Button size="sm" variant="secondary" icon="stop" onClick={stopPreview}>
          {t('path.stop')}
        </Button>
      </div>
    );
  }

  return { mode, banner, startRecording, startPreview, applyPreset, clear };
}
