import type { ReactNode } from 'react';
import { haptics } from '../haptics';
import { common, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { createStore, useStore } from '../store';
import { Button } from './Button';
import { Modal } from './overlays';

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 'danger' = red confirm (deletes); 'primary' default. */
  tone?: 'primary' | 'danger';
  icon?: IconName;
}

export interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

/** Controlled confirm dialog (use `confirmDialog()` for the promise-based version). */
export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel, tone = 'primary', icon, onConfirm, onCancel, loading }: ConfirmDialogProps) {
  const t = useT(common);
  return (
    <Modal
      open={open}
      onClose={onCancel}
      role="alertdialog"
      dismissible={!loading}
      title={
        <span className="confirm__title">
          {(icon || tone === 'danger') && (
            <span className={`confirm__icon confirm__icon--${tone}`}>
              <Icon name={icon ?? 'trash'} size={22} />
            </span>
          )}
          {title}
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading} block>
            {cancelLabel ?? t('action.cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} haptic={tone === 'danger' ? 'heavy' : 'medium'} onClick={onConfirm} loading={loading} block>
            {confirmLabel ?? t('action.confirm')}
          </Button>
        </>
      }
    >
      {message && <div className="confirm__message">{message}</div>}
    </Modal>
  );
}

interface PendingConfirm extends ConfirmOptions {
  id: number;
  resolve: (ok: boolean) => void;
}

const dialogStore = createStore<{ current: PendingConfirm | null; open: boolean }>({ current: null, open: false });
let dialogSeq = 0;

/**
 * Promise-based confirmation usable from anywhere (also non-React code):
 * `if (await confirmDialog({ title, message, tone: 'danger' })) remove();`
 * Requires <DialogHost/> (mounted once by App).
 */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  const prev = dialogStore.get().current;
  prev?.resolve(false);
  if (opts.tone === 'danger') void haptics.warning();
  return new Promise((resolve) => {
    dialogStore.set({ current: { ...opts, id: (dialogSeq += 1), resolve }, open: true });
  });
}

function settle(ok: boolean): void {
  const cur = dialogStore.get().current;
  if (!cur) return;
  cur.resolve(ok);
  dialogStore.set({ current: cur, open: false });
}

export function DialogHost() {
  const { current, open } = useStore(dialogStore);
  if (!current) return null;
  return (
    <ConfirmDialog
      key={current.id}
      open={open}
      title={current.title}
      message={current.message}
      confirmLabel={current.confirmLabel}
      cancelLabel={current.cancelLabel}
      tone={current.tone}
      icon={current.icon}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );
}
