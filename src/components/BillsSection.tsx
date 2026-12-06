import {
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { flushSync } from 'react-dom';
import BarChart3 from 'lucide-react/icons/bar-chart-3';
import ChevronDown from 'lucide-react/icons/chevron-down';
import ChevronLeft from 'lucide-react/icons/chevron-left';
import ChevronRight from 'lucide-react/icons/chevron-right';
import CornerDownLeft from 'lucide-react/icons/corner-down-left';
import Pencil from 'lucide-react/icons/pencil';

import {
  billAmount,
  billHistoryMonths,
  monthlyBillTotals,
  mergeBill,
  billStats,
  MAX_BILLS,
  missedLastMonth,
  previousBillAmount,
  summarizeBills,
  withBillAmount,
  withoutBillAmount,
  type Bill,
  type BillStats,
  type MissedMonth,
  type MonthTotal,
} from '../domain/bills';
import { createTranslator, type Translator } from '../domain/i18n';
import { formatDecimalInput, parseDecimalInput } from '../domain/input';
import { currencyDigits, formatCurrency, getCurrencySymbol } from '../domain/locale';
import { monthDate } from '../domain/months';
import { formatIncomePercentage } from '../domain/priceText';
import type { AffordiSettings } from '../domain/storage';
import { afterStorageSave } from '../domain/storageSync';
import { billColor } from './billColor';
import { BillDialog } from './BillDialog';
import { BillsChart } from './BillsChart';
import { useDecimalInput } from './useDecimalInput';
import { FieldError } from './FieldError';
import { ListHeading, Money, useEditDialog } from './MonthlyCosts';

const MONTH_TITLE_ID = 'bill-month-title';

interface AverageComparison {
  text: string;
  trend: 'above' | 'below' | null;
}

/** A bill's average, and how the month's amount compares with it. */
function averageNote(
  stats: BillStats,
  amount: number | null,
  hidden: boolean,
  settings: AffordiSettings,
  copy: Translator,
): AverageComparison {
  if (stats.average === null) return { text: copy.t('bills.noRecent'), trend: null };
  const parts = hidden
    ? []
    : [
        copy.t('bills.chartAverage', {
          amount: formatCurrency(stats.average, settings.currency, copy.locale),
        }),
      ];
  const change = amount === null || stats.average <= 0 ? 0 : amount / stats.average - 1;
  let trend: 'above' | 'below' | null = null;
  // A difference that rounds to a whole 0% is no difference worth naming.
  if (Math.round(Math.abs(change) * 100) > 0) {
    trend = change > 0 ? 'above' : 'below';
    const percentage = formatIncomePercentage(Math.abs(change) * 100, copy.locale);
    parts.push(
      copy.t(change > 0 ? 'bills.above' : 'bills.below', {
        percentage: copy.t('fixedCosts.share', { percentage }),
      }),
    );
  }
  return { text: parts.join(' · '), trend };
}

/** Enter moves on to the next bill's amount, or leaves the last one. */
function moveToNextAmount(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  const input = event.currentTarget;
  const inputs = [...(input.closest('ul')?.querySelectorAll('input') ?? [])];
  const next = inputs[inputs.indexOf(input) + 1];
  if (next === undefined) input.blur();
  else next.focus();
}

interface BillAmountRowProps {
  bill: Bill;
  /** Whether the bill was just added or saved, which makes its row glow for a moment. */
  changed: boolean;
  /** The bill's color in the chart. */
  color: CSSProperties;
  copy: Translator;
  hidden: boolean;
  month: string;
  now: Date;
  onChange: (bill: Bill) => void;
  onEdit: (bill: Bill, opener: HTMLElement) => void;
  settings: AffordiSettings;
}

/** A valid draft persists while typing; blur formats it and reports incomplete input. */
function useBillDraft(
  bill: Bill,
  month: string,
  settings: AffordiSettings,
  onChange: (bill: Bill) => void,
) {
  const copy = createTranslator(settings.language);
  const saved = billAmount(bill, month);
  // Amounts read back with the currency's usual decimals, such as 91.00.
  const shown = (amount: number) =>
    formatDecimalInput(amount, copy.locale, currencyDigits(settings.currency, copy.locale));
  const [editing, setEditing] = useState(false);
  const decimal = useDecimalInput(
    saved === null ? '' : shown(saved),
    copy.locale,
    currencyDigits(settings.currency, copy.locale),
    !editing,
  );
  const draft = decimal.value;
  const setDraft = decimal.setValue;
  const [error, setError] = useState(false);
  function commit() {
    setEditing(false);
    const amount = parseDecimalInput(draft, copy.locale);
    const invalid = draft.trim() !== '' && (amount === null || amount < 0);
    setError(invalid);
    if (!invalid && amount !== null) setDraft(shown(amount));
  }

  function updateDraft(value: string) {
    setDraft(value);
    setError(false);
    const amount = parseDecimalInput(value, copy.locale);
    if (value.trim() === '') onChange(withoutBillAmount(bill, month));
    else if (amount !== null && amount >= 0) onChange(withBillAmount(bill, month, amount));
  }
  return { draft, error, commit, updateDraft, setEditing, shown };
}

interface BillAmountInputProps {
  bill: Bill;
  copy: Translator;
  describedBy: string;
  draft: string;
  error: boolean;
  hidden: boolean;
  id: string;
  onBlur: () => void;
  onChange: (value: string) => void;
  onFocus: () => void;
  previous: number | null;
  settings: AffordiSettings;
  shown: (amount: number) => string;
}

function BillAmountInput({
  bill,
  copy,
  describedBy,
  draft,
  error,
  hidden,
  id,
  onBlur,
  onChange,
  onFocus,
  previous,
  settings,
  shown,
}: BillAmountInputProps) {
  const canRepeat = previous !== null && draft.trim() === '';
  const repeatLabel =
    previous === null
      ? undefined
      : copy.t('bills.repeatPrevious', {
          amount: formatCurrency(previous, settings.currency, copy.locale),
          name: bill.name,
        });

  return (
    <span className="input-with-prefix bill-row-input">
      <span aria-hidden="true" className="input-prefix">
        {getCurrencySymbol(settings.currency, copy.locale)}
      </span>
      <input
        aria-describedby={describedBy === '' ? undefined : describedBy}
        aria-invalid={error}
        autoComplete="off"
        data-masked={hidden}
        enterKeyHint="next"
        id={id}
        inputMode="decimal"
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onKeyDown={moveToNextAmount}
        placeholder={canRepeat ? shown(previous) : copy.t('bills.amountLabel')}
        spellCheck={false}
        type="text"
        value={draft}
      />
      {canRepeat && (
        <button
          aria-label={repeatLabel}
          className="bill-repeat-button"
          onClick={() => onChange(shown(previous))}
          title={repeatLabel}
          type="button"
        >
          <CornerDownLeft aria-hidden="true" size={14} strokeWidth={2.25} />
        </button>
      )}
    </span>
  );
}

function BillAmountRow({
  bill,
  changed,
  color,
  copy,
  hidden,
  month,
  now,
  onChange,
  onEdit,
  settings,
}: BillAmountRowProps) {
  const { draft, error, commit, updateDraft, setEditing, shown } = useBillDraft(
    bill,
    month,
    settings,
    onChange,
  );
  const saved = billAmount(bill, month);
  const previous = saved === null && !hidden ? previousBillAmount(bill, month) : null;
  const id = `bill-amount-${bill.id}`;
  const note = averageNote(billStats(bill, now), saved, hidden, settings, copy);
  const describedBy = [note.text === '' ? '' : `${id}-note`, error ? `${id}-error` : '']
    .filter((part) => part !== '')
    .join(' ');

  return (
    <li className="bill-row" data-changed={changed || undefined}>
      <label className="bill-row-name" htmlFor={id}>
        <span aria-hidden="true" className="bills-swatch" style={color} />
        {bill.name}
      </label>
      <button
        aria-label={copy.t('bills.edit', { name: bill.name })}
        className="icon-button bill-row-edit"
        onClick={(event) => onEdit(bill, event.currentTarget)}
        type="button"
      >
        <Pencil aria-hidden="true" size={15} strokeWidth={2} />
      </button>
      <BillAmountInput
        bill={bill}
        copy={copy}
        describedBy={describedBy}
        draft={draft}
        error={error}
        hidden={hidden}
        id={id}
        onBlur={commit}
        onChange={updateDraft}
        onFocus={() => setEditing(true)}
        previous={previous}
        settings={settings}
        shown={shown}
      />
      <span
        className="bill-row-note"
        data-trend={note.trend ?? undefined}
        id={`${id}-note`}
        aria-hidden={note.text === ''}
      >
        {note.text || '\u00a0'}
      </span>
      <FieldError error={error ? copy.t('validation.billAmount') : undefined} id={`${id}-error`} />
    </li>
  );
}

interface MonthPickerProps {
  copy: Translator;
  index: number;
  onSelect: (index: number) => void;
  totals: readonly MonthTotal[];
}

/**
 * The month's name, which opens every retained month, newest first, so an amount
 * forgotten months ago is two taps away. The list is the phone's own picker.
 */
function MonthPicker({ copy, index, onSelect, totals }: MonthPickerProps) {
  const current = totals[index]!;
  return (
    <div className="bill-month-picker">
      <h3 aria-live="polite" id={MONTH_TITLE_ID}>
        {copy.month(monthDate(current.month), true)}
      </h3>
      <ChevronDown aria-hidden="true" className="bill-month-chevron" size={16} strokeWidth={2} />
      <select
        aria-label={copy.t('bills.chooseMonth')}
        onChange={(event) =>
          onSelect(totals.findIndex(({ month }) => month === event.target.value))
        }
        value={current.month}
      >
        {totals.toReversed().map(({ month, total }) => {
          const name = copy.month(monthDate(month), true);
          return (
            <option key={month} value={month}>
              {total === null ? copy.t('bills.monthNoAmounts', { month: name }) : name}
            </option>
          );
        })}
      </select>
    </div>
  );
}

interface MissedNoteProps {
  copy: Translator;
  missed: MissedMonth;
  onEnter: () => void;
}

/** Names the bills with no amount for last month yet, with a button that opens that month. */
function MissedNote({ copy, missed, onEnter }: MissedNoteProps) {
  return (
    <div className="bill-missed">
      <p>
        {copy.t('bills.missed', {
          month: copy.month(monthDate(missed.month), false),
          names: copy.list(missed.bills.map((bill) => bill.name)),
        })}
      </p>
      <button className="pill-button" onClick={onEnter} type="button">
        {copy.t('bills.enterMissed')}
      </button>
    </div>
  );
}

interface BillMonthProps {
  bills: readonly Bill[];
  /** The bill just added or saved, or null. */
  changedId: string | null;
  copy: Translator;
  hidden: boolean;
  index: number;
  missed: MissedMonth | null;
  now: Date;
  onAnimationEnd: (event: AnimationEvent<HTMLElement>) => void;
  onBillChange: (bill: Bill) => void;
  onEdit: (bill: Bill, opener: HTMLElement) => void;
  onEnterMissed: () => void;
  onSelect: (index: number) => void;
  settings: AffordiSettings;
  totals: readonly MonthTotal[];
}

interface BillMonthTotalProps {
  billsCount: number;
  copy: Translator;
  enteredCount: number;
  hidden: boolean;
  settings: AffordiSettings;
  total: number | null;
}

function BillMonthTotal({
  billsCount,
  copy,
  enteredCount,
  hidden,
  settings,
  total,
}: BillMonthTotalProps) {
  return (
    <p className="bill-month-total" data-empty={total === null || undefined}>
      {total === null ? (
        copy.t('bills.noAmounts')
      ) : (
        <>
          <span className="bill-month-total-label">
            <span>{copy.t('bills.total')}</span>
            {enteredCount < billsCount && (
              <>
                {' '}
                <span className="bill-entered-count">
                  {copy.t('bills.enteredCount', { entered: enteredCount, total: billsCount })}
                </span>
              </>
            )}
          </span>{' '}
          <Money copy={copy} hidden={hidden} settings={settings} value={total} />
        </>
      )}
    </p>
  );
}

/** The bills of one month, entered together and added up, with the month's own controls. */
function BillMonth({
  bills,
  changedId,
  copy,
  hidden,
  index,
  missed,
  now,
  onAnimationEnd,
  onBillChange,
  onEdit,
  onEnterMissed,
  onSelect,
  settings,
  totals,
}: BillMonthProps) {
  const current = totals[index]!;
  const first = index === 0;
  const last = index === totals.length - 1;
  const enteredCount = bills.filter((bill) => billAmount(bill, current.month) !== null).length;
  return (
    <div className="bill-month">
      <div className="bill-month-head">
        {/* aria-disabled keeps focus on a button that reaches the end. */}
        <button
          aria-disabled={first || undefined}
          aria-label={copy.t('bills.previousMonth')}
          className="icon-button"
          onClick={() => !first && onSelect(index - 1)}
          type="button"
        >
          <ChevronLeft aria-hidden="true" size={20} strokeWidth={2} />
        </button>
        <MonthPicker copy={copy} index={index} onSelect={onSelect} totals={totals} />
        <button
          aria-disabled={last || undefined}
          aria-label={copy.t('bills.nextMonth')}
          className="icon-button"
          onClick={() => !last && onSelect(index + 1)}
          type="button"
        >
          <ChevronRight aria-hidden="true" size={20} strokeWidth={2} />
        </button>
      </div>
      <ul aria-labelledby={MONTH_TITLE_ID} className="bill-rows" onAnimationEnd={onAnimationEnd}>
        {bills.map((bill, billIndex) => (
          <BillAmountRow
            bill={bill}
            changed={bill.id === changedId}
            color={billColor(billIndex)}
            copy={copy}
            hidden={hidden}
            key={`${bill.id}:${current.month}`}
            month={current.month}
            now={now}
            onChange={onBillChange}
            onEdit={onEdit}
            settings={settings}
          />
        ))}
      </ul>
      <BillMonthTotal
        billsCount={bills.length}
        copy={copy}
        enteredCount={enteredCount}
        hidden={hidden}
        settings={settings}
        total={current.total}
      />
      {missed !== null && <MissedNote copy={copy} missed={missed} onEnter={onEnterMissed} />}
    </div>
  );
}

interface BillsSectionProps {
  bills: readonly Bill[];
  copy: Translator;
  hidden: boolean;
  now: Date;
  onBillsChange: (bills: Bill[]) => void | Promise<void>;
  settings: AffordiSettings;
}

/**
 * Bills that change from month to month. The chart picks a month of the last year, and
 * the month's amounts are entered together below it.
 */
export function BillsSection({
  bills,
  copy,
  hidden,
  now,
  onBillsChange,
  settings,
}: BillsSectionProps) {
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const dialog = useEditDialog<Bill>(addButtonRef);
  const summary = summarizeBills(bills, now);
  const months = billHistoryMonths(bills, now);
  const history = monthlyBillTotals(bills, now, months);
  const chartOffset = months.length - summary.totals.length;
  // The chosen month, until it leaves the retained history; previous month until one is chosen.
  const [chosen, setChosen] = useState<string | null>(null);
  const chosenIndex = chosen === null ? -1 : months.indexOf(chosen);
  const defaultIndex = Math.max(0, months.length - 2);
  const selected = chosenIndex === -1 ? defaultIndex : chosenIndex;
  const month = months[selected]!;

  const missed = missedLastMonth(bills, now);

  function select(index: number) {
    setChosen(months[index] ?? null);
  }

  /** Opens last month at its first missing amount, in the same tap so a phone shows its keyboard. */
  function enterMissed() {
    if (missed === null) return;
    flushSync(() => setChosen(missed.month));
    document.getElementById(`bill-amount-${missed.bills[0]!.id}`)?.focus();
  }

  function change(bill: Bill) {
    void onBillsChange(bills.map((saved) => (saved.id === bill.id ? bill : saved)));
  }

  function save(bill: Bill) {
    const latest = bills.find((saved) => saved.id === bill.id);
    const base = dialog.editing ?? null;
    if (base !== null && latest === undefined) {
      dialog.close();
      return;
    }
    const updated = base !== null && latest !== undefined ? mergeBill(base, bill, latest) : bill;
    const saving = onBillsChange(
      latest !== undefined
        ? bills.map((saved) => (saved.id === bill.id ? updated : saved))
        : [...bills, updated],
    );
    afterStorageSave(saving, () => {
      // A new bill's amount may be for another month, which then shows it in place.
      const added = latest !== undefined ? undefined : updated.entries[0]?.month;
      if (added !== undefined) setChosen(added);
      dialog.saved(updated);
    });
  }

  function remove(bill: Bill) {
    afterStorageSave(onBillsChange(bills.filter((saved) => saved.id !== bill.id)), dialog.close);
  }

  return (
    <section aria-labelledby="bill-list-title" className="monthly-section bills">
      <ListHeading
        addButtonRef={addButtonRef}
        addLabel={copy.t('bills.add')}
        addShortLabel={copy.t(bills.length === 0 ? 'bills.add' : 'bills.addShort')}
        id="bill-list-title"
        limitNote={bills.length >= MAX_BILLS ? copy.t('bills.limit', { count: MAX_BILLS }) : null}
        onAdd={(opener) => dialog.open(null, opener)}
        title={copy.t('bills.list')}
      />
      {bills.length > 0 && (
        <>
          <BillMonth
            bills={bills}
            changedId={dialog.changedId}
            copy={copy}
            hidden={hidden}
            index={selected}
            missed={missed}
            now={now}
            onAnimationEnd={dialog.onAnimationEnd}
            onBillChange={change}
            onEdit={dialog.open}
            onEnterMissed={enterMissed}
            onSelect={select}
            settings={settings}
            totals={history}
          />
          <details className="bills-chart-disclosure">
            <summary>
              <span className="disclosure-title">
                <BarChart3 aria-hidden="true" size={18} strokeWidth={2} />
                {copy.t('bills.chartTitle')}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="disclosure-chevron"
                size={18}
                strokeWidth={2}
              />
            </summary>
            <BillsChart
              bills={bills}
              copy={copy}
              currency={settings.currency}
              hidden={hidden}
              monthTitleId={MONTH_TITLE_ID}
              onSelect={(index) => select(index + chartOffset)}
              selected={selected - chartOffset}
              summary={summary}
            />
          </details>
        </>
      )}

      {dialog.editing !== undefined && (
        <BillDialog
          bill={dialog.editing}
          copy={copy}
          currency={settings.currency}
          month={month}
          months={months}
          onClose={dialog.close}
          onDelete={remove}
          onSave={save}
        />
      )}
    </section>
  );
}
