import { useMemo, useState } from 'react';
import CalendarCheck from 'lucide-react/icons/calendar-check';
import ChevronRight from 'lucide-react/icons/chevron-right';

import { averageMonthlyBills, type Bill } from '../domain/bills';
import { formatHoursAndMinutes } from '../domain/duration';
import {
  calculateEarnedThisMonth,
  calculateEarnedToday,
  calculateEarningRates,
  rateUnits,
  totalPeriods,
} from '../domain/earnings';
import {
  describeWorkStatus,
  formatEarned,
  formatProgress,
  formatRate,
} from '../domain/earningsText';
import { costsCoverage, monthlyFixedCosts, type FixedCost } from '../domain/fixedCosts';
import { createTranslator, type Translator } from '../domain/i18n';
import {
  minutesLeft,
  monthWorkProgress,
  monthWorkTargetDate,
  type WorkProgress,
} from '../domain/schedule';
import type { AffordiSettings } from '../domain/storage';
import { HiddenAmount } from './HiddenAmount';
import { Segmented } from './Segmented';
import { useNow } from './useNow';

/** Totals show the currency's usual decimals, so checking once a second keeps them current. */
const TICK_MS = 1_000;

type TodayEarningsMode = 'work' | 'clock';

interface LiveAmountProps {
  /** The total so far, formatted. */
  amount: string;
  copy: Translator;
  hidden: boolean;
}

/** A total for today that moves on as it is earned. */
function LiveAmount({ amount, copy, hidden }: LiveAmountProps) {
  return (
    <p className="stat-amount live-amount">{hidden ? <HiddenAmount copy={copy} /> : amount}</p>
  );
}

interface TimelineBarProps {
  endLabel: string;
  ratio: number;
  showDot: boolean;
  startLabel: string;
  state: string;
}

function TimelineBar({ endLabel, ratio, showDot, startLabel, state }: TimelineBarProps) {
  return (
    <div aria-hidden="true" className="workday-timeline" data-state={state}>
      <span className="workday-timeline-time">{startLabel}</span>
      <span className="workday-timeline-track">
        <span className="workday-timeline-fill" style={{ inlineSize: `${ratio * 100}%` }} />
        {showDot && (
          <span className="workday-timeline-dot" style={{ insetInlineStart: `${ratio * 100}%` }} />
        )}
      </span>
      <span className="workday-timeline-time">{endLabel}</span>
    </div>
  );
}

interface WorkdayTimelineProps {
  copy: Translator;
  progress: WorkProgress;
}

/** Visualizes today's shift from start to end with a live marker while working. */
function WorkdayTimeline({ copy, progress }: WorkdayTimelineProps) {
  if (progress.state === 'off') return null;
  const totalMs = progress.workedMs + progress.remainingMs;
  const ratio =
    progress.state === 'done'
      ? 1
      : progress.state === 'before' || totalMs <= 0
        ? 0
        : Math.min(1, Math.max(0, progress.workedMs / totalMs));

  return (
    <TimelineBar
      endLabel={copy.time(progress.end)}
      ratio={ratio}
      showDot={progress.state === 'working'}
      startLabel={copy.time(progress.start)}
      state={progress.state}
    />
  );
}

function ClockDayTimeline({ copy, now }: { copy: Translator; now: Date }) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0);
  const totalMs = Math.max(1, end.getTime() - start.getTime());
  const elapsedMs = Math.min(totalMs, Math.max(0, now.getTime() - start.getTime()));
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  const duration = formatHoursAndMinutes(minutesLeft(remainingMs), copy);

  return (
    <>
      <p className="stat-note earnings-status">{copy.t('earnings.timeLeft', { duration })}</p>
      <TimelineBar
        endLabel={copy.time(end)}
        ratio={elapsedMs / totalMs}
        showDot
        startLabel={copy.time(start)}
        state="working"
      />
    </>
  );
}

interface ProgressCardProps {
  /** Formatted amounts so far and in all, shown only while amounts are visible. */
  amount: string;
  className: string;
  copy: Translator;
  footnote?: string | null;
  hidden: boolean;
  href?: string;
  hrefLabel?: string;
  label: string;
  /** Progress from 0 to 1. */
  share: number;
  /** The share as a sentence for screen readers, given the formatted percentage. */
  spokenShare: (percentage: string) => string;
  /** The amount to reach, left out once it is reached. */
  total: string | null;
}

