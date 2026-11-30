import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { Bill } from '../domain/bills';
import type { FixedCost } from '../domain/fixedCosts';
import { createTranslator, type Translator } from '../domain/i18n';
import { formatCurrency } from '../domain/locale';
import { summarizeMonth, type MonthlySummary } from '../domain/monthly';
import type { AffordiSettings } from '../domain/storage';
import { BillsSection } from './BillsSection';
import { FixedCostsSection } from './FixedCostsSection';
import { CostCard, PayLeftCard, type CostAllocation, type OverviewPeriod } from './MonthlyCosts';
import { Segmented } from './Segmented';
import { useNow } from './useNow';

/** Costs start, end, and change by the month, so the page checks the date once a minute. */
const CLOCK_MS = 60_000;
const MONTHS_PER_YEAR = 12;

type MonthlySection = 'bills' | 'fixed-costs';

function initialMonthlySection(): MonthlySection {
  if (typeof window === 'undefined') return 'bills';
  return window.location.hash.toLowerCase() === '#fixed-costs' ? 'fixed-costs' : 'bills';
}

function clearSectionFloor(sections: HTMLDivElement | null, floorRef: { current: number }) {
  floorRef.current = 0;
  sections?.style.removeProperty('min-block-size');
}

/**
 * Keeps the viewport anchored when switching between Bills and Fixed costs on narrow screens.
 * Without a temporary height floor, hiding the taller section collapses document height (and
 * WebKit clamps scrollY mid-layout around container-query subtrees), jumping the page to the top.
 */
