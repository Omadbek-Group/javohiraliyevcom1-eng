import { useId, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { haptics } from '../haptics';
import { Icon, type IconName } from '../icons';
import { cx } from './cx';

export interface Choice<V extends string> {
  value: V;
  label: ReactNode;
  icon?: IconName;
  /** Accessible label when `label` is not plain text. */
  ariaLabel?: string;
}

function arrowNav<V extends string>(e: KeyboardEvent, options: readonly Choice<V>[], value: V, onChange: (v: V) => void) {
  const i = options.findIndex((o) => o.value === value);
  const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!delta) return;
  e.preventDefault();
  const next = options[(i + delta + options.length) % options.length];
  if (next) onChange(next.value);
}

export interface SegmentedProps<V extends string> {
  options: readonly Choice<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  size?: 'sm' | 'md';
  block?: boolean;
}

/** 2–4 mutually exclusive options in one pill (e.g. 2D | 3D, Kunduzgi | Tungi). */
export function Segmented<V extends string>({ options, value, onChange, label, size = 'md', block }: SegmentedProps<V>) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const style = { '--seg-count': options.length, '--seg-index': idx } as CSSProperties;
  const pick = (v: V) => {
    if (v === value) return;
    void haptics.select();
    onChange(v);
  };
  return (
    <div className={cx('segmented', `segmented--${size}`, block && 'segmented--block')} role="radiogroup" aria-label={label} style={style} onKeyDown={(e) => arrowNav(e, options, value, pick)}>
      <span className="segmented__thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.ariaLabel}
          tabIndex={o.value === value ? 0 : -1}
          className={cx('segmented__item', o.value === value && 'is-active')}
          onClick={() => pick(o.value)}
        >
          {o.icon && <Icon name={o.icon} size={18} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface TabsProps<V extends string> {
  options: readonly (Choice<V> & { count?: number })[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  /** 'pill' = orange chips (filters, design reference); 'underline' = classic tabs. */
  variant?: 'pill' | 'underline';
}

/** Horizontally scrollable tab bar. Content panels are rendered by the caller. */
export function Tabs<V extends string>({ options, value, onChange, label, variant = 'pill' }: TabsProps<V>) {
  const pick = (v: V) => {
    if (v === value) return;
    void haptics.select();
    onChange(v);
  };
  return (
    <div className={cx('tabs', `tabs--${variant}`)} role="tablist" aria-label={label} onKeyDown={(e) => arrowNav(e, options, value, pick)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className={cx('tabs__item', o.value === value && 'is-active')}
          onClick={() => pick(o.value)}
        >
          {o.icon && <Icon name={o.icon} size={18} />}
          {o.label}
          {o.count != null && <span className="tabs__count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export interface SliderProps {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Formatted value shown at the right of the label, e.g. "5%". */
  valueText?: string;
  hint?: ReactNode;
}

export function Slider({ label, value, min, max, step = 1, onChange, valueText, hint }: SliderProps) {
  const id = useId();
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className="slider">
      <div className="slider__head">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        <output htmlFor={id} className="slider__value">
          {valueText ?? value}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="slider__input"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        style={{ '--fill': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => void haptics.select()}
      />
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Visually hide the label (e.g. when used as a ListItem trailing). */
  hideLabel?: boolean;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, hideLabel = true, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={hideLabel ? label : undefined}
      disabled={disabled}
      className={cx('switch', checked && 'is-on')}
      onClick={(e) => {
        e.stopPropagation();
        void haptics.select();
        onChange(!checked);
      }}
    >
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" />
      </span>
      {!hideLabel && <span className="switch__label">{label}</span>}
    </button>
  );
}

export interface ChipProps {
  label: ReactNode;
  selected?: boolean;
  icon?: IconName;
  onPress?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}

/** Filter / choice chip. Selected = orange. */
export function Chip({ label, selected, icon, onPress, onRemove, removeLabel }: ChipProps) {
  const content = (
    <>
      {icon && <Icon name={icon} size={16} />}
      <span>{label}</span>
    </>
  );
  return (
    <span className={cx('chip', selected && 'is-selected')}>
      {onPress ? (
        <button
          type="button"
          className="chip__main"
          aria-pressed={selected}
          onClick={() => {
            void haptics.select();
            onPress();
          }}
        >
          {content}
        </button>
      ) : (
        <span className="chip__main">{content}</span>
      )}
      {onRemove && (
        <button type="button" className="chip__remove" aria-label={removeLabel} onClick={onRemove}>
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  );
}

export type BadgeTone = 'neutral' | 'primary' | 'navy' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({ children, tone = 'neutral', icon }: { children: ReactNode; tone?: BadgeTone; icon?: IconName }) {
  return (
    <span className={cx('badge', `badge--${tone}`)}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}
