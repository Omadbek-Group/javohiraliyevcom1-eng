import { useMemo, useState } from 'react';
import { mediaRepo, projectsRepo, useLiveQuery, type MediaItem } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { Icon, type IconName } from '../../../core/icons';
import { common, useT } from '../../../core/i18n';
import { navigate } from '../../../core/router';
import { Button, Card, EmptyState, Screen, SkeletonList, Tabs } from '../../../core/ui';
import { MediaSheet } from '../components/MediaSheet';
import { tourI18n } from '../i18n';
import '../tour.css';

type TabKind = 'video' | 'screenshot' | 'panorama';
const TABS: readonly TabKind[] = ['video', 'screenshot', 'panorama'];
const KIND_ICON: Record<TabKind, IconName> = { video: 'video', screenshot: 'screenshot', panorama: 'panorama' };

/** Route "savedVideos" (/videos): everything captured in the virtual tour. */
export default function SavedVideosScreen() {
  const t = useT(tourI18n);
  const tc = useT(common);
  const f = useFormat();
  const [tab, setTab] = useState<TabKind>('video');
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, loading, error, reload } = useLiveQuery(
    async () => {
      const [media, projects] = await Promise.all([mediaRepo.findAll({ filter: (m) => m.source === 'tour' }), projectsRepo.findAll()]);
      return { media, names: new Map(projects.map((p) => [p.id, p.name])) };
    },
    [mediaRepo, projectsRepo],
  );

  const counts = useMemo(() => {
    const c: Record<TabKind, number> = { video: 0, screenshot: 0, panorama: 0 };
    data?.media.forEach((m) => {
      if (m.kind in c) c[m.kind as TabKind] += 1;
    });
    return c;
  }, [data]);
  const items = data?.media.filter((m) => m.kind === tab) ?? [];
  const open = data?.media.find((m) => m.id === openId) ?? null;

  const subtitle = (m: MediaItem) =>
    [m.projectId ? (data?.names.get(m.projectId) ?? t('videos.noProject')) : t('videos.noProject'), f.date(m.createdAt, 'short'), f.fileSize(m.size)].join(' · ');

  return (
    <Screen title={t('videos.title')}>
      <Tabs label={t('videos.title')} value={tab} onChange={setTab} options={TABS.map((k) => ({ value: k, label: t(`videos.tabs.${k}`), count: counts[k] }))} />
      {loading && !data && <SkeletonList rows={4} />}
      {error && !data && (
        <EmptyState tone="danger" icon="warning" title={t('videos.loadError')} action={<Button icon="refresh" onClick={reload}>{tc('action.retry')}</Button>} />
      )}
      {data && items.length === 0 && (
        <EmptyState
          icon={KIND_ICON[tab]}
          title={t('videos.empty.title')}
          description={t('videos.empty.body')}
          action={<Button icon="folder" onClick={() => navigate('projects')}>{t('videos.empty.action')}</Button>}
        />
      )}
      {items.length > 0 && (
        <div className="tour-media-grid">
          {items.map((m) => (
            <Card key={m.id} padding="none" className="tour-media-card" onPress={() => setOpenId(m.id)} aria-label={m.name}>
              <span className="tour-media-card__thumb">
                {m.thumbnail ? <img src={m.thumbnail} alt="" loading="lazy" /> : <Icon name={KIND_ICON[tab]} size={32} />}
                {m.kind === 'video' && m.durationSec ? <span className="tour-media-card__badge num">{f.duration(m.durationSec)}</span> : null}
                {m.kind === 'video' && (
                  <span className="tour-media-card__play" aria-hidden="true">
                    <Icon name="play" size={20} />
                  </span>
                )}
              </span>
              <span className="tour-media-card__body">
                <span className="tour-media-card__title">{m.width && m.height ? `${m.width}×${m.height}` : m.name}</span>
                <span className="tour-media-card__sub">{subtitle(m)}</span>
              </span>
            </Card>
          ))}
        </div>
      )}
      <MediaSheet item={open} onClose={() => setOpenId(null)} allowDelete />
    </Screen>
  );
}
