import { HouseIllustration } from './HouseIllustration';

/**
 * Onboarding illustrations, drawn as vector scenes in the app's own visual language
 * (no stock images). Purely decorative: aria-hidden, no numbers that could read as results.
 */

const BRICK_W = 26;
const BRICK_H = 11;
const GAP = 3;
const WALL_X = 22;
const WALL_Y = 66;
const ROWS = 8;
const COLS = 5;

function BrickWall() {
  const bricks = [];
  for (let r = 0; r < ROWS; r += 1) {
    const offset = r % 2 === 0 ? 0 : -(BRICK_W + GAP) / 2;
    for (let c = 0; c <= COLS; c += 1) {
      const x = WALL_X + offset + c * (BRICK_W + GAP);
      const y = WALL_Y + r * (BRICK_H + GAP);
      const left = Math.max(x, WALL_X);
      const right = Math.min(x + BRICK_W, WALL_X + COLS * (BRICK_W + GAP) - GAP);
      if (right - left > 4) bricks.push(<rect key={`${r}-${c}`} className={(r + c) % 3 === 0 ? 'ill-brick ill-brick--alt' : 'ill-brick'} x={left} y={y} width={right - left} height={BRICK_H} rx={1.5} />);
    }
  }
  return <g>{bricks}</g>;
}

export function CalcIllustration() {
  const wallRight = WALL_X + COLS * (BRICK_W + GAP) - GAP;
  const wallBottom = WALL_Y + ROWS * (BRICK_H + GAP) - GAP;
  return (
    <svg viewBox="0 0 240 210" className="ill" aria-hidden="true" focusable="false">
      <ellipse className="ill-ground" cx="120" cy="190" rx="104" ry="12" />
      <BrickWall />
      {/* width dimension line */}
      <g className="ill-dim">
        <line x1={WALL_X} y1={WALL_Y - 14} x2={wallRight} y2={WALL_Y - 14} />
        <line x1={WALL_X} y1={WALL_Y - 20} x2={WALL_X} y2={WALL_Y - 8} />
        <line x1={wallRight} y1={WALL_Y - 20} x2={wallRight} y2={WALL_Y - 8} />
        {/* height dimension line */}
        <line x1={WALL_X - 10} y1={WALL_Y} x2={WALL_X - 10} y2={wallBottom} />
        <line x1={WALL_X - 16} y1={WALL_Y} x2={WALL_X - 4} y2={WALL_Y} />
        <line x1={WALL_X - 16} y1={wallBottom} x2={WALL_X - 4} y2={wallBottom} />
      </g>
      {/* calculator card */}
      <g transform="translate(140 74)">
        <rect className="ill-card" width="80" height="104" rx="14" />
        <rect className="ill-screen" x="10" y="10" width="60" height="22" rx="6" />
        <rect className="ill-screen-line" x="34" y="19" width="28" height="5" rx="2.5" />
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => (
            <rect
              key={`${row}-${col}`}
              className={row === 2 && col === 2 ? 'ill-key ill-key--accent' : 'ill-key'}
              x={10 + col * 21}
              y={42 + row * 20}
              width="17"
              height="15"
              rx="4"
            />
          )),
        )}
      </g>
    </svg>
  );
}

export function StudioIllustration() {
  return <HouseIllustration />;
}

export function ScanIllustration() {
  return (
    <svg viewBox="0 0 240 210" className="ill" aria-hidden="true" focusable="false">
      <ellipse className="ill-ground" cx="120" cy="192" rx="80" ry="10" />
      <rect className="ill-phone" x="66" y="14" width="108" height="176" rx="18" />
      <rect className="ill-phone-screen" x="74" y="28" width="92" height="150" rx="10" />
      {/* room corner in perspective */}
      <g className="ill-room">
        <line x1="120" y1="40" x2="120" y2="128" />
        <line x1="120" y1="128" x2="76" y2="160" />
        <line x1="120" y1="128" x2="164" y2="160" />
        <line x1="120" y1="40" x2="76" y2="30" />
        <line x1="120" y1="40" x2="164" y2="30" />
      </g>
      <polygon className="ill-window-pane" points="136,64 156,58 156,96 136,98" />
      {/* measurement line with end points */}
      <line className="ill-measure" x1="84" y1="146" x2="118" y2="122" />
      <circle className="ill-measure-dot" cx="84" cy="146" r="4" />
      <circle className="ill-measure-dot" cx="118" cy="122" r="4" />
      {/* scan frame corners */}
      <g className="ill-frame">
        <path d="M82 44v-8h10" />
        <path d="M158 44v-8h-10" />
        <path d="M82 166v8h10" />
        <path d="M158 166v8h-10" />
      </g>
      <rect className="ill-scanline" x="80" y="40" width="80" height="3" rx="1.5" />
      <circle className="ill-phone-cam" cx="120" cy="21" r="2.5" />
    </svg>
  );
}

const BARS = [46, 70, 58, 88, 64];

export function CostsIllustration() {
  return (
    <svg viewBox="0 0 240 210" className="ill" aria-hidden="true" focusable="false">
      <ellipse className="ill-ground" cx="120" cy="192" rx="100" ry="10" />
      <rect className="ill-card" x="26" y="30" width="140" height="150" rx="16" />
      <rect className="ill-screen-line" x="42" y="46" width="56" height="7" rx="3.5" />
      <rect className="ill-line-soft" x="42" y="60" width="86" height="5" rx="2.5" />
      {BARS.map((h, i) => (
        <rect key={h} className={i === 3 ? 'ill-bar ill-bar--accent' : 'ill-bar'} x={44 + i * 22} y={164 - h} width="14" height={h} rx="4" />
      ))}
      <line className="ill-axis" x1="38" y1="166" x2="154" y2="166" />
      {/* coins */}
      <g transform="translate(176 104)">
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(0 ${60 - i * 12})`}>
            <ellipse className="ill-coin-side" cx="22" cy="6" rx="22" ry="8" />
            <ellipse className="ill-coin" cx="22" cy="0" rx="22" ry="8" />
          </g>
        ))}
      </g>
      {/* check badge */}
      <circle className="ill-badge" cx="166" cy="40" r="18" />
      <path className="ill-badge-check" d="M158 40l6 6 11-12" />
    </svg>
  );
}
