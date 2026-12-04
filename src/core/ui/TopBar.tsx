import type { ReactNode } from 'react';
import { common, useT } from '../i18n';
import { handleBack } from '../router/router';
import { IconButton } from './Button';
import { cx } from './cx';

export interface TopBarProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Show the back arrow (default true). Uses the same path as Android back (overlays first). */
  back?: boolean;
  /** Custom back action; default = router back. */
  onBack?: () => void;
  /** Right-side actions (IconButtons). */
  actions?: ReactNode;
  /** Large title under the bar row (hub screens). */
  large?: boolean;
  transparent?: boolean;
  className?: string;
}

/** Sticky screen header that respects the Android status-bar safe area. */
export function TopBar({ title, subtitle, back = true, onBack, actions, large, transparent, className }: TopBarProps) {
  const t = useT(common);
  return (
    <header className={cx('topbar', transparent && 'topbar--transparent', large && 'topbar--large', className)}>
      <div className="topbar__row">
        {back && <IconButton icon="back" label={t('action.back')} onClick={onBack ?? handleBack} className="topbar__back" />}
        {!large && (
          <div className="topbar__titles">
            {title && <h1 className="topbar__title">{title}</h1>}
            {subtitle && <p className="topbar__subtitle">{subtitle}</p>}
          </div>
        )}
        {large && <span className="topbar__spacer" />}
        {actions && <div className="topbar__actions">{actions}</div>}
      </div>
      {large && (title || subtitle) && (
        <div className="topbar__large">
          {title && <h1 className="topbar__large-title">{title}</h1>}
          {subtitle && <p className="topbar__subtitle">{subtitle}</p>}
        </div>
      )}
    </header>
  );
}
