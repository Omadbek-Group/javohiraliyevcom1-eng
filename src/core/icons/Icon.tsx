import { memo, type CSSProperties } from 'react';
import { ICON_PATHS, type IconName } from './paths';

export interface IconProps {
  name: IconName;
  /** Pixel size (default 24). The stroke stays visually consistent: 1.75 at 24px. */
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
  /** Accessible label. Omit for decorative icons (then aria-hidden). */
  label?: string;
}

/** The single stroke icon component for the whole app: <Icon name="brick" />. Color = currentColor. */
export const Icon = memo(function Icon({ name, size = 24, strokeWidth = 1.75, className, style, label }: IconProps) {
  const paths = ICON_PATHS[name] as readonly string[];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `icon ${className}` : 'icon'}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
});

export type { IconName } from './paths';
export { ICON_NAMES } from './paths';
