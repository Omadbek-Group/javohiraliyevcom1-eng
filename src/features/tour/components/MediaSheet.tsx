import { lazy, Suspense, useEffect, useState } from 'react';
import { mediaRepo, type MediaItem } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { haptics } from '../../../core/haptics';
import { common, useT } from '../../../core/i18n';
import { saveToGallery } from '../../../core/native';
import { shareFile } from '../../../core/share';
import { Button, confirmDialog, Sheet, toast } from '../../../core/ui';
import { tourI18n } from '../i18n';

const PanoramaViewer = lazy(() => import('./PanoramaViewer'));

interface MediaSheetProps {
  item: MediaItem | null;
  onClose: () => void;
  /** Title override (e.g. "Video ready" right after export). */
  title?: string;
  /** Show the delete action (saved media list). */
  allowDelete?: boolean;
}

function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

const formatLabel = (mime: string): string => (mime.includes('mp4') ? 'MP4 (H.264)' : mime.includes('webm') ? 'WebM' : mime.includes('png') ? 'PNG' : 'JPEG');

/** Preview + actions for one tour capture: save to gallery, share, 360° view, delete. */
export function MediaSheet({ item, onClose, title, allowDelete }: MediaSheetProps) {
  const t = useT(tourI18n);
  const tc = useT(common);
  const f = useFormat();
  const url = useObjectUrl(item?.blob ?? null);
  const [busy, setBusy] = useState<'gallery' | 'share' | null>(null);
  const [pano, setPano] = useState(false);

  const toGallery = async () => {
    if (!item) return;
    setBusy('gallery');
    try {
      const saved = await saveToGallery(item.blob, item.name, item.kind === 'video' ? 'video' : 'image');
      void haptics.success();
      toast.success(saved.inGallery ? t('capture.savedToGallery') : tc('state.savedTo', { path: saved.displayPath }));
    } catch {
      toast.error(tc('error.storage'));
    } finally {
      setBusy(null);
    }
  };
  const share = async () => {
    if (!item) return;
    setBusy('share');
    try {
      const outcome = await shareFile(item.blob, item.name, item.name);
      if (outcome === 'saved') toast.info(tc('state.saved'));
    } catch {
      toast.error(tc('error.generic'));
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!item) return;
    const ok = await confirmDialog({ title: tc('confirmDelete.title'), message: tc('confirmDelete.message', { name: item.name }), confirmLabel: tc('action.delete'), tone: 'danger', icon: 'trash' });
    if (!ok) return;
    try {
      await mediaRepo.delete(item.id);
      toast.success(tc('state.deleted'));
      onClose();
    } catch {
      toast.error(tc('error.storage'));
    }
  };

  const info = item
    ? [
        item.width && item.height ? `${item.width}×${item.height}` : null,
        f.fileSize(item.size),
        item.durationSec ? f.duration(item.durationSec) : null,
        t('result.format', { format: formatLabel(item.mimeType) }),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <>
      <Sheet
        open={item !== null}
        onClose={onClose}
        title={title ?? item?.name}
        footer={
          item && (
            <div className="tour-media-actions">
              <Button variant="primary" icon="download" loading={busy === 'gallery'} onClick={toGallery}>
                {t('actions.gallery')}
              </Button>
              <Button variant="secondary" icon="share" loading={busy === 'share'} onClick={share}>
                {tc('action.share')}
              </Button>
            </div>
          )
        }
      >
        {item && url && (
          <div className="stack">
            <div className="tour-media-preview">
              {item.kind === 'video' ? <video src={url} controls playsInline preload="metadata" /> : <img src={url} alt={item.name} />}
            </div>
            <p className="text-small text-muted num">{info}</p>
            {item.kind === 'panorama' && (
              <Button variant="navy" icon="panorama" block onClick={() => setPano(true)}>
                {t('actions.view360')}
              </Button>
            )}
            {allowDelete && (
              <Button variant="ghost" icon="trash" block onClick={remove} className="text-danger">
                {tc('action.delete')}
              </Button>
            )}
          </div>
        )}
      </Sheet>
      {pano && item && (
        <Suspense fallback={null}>
          <PanoramaViewer blob={item.blob} onClose={() => setPano(false)} />
        </Suspense>
      )}
    </>
  );
}
