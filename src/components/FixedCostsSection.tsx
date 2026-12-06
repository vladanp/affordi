import { useRef } from 'react';
import ChevronDown from 'lucide-react/icons/chevron-down';
import PieChart from 'lucide-react/icons/pie-chart';

import { formatWorkDuration } from '../domain/duration';
import { formatProgress } from '../domain/earningsText';
import {
  isFixedCostDue,
  isPaidOff,
  isScheduled,
  MAX_FIXED_COSTS,
  monthlyCostFigures,
  monthlyEquivalent,
  paidShare,
  paymentProgress,
  sortFixedCosts,
  summarizeLoans,
  type FixedCost,
  type LoansSummary,
  type PaymentProgress,
} from '../domain/fixedCosts';
import type { Translator } from '../domain/i18n';
import { formatCurrency } from '../domain/locale';
import { monthStart, parseMonth } from '../domain/months';
import { formatIncomePercentage } from '../domain/priceText';
import type { AffordiSettings } from '../domain/storage';
import { afterStorageSave, mergeChanges } from '../domain/storageSync';
import { FixedCostDialog } from './FixedCostDialog';
import { FixedCostsChart } from './FixedCostsChart';
import { ItemRow, ListHeading, Money, useEditDialog, type OverviewPeriod } from './MonthlyCosts';

const MONTHS_PER_YEAR = 12;

/** The last payment as a line, such as "Last payment: March 2049". */
function lastPaymentNote(lastPayment: string | null, copy: Translator): string | null {
  const last = lastPayment === null ? null : parseMonth(lastPayment);
  if (last === null) return null;
  return copy.t('fixedCosts.lastPayment', { month: copy.month(monthStart(last), true) });
}

/** The billed cadence for quarterly or yearly costs, keeping amounts hidden when masked. */
function cadenceNote(
  cost: FixedCost,
  hidden: boolean,
  settings: AffordiSettings,
  copy: Translator,
): string | null {
  const frequency = cost.frequency ?? 'monthly';
  if (frequency === 'monthly') return null;
  if (hidden) return copy.t(`fixedCosts.frequency.${frequency}`);
  const price = formatCurrency(cost.amount, settings.currency, copy.locale);
  return copy.t(frequency === 'quarterly' ? 'price.quarterly' : 'price.yearly', { price });
}

/**
 * What is paid and left, such as "€31,350.00 paid · €256,500.00 left", or only the paid
 * share while amounts are hidden.
 */
function progressNote(
  progress: PaymentProgress,
  hidden: boolean,
  settings: AffordiSettings,
  copy: Translator,
): string | null {
  if (hidden) {
    const share = paidShare(progress);
    if (share === null) return null;
    return copy.t('fixedCosts.paidShare', { percentage: formatProgress(share, copy.locale) });
  }

  const money = (value: number) => formatCurrency(value, settings.currency, copy.locale);
  const { paid, left } = progress;
  if (left !== null && left > 0) {
    return paid === null
      ? copy.t('fixedCosts.leftToPay', { amount: money(left) })
      : copy.t('fixedCosts.paidAndLeft', { paid: money(paid), left: money(left) });
  }
  if (paid === null || paid <= 0) return null;
  const key = left === null ? 'fixedCosts.paidSoFar' : 'fixedCosts.paidInTotal';
  return copy.t(key, { amount: money(paid) });
}

/** What a row says under its name: its work time and share of pay, or that it ended. */
function rowFigures(
  cost: FixedCost,
  settings: AffordiSettings,
  now: Date,
  copy: Translator,
  period: OverviewPeriod,
) {
  if (isScheduled(cost, now)) return { details: copy.t('fixedCosts.scheduled'), share: null };
  if (isPaidOff(cost, now)) return { details: copy.t('fixedCosts.ended'), share: null };
  const figures = monthlyCostFigures(monthlyEquivalent(cost), settings);
  if (figures === null) return { details: '', share: null };
  const multiplier = period === 'yearly' ? MONTHS_PER_YEAR : 1;
  const duration = formatWorkDuration(figures.workHours * multiplier, settings, settings.language);
  return {
    details: duration === null ? '' : copy.ofWork(duration),
    share: formatIncomePercentage(figures.percentage, copy.locale),
  };
}

