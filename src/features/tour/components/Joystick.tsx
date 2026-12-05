import { useRef, useState, type PointerEvent } from 'react';
import { haptics } from '../../../core/haptics';
import { Icon } from '../../../core/icons';

interface JoystickProps {
  label: string;
  /** x right, y forward; both −1..1. */
  onChange: (x: number, y: number) => void;
  disabled?: boolean;
}

const RADIUS = 48;

/** Virtual thumb stick (left hand). Uses pointer capture so it works together with the look area. */
export function Joystick({ label, onChange, disabled }: JoystickProps) {
  const base = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (e: PointerEvent) => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onChange(dx / RADIUS, -dy / RADIUS);
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={base}
      className="tour-joystick"
      role="application"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onPointerDown={(e) => {
        if (disabled || active.current !== null) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        void haptics.tap();
        update(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === active.current) update(e);
      }}
      onPointerUp={(e) => {
        if (e.pointerId === active.current) end();
      }}
      onPointerCancel={(e) => {
        if (e.pointerId === active.current) end();
      }}
    >
      <span className="tour-joystick__knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}>
        <Icon name="move" size={20} />
      </span>
    </div>
  );
}
