import { Component, type ErrorInfo, type ReactNode } from 'react';
import { common, translate } from '../i18n';
import { goBack } from '../router/router';
import { Button } from './Button';
import { EmptyState } from './feedback';

interface Props {
  children: ReactNode;
  /** Changing this key resets the boundary (e.g. route key). */
  resetKey?: string;
}
interface State {
  error: Error | null;
}

/** Per-screen crash guard: shows a friendly message with retry/back instead of a white screen. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept for debugging in dev tools; no telemetry is sent anywhere.
    if (import.meta.env.DEV) console.error('[USTA360] screen crashed', error, info.componentStack);
  }

  override componentDidUpdate(prev: Props): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="screen-error">
        <EmptyState
          icon="warning"
          tone="danger"
          title={translate(common, 'error.screenCrashed')}
          description={translate(common, 'error.generic')}
          action={
            <>
              <Button icon="refresh" onClick={() => this.setState({ error: null })}>
                {translate(common, 'action.retry')}
              </Button>
              <Button variant="secondary" icon="back" onClick={() => goBack()}>
                {translate(common, 'action.back')}
              </Button>
            </>
          }
        />
      </div>
    );
  }
}
