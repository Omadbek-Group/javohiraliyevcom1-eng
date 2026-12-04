import { useId, useRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { common, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { cx } from './cx';

interface FieldShellProps {
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

/** Label + control + hint/error wiring shared by all fields. */
function FieldShell({ id, label, hint, error, required, children, className }: FieldShellProps) {
  const t = useT(common);
  return (
    <div className={cx('field', error && 'field--error', className)}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
          {required && <span className="visually-hidden"> ({t('a11y.required')})</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="field__error" id={`${id}-msg`} role="alert">
          <Icon name="warning" size={14} /> {error}
        </p>
      ) : (
        hint && (
          <p className="field__hint" id={`${id}-msg`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string;
  icon?: IconName;
  /** Multi-line textarea. */
  multiline?: boolean;
  rows?: number;
}

export function TextField({ label, value, onChange, hint, error, icon, multiline, rows = 4, className, id, required, ...rest }: TextFieldProps) {
  const autoId = useId();
  const fid = id ?? autoId;
  const describedBy = error || hint ? `${fid}-msg` : undefined;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} required={required} className={className}>
      <div className={cx('field__control', multiline && 'field__control--multiline')}>
        {icon && <Icon name={icon} size={20} className="field__icon" />}
        {multiline ? (
          <textarea
            id={fid}
            className="field__input"
            value={value}
            rows={rows}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
          />
        ) : (
          <input
            id={fid}
            className="field__input"
            value={value}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            {...rest}
          />
        )}
      </div>
    </FieldShell>
  );
}

export interface NumberFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> {
  label?: ReactNode;
  /** Raw text as typed (keeps "1,5" while typing). Parse with validation.validateNumber / parseDecimal. */
  value: string;
  onChange: (raw: string) => void;
  /** Unit suffix, e.g. "m", "m²", "mm", "%". */
  unit?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Integer-only keyboard. */
  integer?: boolean;
}

/** Numeric input with decimal comma/point, unit suffix and validation message. */
export function NumberField({ label, value, onChange, unit, hint, error, integer, className, id, required, ...rest }: NumberFieldProps) {
  const autoId = useId();
  const fid = id ?? autoId;
  const ref = useRef<HTMLInputElement>(null);
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="field__control" onClick={() => ref.current?.focus()}>
        <input
          ref={ref}
          id={fid}
          className="field__input field__input--num"
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          autoComplete="off"
          enterKeyHint="next"
          value={value}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || hint ? `${fid}-msg` : undefined}
          required={required}
          // keep only characters that can form a number; validation reports the rest
          onChange={(e) => onChange(e.target.value.replace(integer ? /[^\d\s-]/g : /[^\d\s.,-]/g, ''))}
          {...rest}
        />
        {unit && <span className="field__unit">{unit}</span>}
      </div>
    </FieldShell>
  );
}

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmit?: () => void;
  className?: string;
  label?: string;
}

export function SearchField({ value, onChange, placeholder, autoFocus, onSubmit, className, label }: SearchFieldProps) {
  const t = useT(common);
  return (
    <form
      role="search"
      className={cx('search-field', className)}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      <Icon name="search" size={20} className="search-field__icon" />
      <input
        type="search"
        className="search-field__input"
        value={value}
        placeholder={placeholder ?? t('action.search')}
        aria-label={label ?? placeholder ?? t('action.search')}
        autoFocus={autoFocus}
        enterKeyHint="search"
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" className="search-field__clear" aria-label={t('action.clear')} onClick={() => onChange('')}>
          <Icon name="close" size={18} />
        </button>
      )}
    </form>
  );
}

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

export interface SelectProps<V extends string> extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  label?: ReactNode;
  value: V;
  options: readonly SelectOption<V>[];
  onChange: (value: V) => void;
  hint?: ReactNode;
  error?: string;
}

/** Native select (best accessibility + Android picker), styled to match fields. */
export function Select<V extends string>({ label, value, options, onChange, hint, error, className, id, required, ...rest }: SelectProps<V>) {
  const autoId = useId();
  const fid = id ?? autoId;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="field__control field__control--select">
        <select id={fid} className="field__input" value={value} required={required} onChange={(e) => onChange(e.target.value as V)} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={18} className="field__select-icon" />
      </div>
    </FieldShell>
  );
}