interface FixedCostRowProps {
  changed: boolean;
  copy: Translator;
  cost: FixedCost;
  hidden: boolean;
  now: Date;
  onEdit: (cost: FixedCost, opener: HTMLElement) => void;
  period: OverviewPeriod;
  settings: AffordiSettings;
}

function FixedCostRow({
  changed,
  copy,
  cost,
  hidden,
  now,
  onEdit,
  period,
  settings,
}: FixedCostRowProps) {
  const ended = isPaidOff(cost, now);
  const { details, share } = rowFigures(cost, settings, now, copy, period);
  const progress = paymentProgress(cost, now);
  const multiplier = !ended && period === 'yearly' ? MONTHS_PER_YEAR : 1;
  const notes = [
    cadenceNote(cost, hidden, settings, copy),
    progressNote(progress, hidden, settings, copy) ??
      ((progress.paid !== null && progress.paid > 0) ||
      (progress.left !== null && progress.left > 0)
        ? '\u00a0'
        : null),
    lastPaymentNote(cost.lastPayment, copy),
  ].filter((note) => note !== null);
  return (
    <ItemRow
      amount={
        <Money
          copy={copy}
          hidden={hidden}
          settings={settings}
          value={monthlyEquivalent(cost) * multiplier}
        />
      }
      changed={changed}
      copy={copy}
      details={details}
      editLabel={copy.t('fixedCosts.edit', { name: cost.name })}
      muted={ended}
      name={cost.name}
      meter={paidShare(progress)}
      notes={notes}
      onEdit={(opener) => onEdit(cost, opener)}
      share={share}
    />
  );
}

interface LoansCardProps {
  copy: Translator;
  hidden: boolean;
  loans: LoansSummary;
  settings: AffordiSettings;
}

/** What is left to pay on loans, and how much is paid once every first payment is known. */
function LoansCard({ copy, hidden, loans, settings }: LoansCardProps) {
  const share = paidShare(loans);
  let paidNote: string | null = null;
  if (share !== null && hidden) {
    paidNote = copy.t('fixedCosts.paidShare', { percentage: formatProgress(share, copy.locale) });
  } else if (share !== null && loans.paid !== null) {
    paidNote = copy.t('fixedCosts.loansPaid', {
      paid: formatCurrency(loans.paid, settings.currency, copy.locale),
      total: formatCurrency(loans.paid + loans.left, settings.currency, copy.locale),
    });
  }

  return (
    <div className="stat-card fixed-costs-loans">
      <p className="stat-label">{copy.t('fixedCosts.loans')}</p>
      <p className="stat-amount">
        <Money copy={copy} hidden={hidden} settings={settings} value={loans.left} />
      </p>
      {share !== null && (
        <span aria-hidden="true" className="meter">
          <span style={{ inlineSize: `${share * 100}%` }} />
        </span>
      )}
      {paidNote !== null && <p className="stat-note">{paidNote}</p>}
      <p className="stat-note">{lastPaymentNote(loans.lastPayment, copy)}</p>
    </div>
  );
}

interface FixedCostsSectionProps {
  copy: Translator;
  fixedCosts: readonly FixedCost[];
  hidden: boolean;
  now: Date;
  onFixedCostsChange: (fixedCosts: FixedCost[]) => void | Promise<void>;
  period?: OverviewPeriod;
  settings: AffordiSettings;
}

