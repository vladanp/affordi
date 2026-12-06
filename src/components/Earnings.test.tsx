import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import type { Bill } from '../domain/bills';
import type { FixedCost } from '../domain/fixedCosts';
import { createTranslator } from '../domain/i18n';
import type { AffordiSettings } from '../domain/storage';
import { Earnings } from './Earnings';
import { HideAmountsButton } from './HiddenAmount';

const settings: AffordiSettings = {
  netIncome: 3_000,
  payFrequency: 'monthly',
  weeklyHours: 40,
  workingDaysPerWeek: 5,
  workStart: 540,
  workEnd: 1020,
  workDays: [1, 2, 3, 4, 5],
  currency: 'EUR',
  language: 'en',
  theme: 'system',
  hideAmounts: false,
};

/** Holds settings the way the app does, so hiding amounts updates the page. */
interface EarningsPageProps {
  bills?: readonly Bill[];
  fixedCosts?: readonly FixedCost[];
  initial?: AffordiSettings;
}

function EarningsPage({
  bills = noBills,
  fixedCosts = noFixedCosts,
  initial = settings,
}: EarningsPageProps) {
  const [current, setCurrent] = useState(initial);
  const copy = createTranslator(current.language);
  return (
    <>
      <HideAmountsButton
        copy={copy}
        hidden={current.hideAmounts}
        onChange={(hideAmounts) => setCurrent({ ...current, hideAmounts })}
      />
      <Earnings bills={bills} fixedCosts={fixedCosts} settings={current} />
    </>
  );
}

const noFixedCosts: readonly FixedCost[] = [];
const noBills: readonly Bill[] = [];

function rent(amount: number): FixedCost {
  return { id: 'rent', name: 'Rent', amount, firstPayment: null, lastPayment: null };
}

function fixedCostsCard() {
  return document.querySelector('.earnings-fixed-costs');
}

function liveAmounts() {
  return [...document.querySelectorAll('.live-amount')].map((amount) => amount.textContent);
}

function workStatus() {
  return document.querySelector('.earnings-status');
}

