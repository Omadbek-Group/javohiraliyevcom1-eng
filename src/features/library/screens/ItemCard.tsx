import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../../../core/icons';
import { Card, Skeleton, cx } from '../../../core/ui';
import { getFurnitureThumbnail, getMaterialThumbnail } from '../api';

type ThumbState = { status: 'idle' | 'loading' } | { status: 'ready'; url: string } | { status: 'failed' };

/** Requests the cached thumbnail only once the card scrolls into view (weak phones render few at a time). */
function useLazyThumbnail(kind: 'furniture' | 'material', id: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ThumbState>({ status: 'idle' });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let cancelled = false;
    const load = () => {
      setState({ status: 'loading' });
      const p = kind === 'furniture' ? getFurnitureThumbnail(id) : getMaterialThumbnail(id);
      p.then(
        (url) => !cancelled && setState({ status: 'ready', url }),
        () => !cancelled && setState({ status: 'failed' }),
      );
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return () => {
        cancelled = true;
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [kind, id]);

  return { ref, state };
}

interface Props {
  kind: 'furniture' | 'material';
  id: string;
  name: string;
  meta: string;
  icon: IconName;
  /** Swatch color shown under a material thumbnail while it renders. */
  swatch?: string;
  onPress: () => void;
}

export function ItemCard({ kind, id, name, meta, icon, swatch, onPress }: Props) {
  const { ref, state } = useLazyThumbnail(kind, id);
  return (
    <Card padding="none" className={cx('lib-card', `lib-card--${kind}`)} onPress={onPress} aria-label={`${name}, ${meta}`}>
      <div ref={ref} className="lib-card__thumb" style={swatch ? { backgroundColor: swatch } : undefined} aria-hidden="true">
        {state.status === 'ready' && <img src={state.url} alt="" draggable={false} decoding="async" />}
        {(state.status === 'idle' || state.status === 'loading') && !swatch && <Skeleton className="lib-card__skeleton" width="100%" height="100%" radius={0} />}
        {state.status === 'failed' && <Icon name={icon} size={32} className="lib-card__fallback" />}
      </div>
      <span className="lib-card__body">
        <span className="lib-card__name">{name}</span>
        <span className="lib-card__meta">{meta}</span>
      </span>
    </Card>
  );
}
