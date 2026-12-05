import type { ReactNode } from 'react';
import { haptics } from '../../../core/haptics';
import { Icon, type IconName } from '../../../core/icons';
import { cx } from '../../../core/ui';

export interface ChoiceItem<V extends string> {
  value: V;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: IconName;
  /** Short text badge instead of an icon (language codes). */
  mark?: string;
}

interface ChoiceListProps<V extends string> {
  label: string;
  items: readonly ChoiceItem<V>[];
  value: V | null;
  onChange: (value: V) => void;
}

/** Large radio cards used for language and role pickers (onboarding + settings). */
export function ChoiceList<V extends string>({ label, items, value, onChange }: ChoiceListProps<V>) {
  return (
    <div className="shell-choices" role="radiogroup" aria-label={label}>
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={cx('shell-choice', selected && 'is-selected')}
            onClick={() => {
              void haptics.select();
              onChange(item.value);
            }}
          >
            <span className="shell-choice__lead" aria-hidden="true">
              {item.icon ? <Icon name={item.icon} size={22} /> : <span className="shell-choice__mark">{item.mark}</span>}
            </span>
            <span className="shell-choice__text">
              <span className="shell-choice__title">{item.title}</span>
              {item.subtitle && <span className="shell-choice__subtitle">{item.subtitle}</span>}
            </span>
            <span className="shell-choice__radio" aria-hidden="true">
              {selected && <Icon name="check" size={16} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
