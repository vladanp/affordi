import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { createTranslator } from '../domain/i18n';
import { defaultSettings } from '../domain/storage';

describe('async view loading', () => {
  afterEach(() => cleanup());

  it('shows the branded loading shell until Workspace loads, then renders it', async () => {
    vi.resetModules();
    const views = await import('./AsyncViews');
    const loaders = await import('./asyncViewLoaders');
    const settings = defaultSettings();
    const copy = createTranslator('en');

    render(
      <views.AsyncWorkspace
        copy={copy}
        language="en"
        onPersist={vi.fn()}
        settings={settings}
        settingsDialog={{
          buttonRef: { current: null },
          onApplyConverted: vi.fn(),
          onClose: vi.fn(),
          onLanguagePreview: vi.fn(),
          onOpen: vi.fn(),
          onOpenData: vi.fn(),
          onReset: vi.fn(() => true),
          onSave: vi.fn(),
          onThemePreview: vi.fn(),
          open: false,
        }}
        storageNotice={false}
        storedSettings={{ current: settings }}
      />,
    );

    expect(screen.getByRole('status', { name: 'Affordi' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'How much does it cost?' }),
    ).toBeInTheDocument();

    // Subsequent calls return the cached module immediately.
    const first = await loaders.loadWorkspace();
    expect(await loaders.loadWorkspace()).toBe(first);
  });

  it('loads DataDialog on demand and caches it', async () => {
    vi.resetModules();
    const views = await import('./AsyncViews');
    const loaders = await import('./asyncViewLoaders');
    const copy = createTranslator('en');

    render(<views.AsyncDataDialog copy={copy} onClose={vi.fn()} />);

    expect(await screen.findByRole('dialog', { name: 'On this device' })).toBeInTheDocument();
    const first = await loaders.loadDataDialog();
    expect(await loaders.loadDataDialog()).toBe(first);
  });
});
