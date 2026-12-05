import { cx } from '../../../core/ui';

/**
 * Isometric house drawn from the same geometry rules as our 3D models
 * (8 × 6 m footprint, 4 m walls, gable roof). Used as the static fallback for
 * the home banner (low graphics / no WebGL / no template) and on onboarding.
 * Colors come from tokens through the .ill-* classes (light + dark aware).
 */
export function HouseIllustration({ onNavy, orbit = true, className }: { onNavy?: boolean; orbit?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 240 210"
      className={cx('ill', onNavy && 'ill--on-navy', className)}
      aria-hidden="true"
      focusable="false"
    >
      <polygon className="ill-ground" points="120,100 206.6,150 137.3,190 50.7,140" />
      {orbit && <path className="ill-orbit ill-orbit--back" d="M28 150 A100 30 0 0 1 222 150" />}
      {/* front-left wall (y = 6) */}
      <polygon className="ill-wall" points="68,140 137.3,180 137.3,140 68,100" />
      {/* right wall (x = 8) with its gable */}
      <polygon className="ill-wall-shade" points="189.3,150 137.3,180 137.3,140 189.3,110" />
      <polygon className="ill-wall-shade" points="189.3,110 137.3,140 163.3,95" />
      {/* roof slope facing the viewer + ridge edge */}
      <polygon className="ill-roof" points="68,100 137.3,140 163.3,95 94,55" />
      <polyline className="ill-roof-edge" points="64,98 137.3,142 193,108" />
      <line className="ill-roof-edge" x1="94" y1="55" x2="163.3" y2="95" />
      {/* windows, front */}
      <polygon className="ill-glass" points="75,132 87.1,139 87.1,125 75,118" />
      <polygon className="ill-glass" points="114.8,155 126.9,162 126.9,148 114.8,141" />
      {/* door */}
      <polygon className="ill-door" points="95.8,156 106.1,162 106.1,140 95.8,134" />
      {/* windows, side */}
      <polygon className="ill-glass ill-glass--side" points="176.3,145.5 163.3,153 163.3,139 176.3,131.5" />
      <polygon className="ill-glass ill-glass--side" points="154.6,158 144.2,164 144.2,150 154.6,144" />
      {orbit && (
        <>
          <path className="ill-orbit" d="M222 150 A100 30 0 0 1 28 150" />
          <path className="ill-orbit-head" d="M33 141 28 150l9 3" />
        </>
      )}
    </svg>
  );
}
