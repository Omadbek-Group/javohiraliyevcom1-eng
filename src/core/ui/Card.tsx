import type { HTMLAttributes, ReactNode } from 'react';
import { haptics } from '../haptics';
import { Icon, type IconName } from '../icons';
import { cx } from './cx';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** Makes the whole card a pressable button (press animation + haptic). */
  onPress?: () => void;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'default' | 'navy' | 'primary' | 'soft' | 'outline';
  children?: ReactNode;
}

export function Card({ onPress, padding = 'md', tone = 'default', className, children, ...rest }: CardProps) {
  const cls = cx('card', `card--pad-${padding}`, `card--${tone}`, onPress && 'card--pressable', className);
  if (onPress) {
    return (
      <button
        type="button"
        className={cls}
        onClick={() => {
          void haptics.tap();
          onPress();
        }}
        {...(rest as HTMLAttributes<HTMLButtonElement>)}
      >
        {children}
      </button>
    );
  }
  return (
    <div className={cls} {...(rest as HTMLAttributes<HTMLDivElement>)}>
      {children}
    </div>
  );
}

export interface ListItemProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: IconName;
  /** Custom leading node (thumbnail, avatar) instead of an icon. */
  leading?: ReactNode;
  /** Right side value text or node (e.g. "Oʻzbekcha", a Switch). */
  trailing?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  className?: string;
}

/** Settings-style row. Becomes a button when `onPress` is set. */
export function ListItem({ title, subtitle, icon, leading, trailing, chevron, danger, onPress, disabled, className }: ListItemProps) {
  const body = (
    <>
      {leading ?? (icon && (
        <span className="list-item__icon" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      ))}
      <span className="list-item__text">
        <span className="list-item__title">{title}</span>
        {subtitle && <span className="list-item__subtitle">{subtitle}</span>}
      </span>
      {trailing != null && <span className="list-item__trailing">{trailing}</span>}
      {(chevron ?? Boolean(onPress)) && <Icon name="chevronRight" size={18} className="list-item__chevron" />}
    </>
  );
  const cls = cx('list-item', danger && 'list-item--danger', onPress && 'list-item--pressable', className);
  if (!onPress) return <div className={cls}>{body}</div>;
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled}
      onClick={() => {
        void haptics.tap();
        onPress();
      }}
    >
      {body}
    </button>
  );
}

/** Groups ListItems in one rounded surface with hairline separators. */
export function ListGroup({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('list-group', className)}>
      {title && <h2 className="section-title">{title}</h2>}
      <div className="list-group__body">{children}</div>
    </section>
  );
}

/** Section heading with optional trailing action ("Hammasi"). */
export function SectionHeader({ title, action, onAction }: { title: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="section-header">
      <h2 className="section-title">{title}</h2>
      {action && onAction && (
        <button type="button" className="section-header__action" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}
