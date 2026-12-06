import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { App } from '../App';
import { createBackup } from '../domain/backup';
import { createTranslator } from '../domain/i18n';
import { defaultSettings, loadSettings, saveSettings } from '../domain/storage';
import { DataDialog } from './DataDialog';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function saved() {
  saveSettings({ ...defaultSettings(), currency: 'EUR' });
}
function openSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
}
function addFixedCost(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Add fixed cost' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(dialog.getByLabelText('Amount each month'), { target: { value: '100' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Add' }));
}

function holdStorageWrites() {
  let release: (() => void) | undefined;
  vi.stubGlobal('navigator', {
    languages: ['en-US'],
    locks: {
      request: (_name: string, write: () => void) =>
        new Promise<void>((resolve) => {
          release = () => {
            write();
            resolve();
          };
        }),
    },
  });
  return () => release?.();
}

describe('review interaction regressions', () => {
  it.each(['fixed cost', 'bill'] as const)(
    'does not recreate a %s deleted while its dialog was open',
    async (kind) => {
      saved();
      const fixed = kind === 'fixed cost';
      const name = fixed ? 'Rent' : 'Power';
      const key = fixed ? 'affordi.fixedCosts.v1' : 'affordi.bills.v1';
      const field = fixed ? 'fixedCosts' : 'bills';
      const record = fixed
        ? { id: 'r', name, amount: 950, firstPayment: null, lastPayment: null }
        : { id: 'p', name, entries: [] };
      localStorage.setItem(key, JSON.stringify({ version: 1, [field]: [record] }));
      render(<App />);
      fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
      await screen.findByRole('button', { name: `Edit ${name}` });
      fireEvent.click(screen.getByRole('button', { name: `Edit ${name}` }));
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Updated' } });
      localStorage.setItem(key, JSON.stringify({ version: 1, [field]: [] }));
      await act(async () => window.dispatchEvent(new StorageEvent('storage', { key })));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(JSON.parse(localStorage.getItem(key)!)[field]).toEqual([]);
    },
  );
  it('preserves another tab’s amount when an open fixed-cost dialog only renames it', async () => {
    saved();
    const cost = { id: 'rent', name: 'Rent', amount: 950, firstPayment: null, lastPayment: null };
    localStorage.setItem(
      'affordi.fixedCosts.v1',
      JSON.stringify({ version: 1, fixedCosts: [cost] }),
    );
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await screen.findByRole('button', { name: 'Edit Rent' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Rent' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Home' } });
    localStorage.setItem(
      'affordi.fixedCosts.v1',
      JSON.stringify({ version: 1, fixedCosts: [{ ...cost, amount: 1000 }] }),
    );
    await act(async () =>
      window.dispatchEvent(new StorageEvent('storage', { key: 'affordi.fixedCosts.v1' })),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(JSON.parse(localStorage.getItem('affordi.fixedCosts.v1')!).fixedCosts).toMatchObject([
      { name: 'Home', amount: 1000 },
    ]);
  });
  it('preserves another tab’s bill months when an open dialog only renames it', async () => {
    saved();
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const earlier = `${now.getFullYear() - 1}-01`;
    const bill = { id: 'power', name: 'Power', entries: [{ month, amount: 100 }] };
    localStorage.setItem('affordi.bills.v1', JSON.stringify({ version: 1, bills: [bill] }));
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await screen.findByRole('button', { name: 'Edit Power' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Power' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Electricity' } });
    localStorage.setItem(
      'affordi.bills.v1',
      JSON.stringify({
        version: 1,
        bills: [{ ...bill, entries: [{ month: earlier, amount: 80 }, ...bill.entries] }],
      }),
    );
    await act(async () =>
      window.dispatchEvent(new StorageEvent('storage', { key: 'affordi.bills.v1' })),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(JSON.parse(localStorage.getItem('affordi.bills.v1')!).bills[0]).toMatchObject({
      name: 'Electricity',
      entries: expect.arrayContaining([
        { month, amount: 100 },
        { month: earlier, amount: 80 },
      ]),
    });
  });
  it.each([
    ['fixed cost', 'Add fixed cost', 'Amount each month', 'Rent', 'affordi.fixedCosts.v1'],
    ['bill', 'Add bill', 'Amount', 'Power', 'affordi.bills.v1'],
  ])(
    'keeps a %s dialog open until the queued write completes',
    async (_kind, add, amount, name, key) => {
      saved();
      const release = holdStorageWrites();
      render(<App />);
      fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
      await screen.findByRole('heading', { name: 'What do you pay each month?' });
      fireEvent.click(screen.getByRole('button', { name: add }));
      const dialog = within(screen.getByRole('dialog'));
      fireEvent.change(dialog.getByLabelText('Name'), { target: { value: name } });
      fireEvent.change(dialog.getByLabelText(amount), { target: { value: '100' } });
      fireEvent.click(dialog.getByRole('button', { name: 'Add' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(localStorage.getItem(key)).toBeNull();
      await act(async () => release());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(localStorage.getItem(key)).toContain(name);
    },
  );
  it('keeps Settings open until a queued storage write has completed', async () => {
    saved();
    const release = holdStorageWrites();
    render(<App />);
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(loadSettings()?.netIncome).toBe(3000);
    await act(async () => release());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(loadSettings()?.netIncome).toBe(4000);
    openSettings();
    expect(screen.getByLabelText('Take home income')).toHaveValue('4000');
  });
  it('retains edited settings for the visit when saving fails', () => {
    saved();
    render(<App />);
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '4000' } });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Settings are available for this visit/)).toBeInTheDocument();
    openSettings();
    expect(screen.getByLabelText('Take home income')).toHaveValue('4000');
  });
  it('does not revive settings reset by another tab while a write was queued', async () => {
    saved();
    const release = holdStorageWrites();
    render(<App />);
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    localStorage.clear();
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      release();
    });
    expect(loadSettings()).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });
  it('keeps visit-only edits and retries all unsaved records when storage recovers', async () => {
    render(<App />);
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start calculating' }));
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await screen.findByRole('heading', { name: 'What do you pay each month?' });
    addFixedCost('Rent');
    addFixedCost('Phone');
    expect(screen.getByRole('button', { name: 'Edit Rent' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Phone' })).toBeInTheDocument();
    blocked.mockRestore();
    openSettings();
    expect(screen.getByLabelText('Take home income')).toHaveValue('4000');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(loadSettings()?.netIncome).toBe(4000);
    addFixedCost('Water');
    expect(JSON.parse(localStorage.getItem('affordi.fixedCosts.v1')!).fixedCosts).toMatchObject([
      { name: 'Rent' },
      { name: 'Phone' },
      { name: 'Water' },
    ]);
  });
  it('preserves income and an entered price while changing language, and translates existing errors', () => {
    saved();
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'How much does it cost?' }), {
      target: { value: '1,000' },
    });
    openSettings();
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '3,000' } });
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'de' } });
    expect(screen.getByLabelText('Nettoeinkommen')).toHaveValue('3000');
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(loadSettings()?.netIncome).toBe(3000);
    expect(screen.getByRole('textbox', { name: 'Was kostet es an Zeit?' })).toHaveValue('1000');
    expect(document.querySelector('.result-primary')).toHaveTextContent('58');
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen' }));
    fireEvent.change(screen.getByLabelText('Nettoeinkommen'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    fireEvent.change(screen.getByLabelText('Sprache'), { target: { value: 'en' } });
    expect(screen.getByText('Enter an income greater than 0.')).toBeInTheDocument();
  });
  it('requires explicit currency confirmation, supports Escape, keeps income visibility, and reports conversion failure', () => {
    saved();
    render(<App />);
    openSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Show income' }));
    expect(screen.getByLabelText('Take home income')).toHaveAttribute('data-masked', 'false');
    fireEvent.click(screen.getByRole('radio', { name: 'RSD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(loadSettings()?.currency).toBe('EUR');
    expect(screen.getByRole('heading', { name: 'Switch EUR to RSD' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'RSD' })).toBeChecked();
    expect(screen.getByLabelText('Take home income')).toHaveAttribute('data-masked', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.change(screen.getByLabelText('Exchange rate (1 EUR in RSD)'), {
      target: { value: '117.2' },
    });
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Convert & save' }));
    expect(
      screen.getByText('Could not save converted data. Nothing was changed.'),
    ).toBeInTheDocument();
    expect(loadSettings()?.currency).toBe('EUR');
    blocked.mockRestore();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('radio', { name: 'RSD' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Keep numbers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change denomination' }));
    expect(loadSettings()?.currency).toBe('RSD');
  });
  it('refreshes another tab’s settings and lists, and follows a reset', async () => {
    saved();
    render(<App />);
    openSettings();
    const latest = { ...loadSettings()!, netIncome: 4500 };
    saveSettings(latest);
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'affordi.settings.v1' }));
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(loadSettings()?.netIncome).toBe(4500);
    localStorage.clear();
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });
  it('supports disposable pay mode, announces no-disposable state, and resets when costs disappear', async () => {
    vi.useFakeTimers();
    try {
      saveSettings({
        ...defaultSettings(),
        currency: 'EUR',
        payFrequency: 'weekly',
        netIncome: 750,
      });
      localStorage.setItem(
        'affordi.fixedCosts.v1',
        JSON.stringify({
          version: 1,
          fixedCosts: [
            { id: 'r', name: 'Rent', amount: 1250, firstPayment: null, lastPayment: null },
          ],
        }),
      );
      const { container } = render(<App />);
      const price = screen.getByRole('textbox', { name: 'How much does it cost?' });
      fireEvent.change(price, { target: { value: '1000' } });
      fireEvent.click(screen.getByRole('checkbox', { name: 'Use pay left after monthly costs' }));
      expect(screen.getByText('50% of your monthly pay left after costs')).toBeInTheDocument();

      // Clear button empties the price and restores focus to the field.
      fireEvent.click(screen.getByRole('button', { name: 'Clear price' }));
      expect(price).toHaveValue('');
      expect(price).toHaveFocus();

      // When costs consume all pay, the no-disposable state is announced to screen readers.
      localStorage.setItem(
        'affordi.fixedCosts.v1',
        JSON.stringify({
          version: 1,
          fixedCosts: [
            { id: 'r', name: 'Rent', amount: 4000, firstPayment: null, lastPayment: null },
          ],
        }),
      );
      await act(async () => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'affordi.fixedCosts.v1' }));
      });
      fireEvent.change(price, { target: { value: '750' } });
      expect(screen.getByText('No pay left after monthly costs')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent(
        'No pay left after monthly costs',
      );

      // Removing all costs drops the sticky disposable override and restores weekly pay comparison.
      localStorage.setItem('affordi.fixedCosts.v1', JSON.stringify({ version: 1, fixedCosts: [] }));
      await act(async () => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'affordi.fixedCosts.v1' }));
      });
      expect(
        screen.queryByRole('checkbox', { name: 'Use pay left after monthly costs' }),
      ).not.toBeInTheDocument();
      expect(screen.getByText('100% of your weekly take home pay')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
  it('validates unpaid break minutes on its own field and clears the error once fixed', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const breakField = screen.getByLabelText('Unpaid break (minutes)');
    fireEvent.change(breakField, { target: { value: '480' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start calculating' }));
    expect(screen.getByText('Enter break minutes shorter than the shift.')).toBeInTheDocument();
    expect(breakField).toHaveAttribute('aria-invalid', 'true');
    expect(breakField).toHaveFocus();

    fireEvent.change(breakField, { target: { value: '30' } });
    expect(breakField).toHaveAttribute('aria-invalid', 'false');

    fireEvent.change(breakField, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start calculating' }));
    expect(breakField).toHaveAttribute('aria-invalid', 'true');
    expect(loadSettings()).toBeNull();
  });
  it('serializes reset through the storage lock', async () => {
    saved();
    const release = holdStorageWrites();
    render(<App />);
    openSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Reset saved settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(loadSettings()).not.toBeNull();
    await act(async () => release());
    expect(loadSettings()).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });
  it('saves a paid overnight schedule and custom weekday hours', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.change(screen.getByLabelText('Work starts'), { target: { value: '22:00' } });
    fireEvent.change(screen.getByLabelText('Work ends'), { target: { value: '06:00' } });
    fireEvent.change(screen.getByLabelText('Unpaid break (minutes)'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start calculating' }));
    expect(loadSettings()?.weeklyHours).toBe(37.5);
    openSettings();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Different hours by day' }));
    const monday = within(screen.getByRole('group', { name: 'Monday' }));
    fireEvent.change(monday.getByLabelText('Work starts'), { target: { value: '21:00' } });
    fireEvent.change(monday.getByLabelText('Unpaid break (minutes)'), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(loadSettings()?.workSessions?.find((s) => s.day === 1)?.workStart).toBe(1260);
  });
});

describe('custom schedule setup', () => {
  it('copies uniform edits into day controls and validates the visible overrides', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Take home income'), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    for (const day of ['Tuesday', 'Wednesday', 'Thursday', 'Friday'])
      fireEvent.click(screen.getByRole('checkbox', { name: day }));
    fireEvent.change(screen.getByLabelText('Work starts'), { target: { value: '22:00' } });
    fireEvent.change(screen.getByLabelText('Work ends'), { target: { value: '06:00' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Different hours by day' }));
    const monday = within(screen.getByRole('group', { name: 'Monday' }));
    expect(monday.getByLabelText('Work starts')).toHaveValue('22:00');
    fireEvent.change(monday.getByLabelText('Work starts'), { target: { value: '10:00' } });
    fireEvent.change(monday.getByLabelText('Work ends'), { target: { value: '18:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start calculating' }));
    expect(loadSettings()).toMatchObject({ workStart: 600, workEnd: 1080, weeklyHours: 8 });
  });
});

describe('backup review dialog', () => {
  it('shows on-device privacy before setup, disables export without data, and restores focus', () => {
    render(<App />);
    const trigger = screen.getByRole('button', { name: 'On this device' });
    fireEvent.click(trigger);
    expect(screen.getByText(/No accounts, tracking or cloud storage/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export backup' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
  it('downloads an on-device backup and asks before replacing data', async () => {
    saved();
    const backup = { ...createBackup()!, settings: { ...loadSettings()!, netIncome: 5000 } };
    const onClose = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = vi.fn(() => 'blob:backup');
        static override revokeObjectURL = vi.fn();
      },
    );
    render(<DataDialog copy={createTranslator('en')} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));
    expect(click).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import backup' }));
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: () => Promise.resolve(JSON.stringify(backup)) });
    fireEvent.change(screen.getByLabelText('Import backup'), { target: { files: [file] } });
    await screen.findByRole('button', { name: 'Replace data' });
    expect(loadSettings()?.netIncome).toBe(3000);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.change(screen.getByLabelText('Import backup'), { target: { files: [file] } });
    await screen.findByRole('button', { name: 'Replace data' });
    fireEvent.click(screen.getByRole('button', { name: 'Replace data' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(loadSettings()?.netIncome).toBe(5000);
    vi.unstubAllGlobals();
  });
  it('rejects an invalid backup without touching saved data', async () => {
    saved();
    render(<DataDialog copy={createTranslator('en')} onClose={vi.fn()} />);
    const file = new File(['{}'], 'bad.json');
    Object.defineProperty(file, 'text', { value: () => Promise.resolve('{}') });
    fireEvent.change(screen.getByLabelText('Import backup'), { target: { files: [file] } });
    expect(await screen.findByRole('status')).toHaveTextContent('Could not import');
    expect(loadSettings()?.netIncome).toBe(3000);
  });
});

function selectedBillMonth() {
  return document.querySelector('#bill-month-title')?.textContent;
}

describe('chart gesture intent', () => {
  it('ignores vertical pans and hover but accepts deliberate horizontal selection', async () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    saved();
    localStorage.setItem(
      'affordi.bills.v1',
      JSON.stringify({ version: 1, bills: [{ id: 'b', name: 'Power', entries: [] }] }),
    );
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await screen.findByRole('heading', { name: 'What do you pay each month?' });
    const disclosure = document.querySelector<HTMLDetailsElement>('.bills-chart-disclosure')!;
    fireEvent.click(disclosure.querySelector('summary')!);
    const chart = screen.getByRole('group', { name: 'Bills per month' });
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 200));
    const before = selectedBillMonth();
    fireEvent.pointerMove(chart, { clientX: 5, clientY: 100, buttons: 0 });
    expect(selectedBillMonth()).toBe(before);
    fireEvent.pointerDown(chart, { clientX: 5, clientY: 100, buttons: 1 });
    fireEvent.pointerMove(chart, { clientX: 7, clientY: 140, buttons: 1 });
    fireEvent.pointerUp(chart, { clientX: 7, clientY: 140 });
    expect(selectedBillMonth()).toBe(before);
    fireEvent.pointerDown(chart, { clientX: 5, clientY: 100, buttons: 1 });
    fireEvent.pointerMove(chart, { clientX: 65, clientY: 102, buttons: 1 });
    fireEvent.pointerUp(chart, { clientX: 65, clientY: 102 });
    expect(selectedBillMonth()).not.toBe(before);
    fireEvent.pointerDown(chart, { clientX: 5, clientY: 100, buttons: 1 });
    fireEvent.pointerCancel(chart);
  });
});
