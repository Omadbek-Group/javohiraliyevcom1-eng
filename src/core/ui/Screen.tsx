import type { ReactNode } from 'react';
import { common, useT } from '../i18n';
import { cx } from './cx';
import { EmptyState } from './feedback';
import { TopBar, type TopBarProps } from './TopBar';

export interface ScreenProps extends Omit<TopBarProps, 'className'> {
  children: ReactNode;
  /** Sticky bottom action area (primary buttons), above the Android gesture bar. */
  footer?: ReactNode;
  /** Remove side padding (full-bleed 3D canvases, maps). */
  bleed?: boolean;
  /** Hide the TopBar entirely (custom headers, e.g. home). */
  noTopBar?: boolean;
  className?: string;
}

/**
 * Standard screen layout: TopBar + content column (max 720px, centered on tablets) + optional footer.
 * Every feature screen should start from this to keep spacing rhythm consistent.
 */
export function Screen({ children, footer, bleed, noTopBar, className, ...bar }: ScreenProps) {
  return (
    <div className={cx('screen', footer != null && 'screen--with-footer', className)}>
      {!noTopBar && <TopBar {...bar} />}
      <main className={cx('screen__content', bleed && 'screen__content--bleed')}>{children}</main>
      {footer && <div className="screen__footer">{footer}</div>}
    </div>
  );
}

/** Temporary screen used by feature stubs until the owning agent ships the real one. */
export function ScreenPlaceholder({ title }: { title: string }) {
  const t = useT(common);
  return (
    <Screen title={title}>
      <EmptyState icon="hammer" title={t('placeholder.title')} description={t('placeholder.body')} />
    </Screen>
  );
}
