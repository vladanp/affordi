import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import type { Bill } from '../domain/bills';
import type { FixedCost } from '../domain/fixedCosts';
import { createTranslator } from '../domain/i18n';
import type { AffordiSettings } from '../domain/storage';
import { HideAmountsButton } from './HiddenAmount';
import { Monthly } from './Monthly';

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
const mortgage: FixedCost = {
  id: 'a',
  name: 'Mortgage',
  amount: 950,
  firstPayment: null,
  lastPayment: '2049-03',
};
const insurance: FixedCost = {
  id: 'b',
  name: 'Insurance',
  amount: 120,
  firstPayment: null,
  lastPayment: null,
};
const carLoan: FixedCost = {
  id: 'c',
  name: 'Car loan',
  amount: 380,
  firstPayment: null,
  lastPayment: '2026-09',
};

const electricity: Bill = {
  id: 'e',
  name: 'Electricity',
  entries: [
    { month: '2025-10', amount: 200 },
    { month: '2025-11', amount: 90 },
    { month: '2026-01', amount: 120 },
    { month: '2026-09', amount: 80 },
    { month: '2026-10', amount: 91 },
  ],
};
const water: Bill = {
  id: 'w',
  name: 'Water',
  entries: [
    { month: '2026-09', amount: 30 },
    { month: '2026-10', amount: 34 },
  ],
};

const noFixedCosts: FixedCost[] = [];
const noBills: Bill[] = [];

interface PageProps {
  initialBills?: Bill[];
  initialCosts?: FixedCost[];
  initialSettings?: AffordiSettings;
}

/** Holds costs, bills, and settings the way the app does, so changes show on the page. */
function MonthlyPage({
  initialBills = noBills,
  initialCosts = noFixedCosts,
  initialSettings = settings,
}: PageProps) {
  const [bills, setBills] = useState(initialBills);
  const [costs, setCosts] = useState(initialCosts);
  const [current, setCurrent] = useState(initialSettings);
  const copy = createTranslator(current.language);
  return (
    <>
      <HideAmountsButton
        copy={copy}
        hidden={current.hideAmounts}
        onChange={(hideAmounts) => setCurrent({ ...current, hideAmounts })}
      />
      <Monthly
        bills={bills}
        fixedCosts={costs}
        onBillsChange={setBills}
        onFixedCostsChange={setCosts}
        settings={current}
      />
    </>
  );
}

function dialog() {
  return within(screen.getByRole('dialog'));
}

/** The month and year lists of the first or last payment. */
function payment(which: 'First payment' | 'Last payment') {
  const track = dialog().getByRole('checkbox', { name: 'Track payments' });
  if (track instanceof HTMLInputElement && !track.checked) fireEvent.click(track);
  return within(dialog().getByRole('group', { name: which }));
}

function fixedCostRows() {
  return [...document.querySelectorAll<HTMLLIElement>('.fixed-costs .item')];
}

function rows() {
  return fixedCostRows().map((row) => row.textContent);
}

/** The bill amount fields of the month shown, by bill name. */
function amount(name: string) {
  return screen.getByRole('textbox', { name });
}

function monthTitle() {
  return screen.getByRole('heading', { level: 3 }).textContent;
}

function monthTotal() {
  return document.querySelector('.bill-month-total')?.textContent;
}

/** The names in the bills chart's key, or none without a key. */
function chartKey() {
  const key = document.querySelector<HTMLElement>('.bills-legend');
  return key === null
    ? []
    : within(key)
        .getAllByRole('listitem')
        .map((item) => item.textContent);
}

/** The parts of this month's column in the bills chart, the first bill at the bottom. */
function thisMonthParts() {
  return [...document.querySelectorAll<HTMLElement>('.bills-column:last-child .bills-segment')];
}

