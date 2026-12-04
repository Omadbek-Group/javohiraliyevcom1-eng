import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { haptics } from '../haptics';
import { Icon, type IconName } from '../icons';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'navy';
export type ButtonSize = 'sm' | 'md' | 'lg';
export type HapticKind = 'tap' | 'medium' | 'heavy' | 'select' | 'none';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
  /** Full width. */
  block?: boolean;
  haptic?: HapticKind;
  children?: ReactNode;
}

const fire = (kind: HapticKind): void => {
  if (kind !== 'none') void haptics[kind]();
};

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg className={cx('spinner', className)} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, loading = false, block = false, haptic = 'tap', className, disabled, onClick, children, type = 'button', ...rest },
  ref,
) {
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (loading) return;
    fire(haptic);
    onClick?.(e);
  };
  const iconSize = size === 'sm' ? 18 : 20;
  return (
    <button
      ref={ref}
      type={type}
      className={cx('btn', `btn--${variant}`, `btn--${size}`, block && 'btn--block', loading && 'is-loading', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={handleClick}
      {...rest}
    >
      {loading ? <Spinner size={iconSize} /> : icon && <Icon name={icon} size={iconSize} />}
      {children != null && <span className="btn__label">{children}</span>}
      {iconRight && !loading && <Icon name={iconRight} size={iconSize} />}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Required accessible name (also used as tooltip). */
  label: string;
  variant?: 'plain' | 'soft' | 'solid' | 'outline' | 'overlay';
  size?: 'sm' | 'md' | 'lg';
  /** Small dot/count badge (e.g. unread notifications). */
  badge?: number | boolean;
  active?: boolean;
  haptic?: HapticKind;
}

/** Square 44px+ touch target with a single icon. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'plain', size = 'md', badge, active, haptic = 'tap', className, onClick, type = 'button', ...rest },
  ref,
) {
  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 26 : 22;
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active ?? undefined}
      className={cx('icon-btn', `icon-btn--${variant}`, `icon-btn--${size}`, active && 'is-active', className)}
      onClick={(e) => {
        fire(haptic);
        onClick?.(e);
      }}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
      {badge ? (
        <span className="icon-btn__badge" aria-hidden="true">
          {typeof badge === 'number' ? (badge > 99 ? '99+' : badge) : ''}
        </span>
      ) : null}
    </button>
  );
});