/** Progress toward a monthly amount. The share stays visible when amounts hide. */
function ProgressCard({
  amount,
  className,
  copy,
  footnote = null,
  hidden,
  href,
  hrefLabel,
  label,
  share,
  spokenShare,
  total,
}: ProgressCardProps) {
  const percentage = formatProgress(share, copy.locale);
  return (
    <div className={`stat-card ${className}`}>
      <div className="stat-card-header">
        <p className="stat-label">{label}</p>
        {href !== undefined && hrefLabel !== undefined && (
          <a aria-label={hrefLabel} className="stat-card-link" href={href} title={hrefLabel}>
            <ChevronRight aria-hidden="true" size={18} strokeWidth={2} />
          </a>
        )}
      </div>
      <p className="stat-amount live-amount stat-amount-with-total">
        {hidden ? (
          <HiddenAmount copy={copy} />
        ) : (
          <>
            {amount}
            {total !== null && (
              <>
                {' '}
                <span className="stat-total">{copy.t('earnings.monthTotal', { total })}</span>
              </>
            )}
          </>
        )}
      </p>
      <p className="stat-progress">
        <span aria-hidden="true" className="meter">
          <span style={{ inlineSize: `${share * 100}%` }} />
        </span>
        <span className="stat-share">
          <span aria-hidden="true">{percentage}</span>
          <span className="visually-hidden">{spokenShare(percentage)}</span>
        </span>
      </p>
      {footnote !== null && (
        <p className="stat-note stat-date-note">
          <CalendarCheck aria-hidden="true" size={14} strokeWidth={2} />
          <span>{footnote}</span>
        </p>
      )}
    </div>
  );
}

/** The work status, with the time left set on its own line in narrow cards. */
function WorkStatus({ copy, progress }: { copy: Translator; progress: WorkProgress }) {
  const [status, timeLeft] = describeWorkStatus(progress, copy);
  return (
    <p className="stat-note earnings-status">
      {status}
      {timeLeft !== undefined && (
        <>
          {' '}
          <span aria-hidden="true" className="status-separator">
            ·
          </span>{' '}
          <span className="status-time-left">{timeLeft}</span>
        </>
      )}
    </p>
  );
}

interface TodayHeroCardProps {
  copy: Translator;
  currency: AffordiSettings['currency'];
  hidden: boolean;
  language: AffordiSettings['language'];
  mode: TodayEarningsMode;
  now: Date;
  onModeChange: (mode: TodayEarningsMode) => void;
  today: ReturnType<typeof calculateEarnedToday>;
}

function TodayHeroCard({
  copy,
  currency,
  hidden,
  language,
  mode,
  now,
  onModeChange,
  today,
}: TodayHeroCardProps) {
  const amount = mode === 'work' ? today.atWork : today.aroundTheClock;

  return (
    <div
      className="stat-card stat-card-highlight earnings-work"
      data-state={mode === 'clock' ? 'working' : today.progress.state}
    >
      <div className="earnings-hero-header">
        <p className="stat-label">{copy.t('earnings.today')}</p>
        <div
          aria-label={copy.t('earnings.todayMode')}
          className="earnings-mode-toggle"
          role="group"
        >
          <Segmented
            name="earningsTodayMode"
            onChange={onModeChange}
            options={[
              { label: copy.t('earnings.whileWorking'), value: 'work' },
              { label: copy.t('earnings.aroundTheClock'), value: 'clock' },
            ]}
            value={mode}
          />
        </div>
      </div>
      <LiveAmount amount={formatEarned(amount, currency, language)} copy={copy} hidden={hidden} />
      {mode === 'work' ? (
        <>
          <WorkStatus copy={copy} progress={today.progress} />
          <WorkdayTimeline copy={copy} progress={today.progress} />
        </>
      ) : (
        <ClockDayTimeline copy={copy} now={now} />
      )}
    </div>
  );
}

interface RatesBreakdownCardProps {
  copy: Translator;
  currency: AffordiSettings['currency'];
  hidden: boolean;
  language: AffordiSettings['language'];
  rates: NonNullable<ReturnType<typeof calculateEarningRates>>;
}

