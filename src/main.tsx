import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import './core/theme/tokens.css';
import './app/global.css';
import './core/ui/ui.css';
import './core/ui/ui-forms.css';
import './core/ui/ui-overlays.css';
import { App } from './app/App';
import { runLiveUpdate } from './core/liveUpdate';
import { applyTheme } from './core/theme/theme';

// Apply the theme before the first paint to avoid a light flash in dark mode.
applyTheme();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root element missing');

void runLiveUpdate();

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
