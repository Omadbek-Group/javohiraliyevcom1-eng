import type { CSSProperties } from 'react';

/**
 * USTA360 brand. Mark = house with a 360° orbit sweep. House strokes use `--logo-ink`
 * (navy on light, white on dark), orbit and door use the brand orange.
 */
export interface LogoMarkProps {
  size?: number;
  /** Force colors on a colored background (e.g. splash on navy). */
  tone?: 'auto' | 'onDark';
  className?: string;
  title?: string;
}

export function LogoMark({ size = 40, tone = 'auto', className, title }: LogoMarkProps) {
  const ink = tone === 'onDark' ? '#FFFFFF' : 'var(--logo-ink, var(--c-text))';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d="M12.5 22.5 24 12.5l11.5 10" stroke={ink} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 20.2V33.5h16V20.2" stroke={ink} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="21.4" y="25.6" width="5.2" height="7.9" rx="1.2" fill="#F26A1B" />
      <path
        className="logo-orbit"
        d="M11.8 26A19 6.5 0 1 0 36.2 26"
        stroke="#F26A1B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M40.3 24.2 36.2 26l2.5 3.7" stroke="#F26A1B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export interface LogoProps extends LogoMarkProps {
  /** Wordmark font size in px (mark scales with it). */
  textSize?: number;
  showMark?: boolean;
}

/** Full lockup: mark + "USTA360" wordmark ("360" in brand orange). */
export function Logo({ textSize = 24, showMark = true, tone = 'auto', className, title = 'USTA360' }: LogoProps) {
  const style: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: Math.round(textSize * 0.28),
    fontFamily: 'var(--font)',
    fontWeight: 800,
    fontSize: textSize,
    letterSpacing: '-0.03em',
    lineHeight: 1,
    color: tone === 'onDark' ? '#FFFFFF' : 'var(--logo-ink, var(--c-text))',
  };
  return (
    <span className={className} style={style} role="img" aria-label={title}>
      {showMark && <LogoMark size={Math.round(textSize * 1.55)} tone={tone} />}
      <span aria-hidden="true">
        USTA<span style={{ color: '#F26A1B' }}>360</span>
      </span>
    </span>
  );
}
