import { useEffect, useState, type ReactNode } from 'react';
import { isBackendConfigured } from '../../core/api';
import { formatDuration } from '../../core/format';
import { useT } from '../../core/i18n';
import { navigate } from '../../core/router';
import { Button, EmptyState, Notice, PageSkeleton, Spinner } from '../../core/ui';
import { aiErrorMessage, fetchAiStatus } from './api';
import { aiI18n } from './i18n';
import type { AiStatus } from './types';

/**
 * Renders children only when the backend is set up for `need`; otherwise an honest setup notice.
 * Status is checked once per mount (the server answers in milliseconds).
 */
export function AiGate({ need, children }: { need: keyof AiStatus; children: ReactNode }) {
  const t = useT(aiI18n);
  const [state, setState] = useState<{ status: AiStatus | null; error: unknown }>({ status: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isBackendConfigured()) return;
    const ctrl = new AbortController();
    setState({ status: null, error: null });
    fetchAiStatus(ctrl.signal).then(
      (status) => setState({ status, error: null }),
      (error: unknown) => !ctrl.signal.aborted && setState({ status: null, error }),
    );
    return () => ctrl.abort();
  }, [attempt]);

  if (!isBackendConfigured())
    return <EmptyState icon="server" tone="warning" title={t('status.serverTitle')} description={t('status.serverBody')} action={<Button onClick={() => navigate('settings')}>{t('status.openSettings')}</Button>} />;
  if (state.error)
    return <EmptyState icon="warning" tone="danger" title={t('status.failedTitle')} description={aiErrorMessage(state.error)} action={<Button icon="refresh" onClick={() => setAttempt((a) => a + 1)}>{t('status.retry')}</Button>} />;
  if (!state.status) return <PageSkeleton />;
  if (!state.status[need]) {
    const [title, body] = need === 'architect' ? (['status.architectKeyTitle', 'status.architectKeyBody'] as const) : (['status.remontKeyTitle', 'status.remontKeyBody'] as const);
    return <EmptyState icon="sparkles" tone="warning" title={t(title)} description={t(body)} />;
  }
  return <>{children}</>;
}

/** Real elapsed time while a long request runs (no fake progress). */
export function Waiting({ title, hint, onCancel }: { title: string; hint: string; onCancel: () => void }) {
  const t = useT(aiI18n);
  const [start] = useState(Date.now);
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="stack text-center" role="status">
      <Spinner />
      <p className="text-title">{title}</p>
      <p className="text-muted">{hint}</p>
      <p className="text-caption">{t('waiting.elapsed', { time: formatDuration(Math.round((now - start) / 1000)) })}</p>
      <Notice>{t('waiting.keepOpen')}</Notice>
      <Button variant="outline" onClick={onCancel}>{t('waiting.cancel')}</Button>
    </div>
  );
}
