import { useState } from 'react';

import type { Bill } from '../domain/bills';
import type { FixedCost } from '../domain/fixedCosts';
import { createTranslator, type Translator } from '../domain/i18n';
import { formatCurrency } from '../domain/locale';
import { summarizeMonth, type MonthlySummary } from '../domain/monthly';
import type { AffordiSettings } from '../domain/storage';
import { BillsSection } from './BillsSection';
import { FixedCostsSection } from './FixedCostsSection';
import { HideAmountsButton } from './HiddenAmount';
import { CostCard, PayLeftCard } from './MonthlyCosts';
import { Segmented } from './Segmented';
import { useNow } from './useNow';

/** Costs start, end, and change by the month, so the page checks the date once a minute. */
const CLOCK_MS = 60_000;

type MonthlySection = 'bills' | 'fixed-costs';

function initialMonthlySection(): MonthlySection {
  if (typeof window === 'undefined') return 'bills';
  return window.location.hash.toLowerCase() === '#fixed-costs' ? 'fixed-costs' : 'bills';
}

interface AllocationBarProps {
  copy: Translator;
  summary: MonthlySummary;
}

/** Stacked proportional bar showing Fixed costs, Bills, and Left each month. */
function IncomeAllocationBar({ copy, summary }: AllocationBarProps) {
  const totalBase = Math.max(summary.total, summary.total + Math.max(summary.left, 0));
  if (totalBase <= 0 || summary.total <= 0) return null;
  const fixedShare = (summary.fixed / totalBase) * 100;
  const billsShare = (summary.bills / totalBase) * 100;
  const leftShare = Math.max(0, (summary.left / totalBase) * 100);

  return (
    <div aria-label={copy.t('monthly.allocation')} className="allocation-card" role="group">
      <div aria-hidden="true" className="allocation-bar">
        {fixedShare > 0 && (
          <span
            className="allocation-segment allocation-fixed"
            style={{ inlineSize: `${fixedShare}%` }}
          />
        )}
        {billsShare > 0 && (
          <span
            className="allocation-segment allocation-bills"
            style={{ inlineSize: `${billsShare}%` }}
          />
        )}
        {leftShare > 0 && (
          <span
            className="allocation-segment allocation-left"
            style={{ inlineSize: `${leftShare}%` }}
          />
        )}
      </div>
      <ul className="allocation-legend">
        {summary.fixed > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-fixed" />
            {copy.t('fixedCosts.list')} ({Math.round(fixedShare)}%)
          </li>
        )}
        {summary.bills > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-bills" />
            {copy.t('bills.list')} ({Math.round(billsShare)}%)
          </li>
        )}
        {summary.left > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-left" />
            {copy.t('monthly.left')} ({Math.round(leftShare)}%)
          </li>
        )}
      </ul>
    </div>
  );
}

interface MonthlyProps {
  bills: readonly Bill[];
  fixedCosts: readonly FixedCost[];
  onBillsChange: (bills: Bill[]) => void | Promise<void>;
  onFixedCostsChange: (fixedCosts: FixedCost[]) => void | Promise<void>;
  onHideAmountsChange: (hideAmounts: boolean) => void;
  settings: AffordiSettings;
}

/**
 * Everything paid each month: one total, what is left, an income allocation bar,
 * and a responsive workspace for bills and fixed costs.
 */
export function Monthly({
  bills,
  fixedCosts,
  onBillsChange,
  onFixedCostsChange,
  onHideAmountsChange,
  settings,
}: MonthlyProps) {
  const now = useNow(CLOCK_MS);
  const [section, setSection] = useState<MonthlySection>(initialMonthlySection);
  const copy = createTranslator(settings.language);
  const hidden = settings.hideAmounts;
  const summary = summarizeMonth(fixedCosts, bills, settings, now);
  if (summary === null) return null;

  const money = (value: number) => formatCurrency(value, settings.currency, copy.locale);
  const breakdown =
    fixedCosts.length > 0 && bills.length > 0
      ? copy.t('monthly.breakdown', { fixed: money(summary.fixed), bills: money(summary.bills) })
      : null;

  const billsLabel =
    bills.length > 0 ? `${copy.t('bills.list')} (${bills.length})` : copy.t('bills.list');
  const fixedLabel =
    fixedCosts.length > 0
      ? `${copy.t('fixedCosts.list')} (${fixedCosts.length})`
      : copy.t('fixedCosts.list');

  return (
    <section aria-labelledby="monthly-title" className="monthly">
      <div className="page-heading">
        <h1 id="monthly-title" tabIndex={-1}>
          {copy.t('monthly.title')}
        </h1>
        <HideAmountsButton copy={copy} hidden={hidden} onChange={onHideAmountsChange} />
      </div>

      <div className="card-stack monthly-overview">
        <CostCard
          className="monthly-total"
          copy={copy}
          hidden={hidden}
          label={copy.t('monthly.total')}
          note={breakdown}
          percentage={summary.percentage}
          settings={settings}
          value={summary.total}
          workHours={summary.workHours}
        />
        <PayLeftCard copy={copy} hidden={hidden} payLeft={summary} settings={settings} />
      </div>

      <IncomeAllocationBar copy={copy} summary={summary} />

      <div className="monthly-switcher" role="group" aria-label={copy.t('monthly.title')}>
        <Segmented
          name="monthlySection"
          onChange={setSection}
          options={[
            { label: billsLabel, value: 'bills' },
            { label: fixedLabel, value: 'fixed-costs' },
          ]}
          value={section}
        />
      </div>

      <div className="monthly-sections" data-section={section}>
        <BillsSection
          bills={bills}
          copy={copy}
          hidden={hidden}
          now={now}
          onBillsChange={onBillsChange}
          settings={settings}
        />
        <FixedCostsSection
          copy={copy}
          fixedCosts={fixedCosts}
          hidden={hidden}
          now={now}
          onFixedCostsChange={onFixedCostsChange}
          settings={settings}
        />
      </div>
    </section>
  );
}
