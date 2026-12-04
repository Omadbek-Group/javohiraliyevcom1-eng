import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { common, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { useNetworkAvailable, useOnline } from '../network';
import { prefersReducedMotion } from '../theme/theme';
import { cx } from './cx';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  circle?: boolean;
  className?: string;
}

/** Shimmering placeholder block. Compose several to mirror the real layout. */
export function Skeleton({ width = '100%', height = 16, radius, circle, className }: SkeletonProps) {
  const style: CSSProperties = { width, height: circle ? width : height, borderRadius: circle ? '50%' : radius };
  return <span className={cx('skeleton', className)} style={style} aria-hidden="true" />;
}

/** Generic list skeleton: N rows with leading square + 2 text lines. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  const t = useT(common);
  return (
    <div className="skeleton-list" role="status" aria-label={t('a11y.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton-list__row" key={i}>
          <Skeleton width={48} height={48} radius={12} />
          <div className="skeleton-list__text">
            <Skeleton width="62%" height={14} />
            <Skeleton width="38%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Fallback while a lazy screen chunk loads. */
export function PageSkeleton() {
  const t = useT(common);
  return (
    <div className="page-skeleton" role="status" aria-label={t('a11y.loading')}>
      <div className="page-skeleton__bar">
        <Skeleton width={40} height={40} radius={12} />
        <Skeleton width="45%" height={20} />
      </div>
      <Skeleton height={148} radius={20} />
      <div className="page-skeleton__grid">
        <Skeleton height={108} radius={18} />
        <Skeleton height={108} radius={18} />
      </div>
      <SkeletonList rows={3} />
    </div>
  );
}

export interface EmptyStateProps {
  icon: IconName;
  title: ReactNode;
  description?: ReactNode;
  /** Primary action button(s). */
  action?: ReactNode;
  tone?: 'neutral' | 'warning' | 'danger';
  compact?: boolean;
}

export function EmptyState({ icon, title, description, action, tone = 'neutral', compact }: EmptyStateProps) {
  return (
    <div className={cx('empty', `empty--${tone}`, compact && 'empty--compact')}>
      <span className="empty__icon" aria-hidden="true">
        <Icon name={icon} size={compact ? 26 : 32} />
      </span>
      <h2 className="empty__title">{title}</h2>
      {description && <p className="empty__desc">{description}</p>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

export interface ProgressBarProps {
  /** REAL progress 0..1 from an actual operation. There is no indeterminate/fake mode by design. */
  value: number;
  label?: ReactNode;
  showPercent?: boolean;
  tone?: 'primary' | 'success' | 'navy';
}

export function ProgressBar({ value, label, showPercent = true, tone = 'primary' }: ProgressBarProps) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const pct = Math.round(v * 100);
  return (
    <div className="progress">
      {(label || showPercent) && (
        <div className="progress__head">
          {label && <span className="progress__label">{label}</span>}
          {showPercent && <span className="progress__pct">{pct}%</span>}
        </div>
      )}
      <div className={cx('progress__track', `progress__track--${tone}`)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span className="progress__fill" style={{ transform: `scaleX(${v})` }} />
      </div>
    </div>
  );
}

export interface AnimatedNumberProps {
  value: number;
  format: (n: number) => string;
  durationMs?: number;
  className?: string;
}

/** Counts from the previous value to the new one (results, totals). Respects reduced motion. */
export function AnimatedNumber({ value, format, durationMs = 650, className }: AnimatedNumberProps) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    if (!Number.isFinite(value)) return undefined;
    const from = Number.isFinite(fromRef.current) ? fromRef.current : 0;
    fromRef.current = value;
    if (prefersReducedMotion() || from === value) {
      setShown(value);
      return undefined;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - p) ** 3;
      setShown(from + (value - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);
  return (
    <span className={cx('num', className)} aria-live="polite">
      {format(shown)}
    </span>
  );
}

/** Slim banner shown by the App shell when the device is offline or offline mode is on. */
export function OfflineBanner() {
  const t = useT(common);
  const online = useOnline();
  const available = useNetworkAvailable();
  if (available) return null;
  return (
    <div className="offline-banner" role="status">
      <Icon name="offline" size={16} />
      <span>{online ? t('offline.mode') : t('offline.banner')}</span>
    </div>
  );
}

/** Mandatory notice for calculators / AI / camera measurements. */
export function Disclaimer({ kind, className }: { kind: 'engineering' | 'measurement' | 'ai'; className?: string }) {
  const t = useT(common);
  const key = ({ engineering: 'disclaimer.engineering', measurement: 'disclaimer.measurement', ai: 'disclaimer.ai' } as const)[kind];
  return (
    <aside className={cx('disclaimer', className)}>
      <Icon name="shield" size={18} />
      <p>{t(key)}</p>
    </aside>
  );
}

/** Inline notice box for honest "not configured / not available" states. */
export function Notice({ tone = 'info', icon, title, children, action }: { tone?: 'info' | 'warning' | 'danger' | 'success'; icon?: IconName; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const fallback: Record<string, IconName> = { info: 'info', warning: 'warning', danger: 'xCircle', success: 'checkCircle' };
  return (
    <div className={cx('notice', `notice--${tone}`)} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={icon ?? (fallback[tone] as IconName)} size={20} className="notice__icon" />
      <div className="notice__body">
        {title && <p className="notice__title">{title}</p>}
        {children && <div className="notice__text">{children}</div>}
        {action && <div className="notice__action">{action}</div>}
      </div>
    </div>
  );
}
