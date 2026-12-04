import { useEffect } from 'react';
import { haptics } from '../haptics';
import { Icon, type IconName } from '../icons';
import { createStore, useStore } from '../store';
import { cx } from './cx';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  /** Optional single action, e.g. "Ochish" after saving a file. */
  action?: { label: string; onPress: () => void };
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastOptions, 'message' | 'tone' | 'durationMs'>> {
  id: number;
  action?: ToastOptions['action'];
}

const toastStore = createStore<{ items: readonly ToastItem[] }>({ items: [] });
let seq = 0;
const MAX_VISIBLE = 3;
const ICONS: Readonly<Record<ToastTone, IconName>> = { info: 'info', success: 'checkCircle', warning: 'warning', error: 'xCircle' };

export function dismissToast(id: number): void {
  toastStore.set((s) => ({ items: s.items.filter((t) => t.id !== id) }));
}

/** Shows a toast from anywhere. Requires <ToastHost/> (mounted once by App). */
export function showToast(opts: ToastOptions | string): number {
  const o = typeof opts === 'string' ? { message: opts } : opts;
  const item: ToastItem = {
    id: (seq += 1),
    message: o.message,
    tone: o.tone ?? 'info',
    durationMs: o.durationMs ?? (o.action ? 5000 : 3200),
    action: o.action,
  };
  if (item.tone === 'error') void haptics.error();
  if (item.tone === 'success') void haptics.success();
  toastStore.set((s) => ({ items: [...s.items, item].slice(-MAX_VISIBLE) }));
  return item.id;
}

export const toast = {
  info: (message: string) => showToast({ message, tone: 'info' }),
  success: (message: string) => showToast({ message, tone: 'success' }),
  warning: (message: string) => showToast({ message, tone: 'warning' }),
  error: (message: string) => showToast({ message, tone: 'error' }),
  show: showToast,
};

function ToastView({ item }: { item: ToastItem }) {
  useEffect(() => {
    const t = setTimeout(() => dismissToast(item.id), item.durationMs);
    return () => clearTimeout(t);
  }, [item.id, item.durationMs]);
  return (
    <div className={cx('toast', `toast--${item.tone}`)} role={item.tone === 'error' ? 'alert' : 'status'}>
      <Icon name={ICONS[item.tone]} size={20} className="toast__icon" />
      <span className="toast__message">{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="toast__action"
          onClick={() => {
            item.action?.onPress();
            dismissToast(item.id);
          }}
        >
          {item.action.label}
        </button>
      )}
    </div>
  );
}

export function ToastHost({ aboveNav }: { aboveNav: boolean }) {
  const items = useStore(toastStore, (s) => s.items);
  return (
    <div className={cx('toast-host', aboveNav && 'toast-host--above-nav')} aria-live="polite">
      {items.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
    </div>
  );
}
