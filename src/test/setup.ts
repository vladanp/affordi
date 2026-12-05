import '@testing-library/jest-dom/vitest';
import { vi } from 'vite-plus/test';

import { loadLocale, supportedLocales } from '../domain/i18n';

// The app loads languages and post-setup views on demand; tests start with all of them ready.
await Promise.all(supportedLocales.map(loadLocale));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(async () => undefined),
  }),
}));

// jsdom has no scrolling surface; browser tests exercise real scroll positioning.
if (typeof window !== 'undefined') {
  window.scrollTo = vi.fn();
  const { loadDataDialog, loadWorkspace } = await import('../components/asyncViewLoaders');
  await Promise.all([loadWorkspace(), loadDataDialog()]);
}