describe('Earnings', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 9, 21, 12) }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('counts today at work and switches to 24/7 live while time passes', () => {
    render(<EarningsPage />);

    expect(screen.getByRole('heading', { name: 'How much do you earn?' })).toBeInTheDocument();
    expect(screen.getByText('Earned today')).toBeInTheDocument();
    expect(liveAmounts()).toEqual(['€51.13', '€1,960.22 of €3,000.00']);
    expect(workStatus()).toHaveTextContent('Working until 5:00 PM · 5 hours left');
    expect(document.querySelector('.workday-timeline')).not.toBeNull();
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('65% of this month’s take home pay')).toHaveClass('visually-hidden');

    fireEvent.click(screen.getByRole('radio', { name: '24/7' }));
    expect(liveAmounts()).toEqual(['€49.45', '€1,960.22 of €3,000.00']);
    expect(workStatus()).toHaveTextContent('12 hours left');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(liveAmounts()).toEqual(['€49.51', '€1,960.51 of €3,000.00']);
    expect(workStatus()).toHaveTextContent('11 hours and 59 minutes left');

    fireEvent.click(screen.getByRole('radio', { name: 'At work' }));
    expect(liveAmounts()).toEqual(['€51.42', '€1,960.51 of €3,000.00']);
    expect(workStatus()).toHaveTextContent('Working until 5:00 PM · 4 hours and 59 minutes left');
  });

  it('moves on to the next cent once a second, never ahead of what is earned', () => {
    render(<EarningsPage />);
    // At work earns about €0.0048 a second, so the next cent arrives after two seconds.
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(liveAmounts()[0]).toBe('€51.14');
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(liveAmounts()[0]).toBe('€51.14');
  });

  it('pauses live ticks while hidden and catches up immediately on wake', () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    try {
      render(<EarningsPage />);
      act(() => {
        vi.advanceTimersByTime(0);
      });
      const initial = liveAmounts()[0];

      visibility.mockReturnValue('hidden');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
        vi.advanceTimersByTime(60_000);
      });
      expect(liveAmounts()[0]).toBe(initial);

      visibility.mockReturnValue('visible');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(liveAmounts()[0]).toBe('€51.42');
    } finally {
      visibility.mockRestore();
    }
  });

  it('breaks pay down 24/7 and at work with shared totals', () => {
    render(<EarningsPage />);
    const table = screen.getByRole('table', { name: 'Average pay rates' });
    const cells = (name: string) =>
      within(within(table).getByRole('row', { name: new RegExp(`^${name}`) }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);

    expect(within(table).getByRole('columnheader', { name: '24/7' })).toBeVisible();
    expect(cells('Per second')).toEqual(['€0.0011', '€0.0048']);
    expect(cells('Per minute')).toEqual(['€0.069', '€0.29']);
    expect(cells('Per hour')).toEqual(['€4.12', '€17.31']);
    expect(cells('Per day')).toEqual(['€98.90', '€138.46']);
    expect(cells('Per week')).toEqual(['€692.31']);
    expect(cells('Per month')).toEqual(['€3,000.00']);
    expect(cells('Per year')).toEqual(['€36,000.00']);
  });

  it('hides every amount on request and shows them again', () => {
    render(<EarningsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(liveAmounts()).toEqual(['••••Hidden', '••••Hidden']);
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Hidden')).toHaveLength(2 + 4 * 2 + 3);
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(workStatus()).toHaveTextContent('Working until 5:00 PM · 5 hours left');

    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(liveAmounts()).toEqual(['€51.13', '€1,960.22 of €3,000.00']);
  });

  it('shows how much of this month’s fixed costs the pay covers so far', () => {
    const first = render(<EarningsPage fixedCosts={[rent(2_500)]} />);
    expect(screen.getByText('Fixed costs this month')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View monthly costs' })).toHaveAttribute(
      'href',
      '#monthly',
    );
    expect(fixedCostsCard()?.querySelector('.live-amount')).toHaveTextContent(
      '€1,960.22 of €2,500.00',
    );
    expect(screen.getByText('78% of this month’s fixed costs covered')).toBeInTheDocument();
    expect(fixedCostsCard()).toHaveTextContent('Covered by October 27');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(fixedCostsCard()?.querySelector('.live-amount')).toHaveTextContent('••••Hidden');
    expect(fixedCostsCard()).toHaveTextContent('78%');
    expect(fixedCostsCard()).toHaveTextContent('Covered by October 27');
    first.unmount();

    const second = render(<EarningsPage fixedCosts={[rent(1_000)]} />);
    expect(fixedCostsCard()?.querySelector('.live-amount')).toHaveTextContent(/^€1,000\.00$/);
    expect(screen.getByText('100% of this month’s fixed costs covered')).toBeInTheDocument();
    expect(fixedCostsCard()).toHaveTextContent('Covered on October 12');
    second.unmount();

    render(<EarningsPage fixedCosts={[{ ...rent(500), lastPayment: '2026-09' }]} />);
    expect(fixedCostsCard()).toBeNull();
  });

  it('says when work starts, when it ended, and when there is none', () => {
    vi.setSystemTime(new Date(2026, 9, 21, 7, 30));
    const morning = render(<EarningsPage />);
    expect(screen.getByText('Starts at 9:00 AM')).toBeInTheDocument();
    expect(liveAmounts()[0]).toBe('€0.00');
    expect(document.querySelector('.workday-timeline')).toHaveAttribute('data-state', 'before');
    morning.unmount();

    vi.setSystemTime(new Date(2026, 9, 21, 18));
    const evening = render(<EarningsPage />);
    expect(screen.getByText('Finished at 5:00 PM')).toBeInTheDocument();
    expect(liveAmounts()[0]).toBe('€136.36');
    expect(liveAmounts()[1]).toBe('€2,045.45 of €3,000.00');
    expect(document.querySelector('.workday-timeline')).toHaveAttribute('data-state', 'done');
    expect(
      document.querySelector<HTMLElement>('.earnings-month .meter > span')?.style.inlineSize,
    ).toMatch(/^68\.18/);
    evening.unmount();

    vi.setSystemTime(new Date(2026, 9, 24, 18));
    render(<EarningsPage initial={{ ...settings, language: 'sr', currency: 'RSD' }} />);
    expect(screen.getByText('Danas je slobodan dan')).toBeInTheDocument();
    expect(document.querySelector('.workday-timeline')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Koliko zarađujete?' })).toBeInTheDocument();
  });
});