function useSectionScrollAnchor(section: MonthlySection) {
  const sectionsRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<{ section: MonthlySection; y: number } | null>(null);
  const floorRef = useRef(0);
  const bottomPadRef = useRef(0);

  function preserveBeforeSwitch(next: MonthlySection) {
    const sections = sectionsRef.current;
    const scrollY = window.scrollY;
    if (sections === null || scrollY <= 0) {
      clearSectionFloor(sections, floorRef);
      return;
    }
    const shell = sections.closest('.app-shell');
    const bottomPad = shell ? Number.parseFloat(getComputedStyle(shell).paddingBottom) || 0 : 0;
    const needed = Math.max(
      0,
      Math.ceil(window.innerHeight - sections.getBoundingClientRect().top - bottomPad),
    );
    bottomPadRef.current = bottomPad;
    floorRef.current = needed;
    if (needed > 0) sections.style.minBlockSize = `${needed}px`;
    else sections.style.removeProperty('min-block-size');
    pendingScrollRef.current = { section: next, y: scrollY };
  }

  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    if (pending === null || pending.section !== section) return;
    pendingScrollRef.current = null;
    if (window.scrollY !== pending.y) window.scrollTo({ top: pending.y, behavior: 'instant' });
  }, [section]);

  useEffect(() => {
    if (floorRef.current > 0 && window.scrollY <= 0) {
      clearSectionFloor(sectionsRef.current, floorRef);
    }

    function handleScroll() {
      const sections = sectionsRef.current;
      if (floorRef.current <= 0 || sections === null) return;
      if (window.scrollY <= 0) {
        clearSectionFloor(sections, floorRef);
        return;
      }
      const needed = Math.max(
        0,
        Math.ceil(window.innerHeight - sections.getBoundingClientRect().top - bottomPadRef.current),
      );
      if (needed < floorRef.current) {
        floorRef.current = needed;
        if (needed <= 0) sections.style.removeProperty('min-block-size');
        else sections.style.minBlockSize = `${needed}px`;
      }
    }

    function handleResize() {
      if (floorRef.current <= 0) return;
      if (window.matchMedia?.('(min-width: 60rem)').matches) {
        clearSectionFloor(sectionsRef.current, floorRef);
      }
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return { sectionsRef, preserveBeforeSwitch };
}

function buildAllocation(copy: Translator, summary: MonthlySummary): CostAllocation | null {
  const totalBase = Math.max(summary.total, summary.total + Math.max(summary.left, 0));
  if (totalBase <= 0 || summary.total <= 0) return null;
  const fixedShare = (summary.fixed / totalBase) * 100;
  const billsShare = (summary.bills / totalBase) * 100;
  const leftShare = Math.max(0, (summary.left / totalBase) * 100);
  return {
    label: copy.t('monthly.allocation'),
    fixedShare,
    billsShare,
    leftShare,
    fixedLabel: `${copy.t('fixedCosts.list')} (${Math.round(fixedShare)}%)`,
    billsLabel: `${copy.t('bills.list')} (${Math.round(billsShare)}%)`,
    leftLabel: `${copy.t('monthly.left')} (${Math.round(leftShare)}%)`,
  };
}

interface MonthlyProps {
  bills: readonly Bill[];
  fixedCosts: readonly FixedCost[];
  onBillsChange: (bills: Bill[]) => void | Promise<void>;
  onFixedCostsChange: (fixedCosts: FixedCost[]) => void | Promise<void>;
  settings: AffordiSettings;
}

/**
 * Everything paid each month (or annualized over a year): unified cost allocation,
 * what is left, and a responsive workspace for bills and fixed costs.
 */
export function Monthly({
  bills,
  fixedCosts,
  onBillsChange,
  onFixedCostsChange,
  settings,
}: MonthlyProps) {
  const now = useNow(CLOCK_MS);
  const [section, setSection] = useState<MonthlySection>(initialMonthlySection);
  const [period, setPeriod] = useState<OverviewPeriod>('monthly');
  const { sectionsRef, preserveBeforeSwitch } = useSectionScrollAnchor(section);
  const copy = createTranslator(settings.language);
  const hidden = settings.hideAmounts;
  const summary = summarizeMonth(fixedCosts, bills, settings, now);
  if (summary === null) return null;

  function switchSection(next: MonthlySection) {
    if (next === section) return;
    preserveBeforeSwitch(next);
    setSection(next);
  }

  const multiplier = period === 'yearly' ? MONTHS_PER_YEAR : 1;
  const money = (value: number) =>
    formatCurrency(value * multiplier, settings.currency, copy.locale);
  const breakdown =
    fixedCosts.length > 0 && bills.length > 0
      ? copy.t('monthly.breakdown', { fixed: money(summary.fixed), bills: money(summary.bills) })
      : null;
  const allocation = buildAllocation(copy, summary);

  const billsLabel =
    bills.length > 0 ? `${copy.t('bills.list')} (${bills.length})` : copy.t('bills.list');
  const fixedLabel =
    fixedCosts.length > 0
      ? `${copy.t('fixedCosts.list')} (${fixedCosts.length})`
      : copy.t('fixedCosts.list');

  return (
    <section aria-labelledby="monthly-title" className="monthly">
      <div className="page-heading monthly-heading">
        <h1 id="monthly-title" tabIndex={-1}>
          {copy.t('monthly.title')}
        </h1>
        {summary.total > 0 && (
          <div
            aria-label={copy.t('monthly.periodToggle')}
            className="monthly-period-toggle"
            role="group"
          >
            <Segmented
              name="monthlyPeriod"
              onChange={setPeriod}
              options={[
                { label: copy.t('fixedCosts.frequency.monthly'), value: 'monthly' },
                { label: copy.t('fixedCosts.frequency.yearly'), value: 'yearly' },
              ]}
              value={period}
            />
          </div>
        )}
      </div>

      <div className="card-stack monthly-overview">
        <CostCard
          allocation={allocation}
          className="monthly-total"
          copy={copy}
          hidden={hidden}
          label={copy.t(period === 'yearly' ? 'monthly.totalYearly' : 'monthly.total')}
          note={breakdown}
          percentage={summary.percentage}
          period={period}
          settings={settings}
          value={summary.total * multiplier}
          workHours={summary.workHours * multiplier}
        />
        <PayLeftCard
          copy={copy}
          hidden={hidden}
          payLeft={summary}
          period={period}
          settings={settings}
        />
      </div>

      <div className="monthly-switcher" role="group" aria-label={copy.t('monthly.title')}>
        <Segmented
          name="monthlySection"
          onChange={switchSection}
          options={[
            { label: billsLabel, value: 'bills' },
            { label: fixedLabel, value: 'fixed-costs' },
          ]}
          value={section}
        />
      </div>

      <div className="monthly-sections" data-section={section} ref={sectionsRef}>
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
          period={period}
          settings={settings}
        />
      </div>
    </section>
  );
}