/** Costs that are the same every month, with what is left to pay on loans. */
export function FixedCostsSection({
  copy,
  fixedCosts,
  hidden,
  now,
  onFixedCostsChange,
  period = 'monthly',
  settings,
}: FixedCostsSectionProps) {
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const dialog = useEditDialog<FixedCost>(addButtonRef);
  const loans = summarizeLoans(fixedCosts, now);
  const sorted = sortFixedCosts(fixedCosts, now);
  const activeCosts = sorted.filter((cost) => !isPaidOff(cost, now));
  const hasDueCosts = activeCosts.some((cost) => isFixedCostDue(cost, now));
  const endedCosts = sorted.filter((cost) => isPaidOff(cost, now));
  const openEndedByDefault =
    activeCosts.length === 0 || endedCosts.some((cost) => cost.id === dialog.changedId);

  function save(cost: FixedCost) {
    const latest = fixedCosts.find((saved) => saved.id === cost.id);
    const base = dialog.editing ?? null;
    if (base !== null && latest === undefined) {
      dialog.close();
      return;
    }
    const updated = base !== null && latest !== undefined ? mergeChanges(base, cost, latest) : cost;
    const saving = onFixedCostsChange(
      latest !== undefined
        ? fixedCosts.map((saved) => (saved.id === cost.id ? updated : saved))
        : [...fixedCosts, updated],
    );
    afterStorageSave(saving, () => dialog.saved(updated));
  }

  function remove(cost: FixedCost) {
    afterStorageSave(
      onFixedCostsChange(fixedCosts.filter((saved) => saved.id !== cost.id)),
      dialog.close,
    );
  }

  return (
    <section aria-labelledby="fixed-cost-list-title" className="monthly-section fixed-costs">
      <ListHeading
        addButtonRef={addButtonRef}
        addLabel={copy.t('fixedCosts.add')}
        addShortLabel={copy.t(fixedCosts.length === 0 ? 'fixedCosts.add' : 'fixedCosts.addShort')}
        id="fixed-cost-list-title"
        limitNote={
          fixedCosts.length >= MAX_FIXED_COSTS
            ? copy.t('fixedCosts.limit', { count: MAX_FIXED_COSTS })
            : null
        }
        onAdd={(opener) => dialog.open(null, opener)}
        title={copy.t('fixedCosts.list')}
      />
      {loans !== null && (
        <LoansCard copy={copy} hidden={hidden} loans={loans} settings={settings} />
      )}
      {activeCosts.length > 0 && (
        <ul
          aria-labelledby="fixed-cost-list-title"
          className="item-list"
          onAnimationEnd={dialog.onAnimationEnd}
        >
          {activeCosts.map((cost) => (
            <FixedCostRow
              changed={cost.id === dialog.changedId}
              copy={copy}
              cost={cost}
              hidden={hidden}
              key={cost.id}
              now={now}
              onEdit={dialog.open}
              period={period}
              settings={settings}
            />
          ))}
        </ul>
      )}
      {hasDueCosts && (
        <details className="bills-chart-disclosure fixed-costs-chart-disclosure">
          <summary>
            <span className="disclosure-title">
              <PieChart aria-hidden="true" size={18} strokeWidth={2} />
              {copy.t('fixedCosts.chartTitle')}
            </span>
            <ChevronDown
              aria-hidden="true"
              className="disclosure-chevron"
              size={18}
              strokeWidth={2}
            />
          </summary>
          <FixedCostsChart
            copy={copy}
            fixedCosts={fixedCosts}
            hidden={hidden}
            now={now}
            period={period}
            settings={settings}
          />
        </details>
      )}
      {endedCosts.length > 0 && (
        <details className="ended-costs-disclosure" open={openEndedByDefault || undefined}>
          <summary>
            <span>{copy.t('fixedCosts.endedGroup', { count: endedCosts.length })}</span>
            <ChevronDown
              aria-hidden="true"
              className="disclosure-chevron"
              size={18}
              strokeWidth={2}
            />
          </summary>
          <ul className="item-list" onAnimationEnd={dialog.onAnimationEnd}>
            {endedCosts.map((cost) => (
              <FixedCostRow
                changed={cost.id === dialog.changedId}
                copy={copy}
                cost={cost}
                hidden={hidden}
                key={cost.id}
                now={now}
                onEdit={dialog.open}
                period={period}
                settings={settings}
              />
            ))}
          </ul>
        </details>
      )}

      {dialog.editing !== undefined && (
        <FixedCostDialog
          copy={copy}
          cost={dialog.editing}
          currency={settings.currency}
          now={now}
          onClose={dialog.close}
          onDelete={remove}
          onSave={save}
        />
      )}
    </section>
  );
}
