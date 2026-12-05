import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { loadWorkspace } from './components/asyncViewLoaders';
import { detectLocale, loadLocale } from './domain/i18n';
import { trackKeyboardFocus } from './domain/keyboardFocus';
import { loadSettings } from './domain/storage';
import './styles/foundation.css';
import './styles/forms.css';
import './styles/calculator.css';
import './styles/cards.css';
import './styles/earnings.css';
import './styles/lists.css';
import './styles/bills.css';
import './styles/overlays.css';
import './styles/motion.css';
import './styles/responsive-theme.css';

const root = document.querySelector('#root');

if (!(root instanceof HTMLElement)) {
  throw new Error('Affordi could not find its application root.');
}

trackKeyboardFocus();

function render(element: HTMLElement) {
  createRoot(element).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Only English and first-visit setup are part of the inlined entry script. Returning visits
// load their language and post-setup workspace in parallel while the branded shell is visible;
// Workbox precaches all other chunks for offline use.
const savedSettings = loadSettings();
const initialLocale = savedSettings?.language ?? detectLocale();
const initialTasks: Promise<unknown>[] = [];
if (initialLocale !== 'en') {
  initialTasks.push(loadLocale(initialLocale).catch(() => undefined));
}
if (savedSettings !== null) {
  initialTasks.push(loadWorkspace().catch(() => undefined));
}

if (initialTasks.length === 0) {
  // Nothing needs to load asynchronously; clear the static loading shell so the first paint
  // shows the interface directly instead of flashing a spinner and re-laying out the page.
  root.replaceChildren();
  render(root);
} else {
  void Promise.all(initialTasks).finally(() => render(root));
}
