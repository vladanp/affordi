import {
  useEffect,
  useRef,
  useState,
  type AnimationEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import ChevronRight from 'lucide-react/icons/chevron-right';
import Plus from 'lucide-react/icons/plus';

import { formatWorkDuration } from '../domain/duration';
import { formatRate } from '../domain/earningsText';
import type { PayLeft } from '../domain/fixedCosts';
import type { Translator } from '../domain/i18n';
import { formatCurrency } from '../domain/locale';
import { formatIncomePercentage } from '../domain/priceText';
import type { AffordiSettings } from '../domain/storage';
import { HiddenAmount } from './HiddenAmount';

/** Parts shared by the sections of the monthly page: fixed costs and bills. */

interface MoneyProps {
  copy: Translator;
  hidden: boolean;
  settings: AffordiSettings;
  value: number;
}

export function Money({ copy, hidden, settings, value }: MoneyProps) {
  if (hidden) return <HiddenAmount copy={copy} />;
  return formatCurrency(value, settings.currency, copy.locale);
}

/** The glow in motion.css that marks a row just added or saved. */
const CHANGED_ANIMATION = 'item-changed';

/**
 * The item a dialog edits, undefined while it is closed and null while adding.
 * Focus returns to what opened the dialog, or to the add button once that is gone.
 * The item just saved is marked until its row has glowed, so it is easy to find in the list.
 */
export function useEditDialog<T extends { id: string }>(
  addButtonRef: RefObject<HTMLButtonElement | null>,
) {
  const [editing, setEditing] = useState<T | null | undefined>(undefined);
  const [changedId, setChangedId] = useState<string | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    if (editing !== undefined || !restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    const opener = openerRef.current;
    (opener?.isConnected === true ? opener : addButtonRef.current)?.focus();
  }, [editing, addButtonRef]);

  function open(item: T | null, opener: HTMLElement) {
    openerRef.current = opener;
    setEditing(item);
  }

  function close() {
    restoreFocusRef.current = true;
    setEditing(undefined);
  }

  function saved(item: T) {
    setChangedId(item.id);
    close();
  }

  /** Clears the mark once the glow has ended. Animation events bubble up to the list. */
  function onAnimationEnd(event: AnimationEvent<HTMLElement>) {
    if (event.animationName === CHANGED_ANIMATION) setChangedId(null);
  }

  return { changedId, close, editing, onAnimationEnd, open, saved };
}

export interface CostAllocation {
  billsLabel: string;
  billsShare: number;
  fixedLabel: string;
  fixedShare: number;
  label: string;
  leftLabel: string;
  leftShare: number;
}

export type OverviewPeriod = 'monthly' | 'yearly';

interface CostCardProps {
  allocation?: CostAllocation | null;
  className: string;
  copy: Translator;
  hidden: boolean;
  label: string;
  note?: string | null;
  percentage: number;
  period?: OverviewPeriod;
  settings: AffordiSettings;
  value: number;
  workHours: number;
}

function AllocationMeter({ allocation }: { allocation: CostAllocation }) {
  return (
    <div aria-label={allocation.label} className="cost-allocation" role="group">
      <div aria-hidden="true" className="allocation-bar">
        {allocation.fixedShare > 0 && (
          <span
            className="allocation-segment allocation-fixed"
            style={{ inlineSize: `${allocation.fixedShare}%` }}
          />
        )}
        {allocation.billsShare > 0 && (
          <span
            className="allocation-segment allocation-bills"
            style={{ inlineSize: `${allocation.billsShare}%` }}
          />
        )}
        {allocation.leftShare > 0 && (
          <span
            className="allocation-segment allocation-left"
            style={{ inlineSize: `${allocation.leftShare}%` }}
          />
        )}
      </div>
      <ul className="allocation-legend">
        {allocation.fixedShare > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-fixed" />
            {allocation.fixedLabel}
          </li>
        )}
        {allocation.billsShare > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-bills" />
            {allocation.billsLabel}
          </li>
        )}
        {allocation.leftShare > 0 && (
          <li>
            <span aria-hidden="true" className="allocation-dot allocation-left" />
            {allocation.leftLabel}
          </li>
        )}
      </ul>
    </div>
  );
}

