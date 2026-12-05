import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import { common, useT } from '../../../core/i18n';
import { useBackHandler } from '../../../core/router';
import { useGraphicsQuality } from '../../../core/settings';
import { EmptyState, IconButton, Spinner } from '../../../core/ui';
import { createPanoramaViewer, type PanoramaViewer as Viewer } from '../three/panorama';
import { tourI18n } from '../i18n';

interface PanoramaViewerProps {
  blob: Blob;
  onClose: () => void;
}

const FOV_MIN = 35;
const FOV_MAX = 100;
const DRAG_RAD_PER_PX = 0.005;

/** Full-screen interactive 360° viewer (drag to look, pinch / buttons to zoom). Default export for lazy loading. */
export default function PanoramaViewer({ blob, onClose }: PanoramaViewerProps) {
  const t = useT(tourI18n);
  const tc = useT(common);
  const quality = useGraphicsQuality();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const view = useRef({ yaw: 0, pitch: 0, fov: 75 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  useBackHandler(() => onClose(), true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const url = URL.createObjectURL(blob);
    const img = new Image();
    let alive = true;
    let ro: ResizeObserver | null = null;
    img.onload = () => {
      if (!alive) return;
      try {
        const v = createPanoramaViewer(canvas, img, GRAPHICS_PRESETS[quality].maxPixelRatio);
        viewer.current = v;
        ro = new ResizeObserver(() => v.resize(canvas.clientWidth || 1, canvas.clientHeight || 1));
        ro.observe(canvas);
        v.resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
        v.setView(view.current.yaw, view.current.pitch, view.current.fov);
        setState('ready');
      } catch {
        setState('error');
      }
    };
    img.onerror = () => alive && setState('error');
    img.src = url;
    return () => {
      alive = false;
      ro?.disconnect();
      viewer.current?.dispose();
      viewer.current = null;
      URL.revokeObjectURL(url);
    };
  }, [blob, quality]);

  const apply = () => viewer.current?.setView(view.current.yaw, view.current.pitch, view.current.fov);
  const zoom = (delta: number) => {
    view.current = { ...view.current, fov: Math.min(FOV_MAX, Math.max(FOV_MIN, view.current.fov + delta)) };
    apply();
  };

  const onMove = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current !== null) zoom((pinch.current - d) * 0.15);
      pinch.current = d;
      return;
    }
    const k = DRAG_RAD_PER_PX * (view.current.fov / 75);
    view.current = {
      ...view.current,
      yaw: view.current.yaw + (e.clientX - prev.x) * k,
      pitch: Math.max(-1.45, Math.min(1.45, view.current.pitch + (e.clientY - prev.y) * k)),
    };
    apply();
  };
  const release = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  };

  return createPortal(
    <div className="tour-pano" role="dialog" aria-modal="true" aria-label={t('viewer.title')}>
      <canvas
        ref={canvasRef}
        className="tour-pano__canvas"
        aria-label={t('viewer.hint')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={onMove}
        onPointerUp={release}
        onPointerCancel={release}
        onWheel={(e) => zoom(e.deltaY * 0.05)}
      />
      {state === 'loading' && (
        <div className="tour-pano__center">
          <Spinner size={32} />
        </div>
      )}
      {state === 'error' && (
        <div className="tour-pano__center">
          <EmptyState tone="danger" icon="warning" title={t('viewer.loadFailed')} />
        </div>
      )}
      <div className="tour-pano__bar">
        <IconButton icon="close" variant="overlay" label={tc('action.close')} onClick={onClose} />
        <span className="tour-pano__title">{t('viewer.title')}</span>
        <span className="row">
          <IconButton icon="zoomOut" variant="overlay" label={t('viewer.zoomOut')} onClick={() => zoom(10)} />
          <IconButton icon="zoomIn" variant="overlay" label={t('viewer.zoomIn')} onClick={() => zoom(-10)} />
        </span>
      </div>
      {state === 'ready' && <p className="tour-pano__hint">{t('viewer.hint')}</p>}
    </div>,
    document.body,
  );
}