function RatesBreakdownCard({ copy, currency, hidden, language, rates }: RatesBreakdownCardProps) {
  const rate = (value: number) =>
    hidden ? <HiddenAmount copy={copy} /> : formatRate(value, currency, language);

  return (
    <div className="stat-card breakdown-card">
      <h2 className="breakdown-title" id="breakdown-title">
        {copy.t('earnings.breakdown')}
      </h2>
      <table aria-labelledby="breakdown-title" className="breakdown">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">{copy.t('earnings.period')}</span>
            </th>
            <th scope="col">{copy.t('earnings.aroundTheClock')}</th>
            <th scope="col">{copy.t('earnings.whileWorking')}</th>
          </tr>
        </thead>
        <tbody>
          {rateUnits.map((unit) => (
            <tr key={unit}>
              <th scope="row">{copy.t(`earnings.per.${unit}`)}</th>
              <td>{rate(rates.aroundTheClock[unit])}</td>
              <td>{rate(rates.atWork[unit])}</td>
            </tr>
          ))}
        </tbody>
        <tbody className="breakdown-totals">
          {totalPeriods.map((period) => (
            <tr key={period}>
              <th scope="row">{copy.t(`earnings.per.${period}`)}</th>
              <td colSpan={2}>{rate(rates.totals[period])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface EarningsProps {
  bills: readonly Bill[];
  fixedCosts: readonly FixedCost[];
  settings: AffordiSettings;
}

export function Earnings({ bills, fixedCosts, settings }: EarningsProps) {
  const [todayMode, setTodayMode] = useState<TodayEarningsMode>('work');
  const amountsHidden = settings.hideAmounts;
  const now = useNow(TICK_MS);
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const copy = createTranslator(settings.language);
  const rates = useMemo(() => calculateEarningRates(settings), [settings]);
  // Monthly bill averages and fixed cost totals change only when the calendar month or lists change.
  const { billsAverage, monthlyCostsTotal } = useMemo(() => {
    const monthReference = new Date(year, monthIndex, 1);
    const average = averageMonthlyBills(bills, monthReference);
    return {
      billsAverage: average,
      monthlyCostsTotal: monthlyFixedCosts(fixedCosts, monthReference) + average,
    };
  }, [bills, fixedCosts, year, monthIndex]);
  if (rates === null) return null;

  const { currency, language } = settings;
  const monthProgress = monthWorkProgress(settings, now);
  const today = calculateEarnedToday(settings, rates, now, monthProgress);
  const month = calculateEarnedThisMonth(settings, rates, now, monthProgress);
  const coverage = costsCoverage(month.amount, monthlyCostsTotal);
  const coveredDate =
    coverage !== null && month.total > 0
      ? monthWorkTargetDate(settings, coverage.total / month.total, now, monthProgress)
      : null;
  const coveredNote =
    coveredDate === null || coverage === null
      ? null
      : copy.t(coverage.share >= 1 ? 'earnings.coveredOn' : 'earnings.coveredBy', {
          date: copy.date(coveredDate, false),
        });
  const withBills = billsAverage > 0;

  return (
    <section aria-labelledby="earnings-title" className="earnings">
      <div className="page-heading">
        <h1 id="earnings-title" tabIndex={-1}>
          {copy.t('earnings.title')}
        </h1>
      </div>

      <div className="card-stack earnings-cards">
        <TodayHeroCard
          copy={copy}
          currency={currency}
          hidden={amountsHidden}
          language={language}
          mode={todayMode}
          now={now}
          onModeChange={setTodayMode}
          today={today}
        />

        <ProgressCard
          amount={formatEarned(month.amount, currency, language)}
          className="earnings-month"
          copy={copy}
          hidden={amountsHidden}
          label={copy.t('earnings.month')}
          share={month.share}
          spokenShare={(percentage) => copy.t('earnings.monthShare', { percentage })}
          total={formatRate(month.total, currency, language)}
        />

        {coverage !== null && (
          <ProgressCard
            amount={formatEarned(coverage.covered, currency, language)}
            className="earnings-fixed-costs"
            copy={copy}
            footnote={coveredNote}
            hidden={amountsHidden}
            href="#monthly"
            hrefLabel={copy.t('earnings.viewMonthly')}
            label={copy.t(withBills ? 'earnings.costsWithBills' : 'earnings.fixedCosts')}
            share={coverage.share}
            spokenShare={(percentage) =>
              copy.t(withBills ? 'earnings.costsWithBillsShare' : 'earnings.fixedCostsShare', {
                percentage,
              })
            }
            total={coverage.share >= 1 ? null : formatRate(coverage.total, currency, language)}
          />
        )}
      </div>

      <RatesBreakdownCard
        copy={copy}
        currency={currency}
        hidden={amountsHidden}
        language={language}
        rates={rates}
      />
    </section>
  );
}