/** A monthly or yearly cost amount in money, work time, and share of take home pay. */
export function CostCard({
  allocation = null,
  className,
  copy,
  hidden,
  label,
  note = null,
  percentage,
  period = 'monthly',
  settings,
  value,
  workHours,
}: CostCardProps) {
  const workTime = formatWorkDuration(workHours, settings, settings.language) ?? '';
  return (
    <div className={`stat-card stat-card-highlight ${className}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-amount">
        <Money copy={copy} hidden={hidden} settings={settings} value={value} />
      </p>
      <p className="cost-work-time">{copy.ofWork(workTime)}</p>
      {allocation !== null ? (
        <AllocationMeter allocation={allocation} />
      ) : (
        <span aria-hidden="true" className="meter">
          <span style={{ inlineSize: `${Math.min(percentage, 100)}%` }} />
        </span>
      )}
      <p className="stat-note">
        {copy.t('calculator.payContext', {
          percentage: formatIncomePercentage(percentage, copy.locale),
          period: copy.payPeriod(period),
        })}
      </p>
      <p
        className="stat-note cost-breakdown"
        data-has-note={note !== null || undefined}
        aria-hidden={hidden || note === null}
      >
        {hidden ? '\u00a0' : (note ?? '\u00a0')}
      </p>
    </div>
  );
}

interface PayLeftCardProps {
  copy: Translator;
  hidden: boolean;
  payLeft: PayLeft;
  period?: OverviewPeriod;
  settings: AffordiSettings;
}

/** What is left of monthly or yearly pay and per day, or the shortfall when nothing is. */
export function PayLeftCard({
  copy,
  hidden,
  payLeft,
  period = 'monthly',
  settings,
}: PayLeftCardProps) {
  const short = payLeft.left < 0;
  const multiplier = period === 'yearly' ? 12 : 1;
  const labelKey =
    period === 'yearly'
      ? short
        ? 'monthly.shortYearly'
        : 'monthly.leftYearly'
      : short
        ? 'monthly.short'
        : 'monthly.left';
  const note =
    short || hidden
      ? null
      : copy.t('monthly.perDay', {
          amount: formatRate(payLeft.leftPerDay, settings.currency, copy.locale),
        });

  return (
    <div className="stat-card pay-left monthly-left" data-short={short || undefined}>
      <p className="stat-label">{copy.t(labelKey)}</p>
      <p className="stat-amount">
        <Money
          copy={copy}
          hidden={hidden}
          settings={settings}
          value={Math.abs(payLeft.left) * multiplier}
        />
      </p>
      <p className="stat-note" aria-hidden={note === null}>
        {note ?? '\u00a0'}
      </p>
    </div>
  );
}

interface ListHeadingProps {
  addButtonRef: RefObject<HTMLButtonElement | null>;
  addLabel: string;
  addShortLabel: string;
  id: string;
  /** Shown instead of the add button working once the list is full. */
  limitNote: string | null;
  onAdd: (opener: HTMLElement) => void;
  title: string;
}

/** A section title with a button that adds to it. */
export function ListHeading({
  addButtonRef,
  addLabel,
  addShortLabel,
  id,
  limitNote,
  onAdd,
  title,
}: ListHeadingProps) {
  return (
    <>
      <div className="list-heading">
        <h2 id={id} tabIndex={-1}>
          {title}
        </h2>
        <button
          aria-label={addLabel}
          className="pill-button"
          disabled={limitNote !== null}
          onClick={(event) => onAdd(event.currentTarget)}
          ref={addButtonRef}
          type="button"
        >
          <Plus aria-hidden="true" size={18} strokeWidth={2.25} />
          {addShortLabel}
        </button>
      </div>
      {limitNote !== null && <p className="stat-note list-limit">{limitNote}</p>}
    </>
  );
}

interface ItemRowProps {
  amount: ReactNode;
  /** Whether the item was just added or saved, which makes its row glow for a moment. */
  changed: boolean;
  copy: Translator;
  /** The line under the name, such as the work time. */
  details: string;
  editLabel: string;
  /** A filled part from 0 to 1, such as how much of a loan is paid, or null for none. */
  meter?: number | null;
  muted: boolean;
  name: string;
  /** Last lines, such as what is paid and the last payment. */
  notes: readonly string[];
  onEdit: (opener: HTMLElement) => void;
  /** The formatted percentage of monthly pay, or null to leave it out. */
  share: string | null;
}

/** One item with its amount, details, and share of pay. The whole row opens it for editing. */
export function ItemRow({
  amount,
  changed,
  copy,
  details,
  editLabel,
  meter = null,
  muted,
  name,
  notes,
  onEdit,
  share,
}: ItemRowProps) {
  return (
    <li className="item" data-changed={changed || undefined} data-muted={muted || undefined}>
      <button
        aria-label={editLabel}
        className="item-edit"
        onClick={(event) => onEdit(event.currentTarget)}
        type="button"
      >
        {name}
      </button>
      <span className="item-amount">{amount}</span>
      <ChevronRight aria-hidden="true" className="item-chevron" size={18} strokeWidth={2} />
      <span className="item-details">{details}</span>
      {share !== null && (
        <span className="item-share">
          <span aria-hidden="true">{copy.t('fixedCosts.share', { percentage: share })}</span>
          <span className="visually-hidden">
            {copy.t('fixedCosts.ofPay', { percentage: share })}
          </span>
        </span>
      )}
      {meter !== null && (
        <span aria-hidden="true" className="meter item-meter">
          <span style={{ inlineSize: `${meter * 100}%` }} />
        </span>
      )}
      {notes.map((note) => (
        <span
          aria-hidden={note === '\u00a0' || undefined}
          className="item-details item-note"
          key={note}
        >
          {note}
        </span>
      ))}
    </li>
  );
}