describe('Monthly fixed costs', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 9, 21, 12) }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('starts empty and adds a cost once the form is complete', () => {
    render(<MonthlyPage />);
    expect(
      screen.getByRole('heading', { name: 'What do you pay each month?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Fixed costs' })).toBeInTheDocument();
    expect(screen.getByText('Each month')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add fixed cost' }));
    expect(dialog().getByRole('heading', { name: 'Add a fixed cost' })).toBeInTheDocument();
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(dialog().getByText('Enter a name.')).toBeInTheDocument();
    expect(dialog().getByText('Enter an amount greater than 0.')).toBeInTheDocument();
    expect(dialog().getByRole('textbox', { name: 'Name' })).toHaveFocus();

    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: ' Mortgage ' },
    });
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount each month' }), {
      target: { value: '950' },
    });
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Month' }), {
      target: { value: '3' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(
      dialog().getByText('Choose a month and a year, or leave both empty.'),
    ).toBeInTheDocument();
    expect(payment('Last payment').getByRole('combobox', { name: 'Month' })).toHaveFocus();

    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Year' }), {
      target: { value: '2049' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(rows()).toEqual([
      'Mortgage€950.006 days and 7 hours of work32%32% of your pay€256,500.00 left to payLast payment: March 2049',
    ]);
    expect(screen.getByText('€2,050.00')).toBeInTheDocument();
    expect(screen.getByText('€67.58 per day')).toBeInTheDocument();
    expect(screen.getByText('32% of your monthly take home pay')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add fixed cost' })).toHaveFocus();
  });

  it('sums costs still paid, in work time and as a share of pay', () => {
    render(<MonthlyPage initialCosts={[insurance, carLoan, mortgage]} />);
    const total = screen.getByText('Each month').closest('div')!;
    expect(within(total).getByText('€1,070.00')).toBeInTheDocument();
    expect(within(total).getByText('7 days and 6 hours of work')).toBeInTheDocument();
    expect(within(total).getByText('36% of your monthly take home pay')).toBeInTheDocument();
    expect(screen.getByText('Left each month')).toBeInTheDocument();
    expect(screen.getByText('€1,930.00')).toBeInTheDocument();
    expect(rows()).toEqual([
      'Mortgage€950.006 days and 7 hours of work32%32% of your pay€256,500.00 left to payLast payment: March 2049',
      'Insurance€120.006 hours and 56 minutes of work4%4% of your pay',
      'Car loan€380.00EndedLast payment: September 2026',
    ]);
  });

  it('edits a cost and returns focus to it', () => {
    render(<MonthlyPage initialCosts={[mortgage, insurance]} />);
    const edit = screen.getByRole('button', { name: 'Edit Mortgage' });
    fireEvent.click(edit);
    expect(dialog().getByRole('heading', { name: 'Edit fixed cost' })).toBeInTheDocument();
    expect(dialog().getByRole('textbox', { name: 'Name' })).toHaveValue('Mortgage');
    expect(dialog().getByRole('textbox', { name: 'Amount each month' })).toHaveValue('950');
    expect(payment('Last payment').getByRole('combobox', { name: 'Month' })).toHaveValue('3');
    expect(payment('Last payment').getByRole('combobox', { name: 'Year' })).toHaveValue('2049');

    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount each month' }), {
      target: { value: '900.5' },
    });
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Month' }), {
      target: { value: '' },
    });
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Year' }), {
      target: { value: '' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(rows()[0]).toBe('Mortgage€900.506 days and 4 hours of work30%30% of your pay');
    expect(edit).toHaveFocus();

    // The saved row glows for a moment; a browser test sees the glow end.
    const [saved, other] = fixedCostRows();
    expect(saved).toHaveAttribute('data-changed');
    expect(other).not.toHaveAttribute('data-changed');
  });

  it('shows what is paid and left on loans with a first payment', () => {
    render(
      <MonthlyPage
        initialCosts={[
          { ...mortgage, firstPayment: '2024-01' },
          { ...insurance, firstPayment: '2026-01' },
          { ...carLoan, firstPayment: '2024-10' },
        ]}
      />,
    );
    // January 2024 through September 2026 are paid; October 2026 through March 2049 are left.
    expect(rows()).toEqual([
      'Mortgage€950.006 days and 7 hours of work32%32% of your pay€31,350.00 paid · €256,500.00 leftLast payment: March 2049',
      'Insurance€120.006 hours and 56 minutes of work4%4% of your pay€1,080.00 paid so far',
      'Car loan€380.00Ended€9,120.00 paid in totalLast payment: September 2026',
    ]);
    const meter = fixedCostRows()[0]!.querySelector<HTMLElement>('.meter > span');
    expect(meter?.style.inlineSize).toMatch(/^10\.89/);

    // Insurance keeps going without a last payment, so it is no loan; the car loan has ended.
    const loans = screen.getByText('Left to pay on loans').closest('div')!;
    expect(within(loans).getByText('€256,500.00')).toBeInTheDocument();
    expect(within(loans).getByText('€31,350.00 of €287,850.00 paid')).toBeInTheDocument();
    // The card adds the loans up without naming them; each one is in the list above it.
    expect(loans).not.toHaveTextContent('Mortgage');
    expect(within(loans).getByText('Last payment: March 2049')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(within(loans).getByText('10% paid')).toBeInTheDocument();
    expect(rows()[0]).toContain('10% paidLast payment: March 2049');
  });

  it('checks that the first payment comes no later than the last', () => {
    render(<MonthlyPage initialCosts={[{ ...mortgage, firstPayment: '2024-01' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Mortgage' }));
    expect(payment('First payment').getByRole('combobox', { name: 'Month' })).toHaveValue('1');
    expect(payment('First payment').getByRole('combobox', { name: 'Year' })).toHaveValue('2024');

    fireEvent.change(payment('First payment').getByRole('combobox', { name: 'Year' }), {
      target: { value: '2027' },
    });
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Year' }), {
      target: { value: '2026' },
    });
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Month' }), {
      target: { value: '12' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(
      dialog().getByText('Choose a month no later than the last payment.'),
    ).toBeInTheDocument();
    expect(payment('First payment').getByRole('combobox', { name: 'Month' })).toHaveFocus();

    fireEvent.change(payment('First payment').getByRole('combobox', { name: 'Year' }), {
      target: { value: '2026' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // January to September 2026 are paid, October to December are left.
    expect(rows()[0]).toContain('€8,550.00 paid · €2,850.00 leftLast payment: December 2026');
  });

  it('asks before deleting a cost', () => {
    render(<MonthlyPage initialCosts={[mortgage, insurance]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Mortgage' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
    expect(dialog().getByRole('heading', { name: 'Delete Mortgage?' })).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: 'Keep' })).toHaveFocus();
    fireEvent.click(dialog().getByRole('button', { name: 'Keep' }));
    expect(dialog().getByRole('heading', { name: 'Edit fixed cost' })).toBeInTheDocument();

    fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
    fireEvent.click(dialog().getAllByRole('button', { name: 'Delete' }).at(-1)!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Mortgage')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add fixed cost' })).toHaveFocus();
  });

  it('keeps an ended cost unless its last payment moves to another past month', () => {
    render(<MonthlyPage initialCosts={[carLoan]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Car loan' }));
    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Month' }), {
      target: { value: '8' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(dialog().getByText('Choose this month or later.')).toBeInTheDocument();

    fireEvent.change(payment('Last payment').getByRole('combobox', { name: 'Month' }), {
      target: { value: '9' },
    });
    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'First car' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(rows()).toEqual(['First car€380.00EndedLast payment: September 2026']);
  });

  it('closes on Escape and steps back from the delete question first', () => {
    render(<MonthlyPage initialCosts={[mortgage]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Mortgage' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(dialog().getByRole('heading', { name: 'Edit fixed cost' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('hides amounts but keeps work time and shares', () => {
    render(<MonthlyPage initialCosts={[mortgage, insurance]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    // Three cards, two rows, donut center, two chart bars, and two timeline milestones.
    expect(screen.getAllByText('Hidden')).toHaveLength(3 + 2 + 1 + 2 + 2);
    expect(screen.getByText('7 days and 6 hours of work')).toBeInTheDocument();
    expect(screen.getByText('36% of your monthly take home pay')).toBeInTheDocument();
  });

  it('shows the shortfall when fixed costs are more than take home pay', () => {
    render(<MonthlyPage initialCosts={[{ ...insurance, amount: 3_400 }]} />);
    expect(screen.getByText('Short each month')).toBeInTheDocument();
    const short = screen.getByText('Short each month').closest('div')!;
    expect(within(short).getByText('€400.00')).toBeInTheDocument();
    expect(within(short).queryByText(/per day/)).not.toBeInTheDocument();
  });

  it('stops adding at the limit', () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ ...insurance, id: `${index}` }));
    render(<MonthlyPage initialCosts={many} />);
    expect(screen.getByRole('button', { name: 'Add fixed cost' })).toBeDisabled();
    expect(screen.getByText('You can add up to 50 fixed costs.')).toBeInTheDocument();
  });
});

describe('Monthly bills', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 9, 21, 12) }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('adds a bill defaulting to previous month’s amount and takes the next one in its row', () => {
    render(<MonthlyPage />);
    expect(screen.getByRole('heading', { level: 2, name: 'Bills' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add bill' }));
    expect(dialog().getByRole('heading', { name: 'Add a bill' })).toBeInTheDocument();
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount' }), {
      target: { value: '-1' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(dialog().getByText('Enter a name.')).toBeInTheDocument();
    expect(dialog().getByText('Enter an amount of 0 or more.')).toBeInTheDocument();

    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Electricity' },
    });
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount' }), {
      target: { value: '91' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(monthTitle()).toBe('September 2026');
    expect(amount('Electricity')).toHaveValue('91.00');
    expect(monthTotal()).toBe('Total €91.00');
    expect(screen.getByRole('button', { name: 'Add bill' })).toHaveFocus();

    // A bill can start without an amount, which is then entered in the month.
    fireEvent.click(screen.getByRole('button', { name: 'Add bill' }));
    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Water' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(amount('Water')).toHaveValue('');
    fireEvent.change(amount('Water'), { target: { value: '34' } });
    fireEvent.blur(amount('Water'));
    expect(amount('Water')).toHaveValue('34.00');
    expect(monthTotal()).toBe('Total €125.00');
    const total = screen.getByText('Each month').closest('div')!;
    expect(within(total).getByText('€125.00')).toBeInTheDocument();
  });

  it('adds a bill defaulting to previous month and switches when another month is chosen', () => {
    render(<MonthlyPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Add bill' }));
    // The amount defaults to previous month, and any of the last twelve can be chosen.
    const month = dialog().getByRole('combobox', { name: 'Month' });
    expect(month).toHaveValue('2026-09');
    const options = within(month).getAllByRole('option');
    expect(options).toHaveLength(12);
    expect(options[0]).toHaveTextContent('October 2026');
    expect(options[1]).toHaveTextContent('September 2026');
    expect(options[11]).toHaveTextContent('November 2025');
    expect(dialog().getByRole('textbox', { name: 'Amount' })).toHaveAccessibleDescription(
      'Amount in EUR.',
    );

    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Water' },
    });
    fireEvent.change(month, { target: { value: '2026-10' } });
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount' }), {
      target: { value: '34' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(monthTitle()).toBe('October 2026');
    expect(amount('Water')).toHaveValue('34.00');
    expect(monthTotal()).toBe('Total €34.00');
  });

  it('shows one total with fixed costs and average bills, and what is left', () => {
    render(
      <MonthlyPage
        initialBills={[electricity, water]}
        initialCosts={[{ ...insurance, amount: 1_000 }]}
      />,
    );
    const total = screen.getByText('Each month').closest('div')!;
    expect(within(total).getByText('€1,111.25')).toBeInTheDocument();
    expect(within(total).getByText('8 days of work')).toBeInTheDocument();
    expect(
      within(total).getByText('Bills €111.25 on average · Fixed costs €1,000.00'),
    ).toBeInTheDocument();
    const left = screen.getByText('Left each month').closest('div')!;
    expect(within(left).getByText('€1,888.75')).toBeInTheDocument();
    expect(within(left).getByText('€62.27 per day')).toBeInTheDocument();
    expect(screen.getByText('Average €95.25 · 16% below average')).toBeInTheDocument();
    expect(screen.getByText('Average €32.00 · 6% below average')).toBeInTheDocument();
  });

  it('steps through the months with the arrows and the chart, starting on previous month', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    expect(monthTitle()).toBe('September 2026');
    expect(monthTotal()).toBe('Total €110.00');
    expect(screen.getByRole('button', { name: 'Next month' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(monthTitle()).toBe('October 2026');
    expect(monthTotal()).toBe('Total €125.00');
    expect(screen.getByRole('button', { name: 'Next month' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(monthTitle()).toBe('September 2026');
    expect(amount('Electricity')).toHaveValue('80.00');
    expect(amount('Water')).toHaveValue('30.00');

    const chart = screen.getByRole('group', { name: 'Bills per month' });
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(monthTitle()).toBe('November 2025');
    expect(amount('Water')).toHaveValue('');
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(monthTitle()).toBe('December 2025');
    expect(monthTotal()).toBe('No amounts yet.');

    fireEvent.change(amount('Water'), { target: { value: '29.5' } });
    fireEvent.blur(amount('Water'));
    expect(amount('Water')).toHaveValue('29.50');
    expect(monthTotal()).toBe('Total 1 of 2 €29.50');
  });

  it('colors the chart by bill, names them in a key, and gives every amount in a table', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    expect(chartKey()).toEqual(['Electricity', 'Water']);
    expect(thisMonthParts().map((part) => part.style.getPropertyValue('--bill-color'))).toEqual([
      'var(--color-series-1)',
      'var(--color-series-2)',
    ]);

    const table = within(screen.getByRole('table', { name: 'Bills per month' }));
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Month',
      'Electricity',
      'Water',
      'Total',
    ]);
    const october = table.getByRole('rowheader', { name: 'October 2026' }).closest('tr')!;
    expect([...october.cells].map((cell) => cell.textContent)).toEqual([
      'October 2026',
      '€91.00',
      '€34.00',
      '€125.00',
    ]);
    const november = table.getByRole('rowheader', { name: 'November 2025' }).closest('tr')!;
    expect([...november.cells].map((cell) => cell.textContent)).toEqual([
      'November 2025',
      '€90.00',
      '–',
      '€90.00',
    ]);
  });

  it('keeps the key for two bills or more and folds those past eight into Other', () => {
    render(<MonthlyPage initialBills={[electricity]} />);
    expect(chartKey()).toEqual([]);
    cleanup();

    const many = Array.from({ length: 10 }, (_, index): Bill => ({
      id: `b${index}`,
      name: `Bill ${index + 1}`,
      entries: [{ month: '2026-10', amount: 10 }],
    }));
    render(<MonthlyPage initialBills={many} />);
    const names = chartKey();
    expect(names).toHaveLength(9);
    expect(names.slice(-2)).toEqual(['Bill 8', 'Other']);
    // The ninth and tenth bill share the gray part, which has no color of its own.
    const parts = thisMonthParts();
    expect(parts).toHaveLength(9);
    expect(parts[8]?.style.flexGrow).toBe('20');
    expect(parts[8]?.style.getPropertyValue('--bill-color')).toBe('');
  });

  it('picks any of the last twelve months from the list under the month’s name', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    const picker = screen.getByRole('combobox', { name: 'Choose a month' });
    const options = within(picker).getAllByRole('option');
    expect(options).toHaveLength(13);
    expect(options[0]).toHaveTextContent('October 2026');
    expect(options[1]).toHaveTextContent('September 2026');
    expect(options[2]).toHaveTextContent('August 2026 · no amounts');
    expect(options[11]).toHaveTextContent('November 2025');

    fireEvent.change(picker, { target: { value: '2026-01' } });
    expect(monthTitle()).toBe('January 2026');
    expect(amount('Electricity')).toHaveValue('120.00');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(picker).toHaveValue('2026-02');
  });

  it('points out an amount forgotten last month and opens that month to enter it', () => {
    const gas: Bill = { id: 'g', name: 'Gas', entries: [{ month: '2026-08', amount: 40 }] };
    render(<MonthlyPage initialBills={[electricity, water, gas]} />);
    expect(screen.getByText('No amount for September yet: Gas.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enter amounts' }));
    expect(monthTitle()).toBe('September 2026');
    expect(amount('Gas')).toHaveFocus();
    expect(screen.getByText(/No amount for September/)).toBeInTheDocument();
    fireEvent.change(amount('Gas'), { target: { value: '38' } });
    fireEvent.blur(amount('Gas'));

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(monthTitle()).toBe('October 2026');
    expect(screen.queryByText(/No amount for/)).not.toBeInTheDocument();
  });

  it('enters an amount for an earlier month, clears one, and rejects one that is not a number', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(monthTitle()).toBe('August 2026');
    fireEvent.change(amount('Water'), { target: { value: '28' } });
    fireEvent.blur(amount('Water'));
    expect(monthTotal()).toBe('Total 1 of 2 €28.00');

    fireEvent.change(amount('Water'), { target: { value: '' } });
    fireEvent.blur(amount('Water'));
    expect(monthTotal()).toBe('No amounts yet.');

    fireEvent.change(amount('Electricity'), { target: { value: 'lots' } });
    fireEvent.blur(amount('Electricity'));
    expect(amount('Electricity')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter an amount of 0 or more.')).toBeInTheDocument();
    expect(monthTotal()).toBe('No amounts yet.');
    fireEvent.change(amount('Electricity'), { target: { value: '70' } });
    expect(amount('Electricity')).toHaveAttribute('aria-invalid', 'false');
  });

  it('moves on to the next bill with Enter', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    amount('Electricity').focus();
    fireEvent.keyDown(amount('Electricity'), { key: 'Enter' });
    expect(amount('Water')).toHaveFocus();
    fireEvent.keyDown(amount('Water'), { key: 'Enter' });
    expect(amount('Water')).not.toHaveFocus();
  });

  it('renames a bill and asks before deleting it with its amounts', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Water' }));
    expect(dialog().getByRole('heading', { name: 'Edit bill' })).toBeInTheDocument();
    expect(dialog().queryByRole('textbox', { name: /Amount/ })).not.toBeInTheDocument();
    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Water and sewage' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(amount('Water and sewage')).toHaveValue('30.00');
    expect(screen.getByRole('button', { name: 'Edit Water and sewage' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Electricity' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
    expect(dialog().getByRole('heading', { name: 'Delete Electricity?' })).toBeInTheDocument();
    expect(
      dialog().getByText('This removes the bill and all its amounts from this device.'),
    ).toBeInTheDocument();
    fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('textbox', { name: 'Electricity' })).not.toBeInTheDocument();
    expect(monthTotal()).toBe('Total €30.00');
    expect(screen.getByRole('button', { name: 'Add bill' })).toHaveFocus();
  });

  it('masks amounts while hidden but keeps how a month compares', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.queryByText(/€\d/)).not.toBeInTheDocument();
    expect(amount('Electricity')).toHaveAttribute('data-masked', 'true');
    expect(screen.getByText('16% below average')).toBeInTheDocument();
    expect(screen.getByText('6 hours and 26 minutes of work')).toBeInTheDocument();
  });

  it('marks a bill without recent amounts and keeps it out of the average', () => {
    const old: Bill = { id: 'o', name: 'Old phone', entries: [{ month: '2024-05', amount: 50 }] };
    render(<MonthlyPage initialBills={[old, water]} />);
    expect(screen.getByText('No amounts in the last 12 months')).toBeInTheDocument();
    expect(amount('Old phone')).toHaveValue('');
    const total = screen.getByText('Each month').closest('div')!;
    expect(within(total).getByText('€32.00')).toBeInTheDocument();
  });

  it('does not divide by zero when a zero-average bill has a positive older month', () => {
    const seasonal: Bill = {
      id: 's',
      name: 'Seasonal',
      entries: [
        { month: '2024-05', amount: 50 },
        { month: '2026-10', amount: 0 },
      ],
    };
    render(<MonthlyPage initialBills={[seasonal]} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Choose a month' }), {
      target: { value: '2024-05' },
    });
    const note = document.querySelector('.bill-row-note')?.textContent ?? '';
    expect(note).toBe('Average €0.00');
    expect(note).not.toContain('∞');
    expect(note).not.toContain('NaN');
  });

  it('exposes Hidden text instead of raw dots for masked chart averages', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    const key = document.querySelector<HTMLElement>('.bills-chart-key')!;
    expect(key).toHaveTextContent('Average ••••Hidden');
    expect(within(key).getByText('Hidden')).toHaveClass('visually-hidden');
  });

  it('adds, edits, displays, and masks quarterly and yearly fixed costs', () => {
    render(<MonthlyPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Add fixed cost' }));
    fireEvent.change(dialog().getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Car insurance' },
    });
    fireEvent.click(dialog().getByRole('radio', { name: 'Yearly' }));
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount each year' }), {
      target: { value: '1200' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    expect(rows()).toEqual([
      'Car insurance€100.005 hours and 47 minutes of work3%3% of your pay€1,200.00 a year',
    ]);
    const total = screen.getByText('Each month').closest('div')!;
    expect(within(total).getByText('€100.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Car insurance' }));
    expect(dialog().getByRole('radio', { name: 'Yearly' })).toBeChecked();
    expect(dialog().getByRole('textbox', { name: 'Amount each year' })).toHaveValue('1200');
    fireEvent.click(dialog().getByRole('radio', { name: 'Quarterly' }));
    fireEvent.change(dialog().getByRole('textbox', { name: 'Amount every 3 months' }), {
      target: { value: '300' },
    });
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(rows()).toEqual([
      'Car insurance€100.005 hours and 47 minutes of work3%3% of your pay€300.00 every 3 months',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    expect(rows()[0]).toContain('Quarterly');
  });

  it('shows the monthly income allocation breakdown and switches sections', () => {
    render(
      <MonthlyPage
        initialBills={[electricity, water]}
        initialCosts={[{ ...insurance, amount: 1_000 }]}
      />,
    );
    const allocation = screen.getByRole('group', { name: 'Monthly income breakdown' });
    expect(allocation).toHaveTextContent(/Fixed costs \(33%\)/);
    expect(allocation).toHaveTextContent(/Bills \(4%\)/);
    expect(allocation).toHaveTextContent(/Left each month \(63%\)/);

    const sections = document.querySelector('.monthly-sections')!;
    expect(sections).toHaveAttribute('data-section', 'bills');
    fireEvent.click(screen.getByRole('radio', { name: 'Fixed costs (1)' }));
    expect(sections).toHaveAttribute('data-section', 'fixed-costs');
    fireEvent.click(screen.getByRole('radio', { name: 'Bills (2)' }));
    expect(sections).toHaveAttribute('data-section', 'bills');
  });

  it('switches the overview and fixed cost rows between monthly and yearly totals', () => {
    render(
      <MonthlyPage
        initialBills={[electricity, water]}
        initialCosts={[{ ...insurance, amount: 1_000 }, carLoan]}
      />,
    );
    expect(screen.getByText('Ended (1)')).toBeInTheDocument();
    const overview = document.querySelector<HTMLElement>('.monthly-total')!;
    expect(within(overview).getByText('€1,111.25')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }));
    expect(within(overview).getByText('Each year')).toBeInTheDocument();
    expect(within(overview).getByText('€13,335.00')).toBeInTheDocument();
    const left = document.querySelector<HTMLElement>('.monthly-left')!;
    expect(within(left).getByText('Left each year')).toBeInTheDocument();
    expect(within(left).getByText('€22,665.00')).toBeInTheDocument();
    expect(rows()[0]).toContain('€12,000.00');
  });

  it('offers a one-tap repeat button for an empty bill based on its previous month', () => {
    const partialWater: Bill = {
      id: 'w',
      name: 'Water',
      entries: [{ month: '2026-08', amount: 30 }],
    };
    render(<MonthlyPage initialBills={[electricity, partialWater]} />);
    expect(monthTotal()).toBe('Total 1 of 2 €80.00');
    expect(amount('Water')).toHaveAttribute('placeholder', '30.00');

    const repeat = screen.getByRole('button', { name: 'Use €30.00 for Water' });
    fireEvent.click(repeat);
    expect(amount('Water')).toHaveValue('30.00');
    expect(monthTotal()).toBe('Total €110.00');
    expect(screen.queryByRole('button', { name: /Use €30\.00/ })).not.toBeInTheDocument();
  });

  it('exports the bills table as CSV and disables export when no amounts exist', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const createObjectURL = vi.fn(() => 'blob:bills-csv');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = createObjectURL;
        static override revokeObjectURL = revokeObjectURL;
      },
    );
    try {
      const empty = render(<MonthlyPage initialBills={[{ id: 'b', name: 'Gas', entries: [] }]} />);
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
      empty.unmount();

      render(<MonthlyPage initialBills={[electricity, water]} />);
      const exportButton = screen.getByRole('button', { name: 'Export CSV' });
      expect(exportButton).toBeEnabled();
      fireEvent.click(exportButton);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('renders interactive fixed cost breakdown charts, timeline milestones, and Other grouping', () => {
    const scheduled: FixedCost = {
      id: 's',
      name: 'Gym',
      amount: 50,
      firstPayment: '2027-01',
      lastPayment: null,
    };
    const first = render(<MonthlyPage initialCosts={[mortgage, insurance, scheduled]} />);
    const bars = within(screen.getByRole('list', { name: 'Fixed costs breakdown' }));
    const mortgageBar = bars.getByRole('button', { name: /Mortgage/ });
    expect(document.querySelector('.fixed-costs-donut-value')).toHaveTextContent('€1,070.00');

    fireEvent.click(mortgageBar);
    expect(mortgageBar).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.fixed-costs-donut-label')).toHaveTextContent('Mortgage');
    expect(document.querySelector('.fixed-costs-donut-value')).toHaveTextContent('89%');

    fireEvent.click(mortgageBar);
    expect(mortgageBar).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Upcoming changes')).toBeInTheDocument();
    expect(screen.getByText('Starts: Gym')).toBeInTheDocument();
    expect(screen.getByText('After Mortgage')).toBeInTheDocument();
    first.unmount();

    const many = Array.from({ length: 10 }, (_, index): FixedCost => ({
      id: `f${index}`,
      name: `Cost ${index + 1}`,
      amount: 100 - index,
      firstPayment: null,
      lastPayment: null,
    }));
    render(<MonthlyPage initialCosts={many} />);
    const manyBars = within(screen.getByRole('list', { name: 'Fixed costs breakdown' }));
    expect(manyBars.getAllByRole('button')).toHaveLength(9);
    expect(manyBars.getByRole('button', { name: /Other/ })).toBeInTheDocument();
    expect(screen.queryByText('Upcoming changes')).not.toBeInTheDocument();
  });

  it('holds and releases the section height floor when switching mobile sections while scrolled', () => {
    render(<MonthlyPage initialBills={[electricity, water]} />);
    const sections = document.querySelector<HTMLElement>('.monthly-sections')!;
    let currentScrollY = 420;
    let sectionsTop = 220;
    const scrollTo = vi.fn((options?: ScrollToOptions) => {
      if (typeof options?.top === 'number') currentScrollY = options.top;
    });
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => currentScrollY);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);
    vi.spyOn(window, 'scrollTo').mockImplementation(scrollTo as typeof window.scrollTo);
    vi.spyOn(sections, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, sectionsTop, 360, 400),
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Fixed costs' }));
    expect(sections.style.minBlockSize).toBe('624px');

    // Scrolling upward shrinks the temporary floor in lockstep.
    currentScrollY = 200;
    sectionsTop = 440;
    fireEvent.scroll(window);
    expect(sections.style.minBlockSize).toBe('404px');

    // Reaching the top releases the floor completely.
    currentScrollY = 0;
    sectionsTop = 640;
    fireEvent.scroll(window);
    expect(sections.style.minBlockSize).toBe('');

    // Resizing to desktop also clears an active floor.
    currentScrollY = 420;
    sectionsTop = 220;
    fireEvent.click(screen.getByRole('radio', { name: 'Bills (2)' }));
    expect(sections.style.minBlockSize).toBe('624px');
    vi.stubGlobal('matchMedia', () => ({ matches: true }) as MediaQueryList);
    try {
      fireEvent.resize(window);
      expect(sections.style.minBlockSize).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
