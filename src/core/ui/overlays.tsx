import { useEffect, useId, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { common, useT } from '../i18n';
import { useBackHandler } from '../router/hooks';
import { prefersReducedMotion } from '../theme/theme';
import { IconButton } from './Button';
import { cx } from './cx';

const EXIT_MS = 220;

/** Keeps an overlay mounted while its exit animation plays. */
function usePresence(open: boolean): { mounted: boolean; closing: boolean } {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    if (!mounted) return undefined;
    const t = setTimeout(() => setMounted(false), prefersReducedMotion() ? 0 : EXIT_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);
  return { mounted: mounted || open, closing: mounted && !open };
}

/** Focus the panel on open; restore previous focus on close; Escape closes. */
function useDialogFocus(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => panelRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  return panelRef;
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** Footer actions pinned at the bottom (buttons). */
  footer?: ReactNode;
  /** 'auto' = content height (max 90%), 'full' = full height. */
  height?: 'auto' | 'full';
}

/** Bottom sheet: swipe down on the handle/header to close; Android back closes it. */
export function Sheet({ open, onClose, title, children, footer, height = 'auto' }: SheetProps) {
  const t = useT(common);
  const { mounted, closing } = usePresence(open);
  const panelRef = useDialogFocus(open, onClose);
  const titleId = useId();
  const drag = useRef<{ startY: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);
  useBackHandler(() => onClose(), open);

  if (!mounted) return null;
  const onDown = (e: RPointerEvent) => {
    drag.current = { startY: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.startY);
    setDy(drag.current.dy);
  };
  const onUp = () => {
    const moved = drag.current?.dy ?? 0;
    drag.current = null;
    setDy(0);
    if (moved > 96) onClose();
  };

  return createPortal(
    <div className={cx('overlay', closing && 'is-closing')}>
      <div className="overlay__scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={cx('sheet', height === 'full' && 'sheet--full')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
      >
        <div className="sheet__grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="sheet__handle" aria-label={t('a11y.dragHandle')} />
          {title && (
            <div className="sheet__header">
              <h2 id={titleId} className="sheet__title">
                {title}
              </h2>
              <IconButton icon="close" label={t('action.close')} size="sm" variant="soft" onClick={onClose} />
            </div>
          )}
        </div>
        <div className="sheet__body">{children}</div>
        {footer && <div className="sheet__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Prevent closing by scrim tap (e.g. while an operation runs). */
  dismissible?: boolean;
  role?: 'dialog' | 'alertdialog';
}

/** Centered dialog. */
export function Modal({ open, onClose, title, children, footer, dismissible = true, role = 'dialog' }: ModalProps) {
  const { mounted, closing } = usePresence(open);
  const close = () => {
    if (dismissible) onClose();
  };
  const panelRef = useDialogFocus(open, close);
  const titleId = useId();
  useBackHandler(() => close(), open);
  if (!mounted) return null;
  return createPortal(
    <div className={cx('overlay overlay--center', closing && 'is-closing')}>
      <div className="overlay__scrim" onClick={close} aria-hidden="true" />
      <div ref={panelRef} className="modal" role={role} aria-modal="true" aria-labelledby={title ? titleId : undefined} tabIndex={-1}>
        {title && (
          <h2 id={titleId} className="modal__title">
            {title}
          </h2>
        )}
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
