import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import './core/theme/tokens.css';
import './app/global.css';
import './core/ui/ui.css';
import './core/ui/ui-forms.css';
import './core/ui/ui-overlays.css';
import { App } from './app/App';
import { applyTheme } from './core/theme/theme';

// Apply the theme before the first paint to avoid a light flash in dark mode.
applyTheme();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root element missing');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
