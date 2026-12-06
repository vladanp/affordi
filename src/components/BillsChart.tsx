import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import ChevronDown from 'lucide-react/icons/chevron-down';
import Download from 'lucide-react/icons/download';

import { billAmount, formatBillsCsv, type Bill, type BillsSummary } from '../domain/bills';
import type { Translator } from '../domain/i18n';
import { formatCurrency, type CurrencyCode } from '../domain/locale';
import { monthDate } from '../domain/months';
import { billColor, BILL_COLORS } from './billColor';
import { downloadTextFile, localDateStamp } from './downloadFile';
import { HiddenAmount } from './HiddenAmount';

interface ColumnPart {
  key: string;
  amount: number;
  style: CSSProperties;
}

/** A month's bills in the order they were added, those past the last color as one gray part. */
function columnParts(bills: readonly Bill[], month: string): ColumnPart[] {
  const parts: ColumnPart[] = [];
  let others = 0;
  for (const [index, bill] of bills.entries()) {
    const amount = billAmount(bill, month);
    if (amount === null) continue;
    if (index < BILL_COLORS) parts.push({ key: bill.id, amount, style: billColor(index) });
    else others += amount;
  }
  if (others > 0) parts.push({ key: 'others', amount: others, style: billColor(BILL_COLORS) });
  return parts;
}

interface BillsChartProps {
  /** In the order they were added, which gives each bill its color. */
  bills: readonly Bill[];
  copy: Translator;
  currency: CurrencyCode;
  hidden: boolean;
  /** The id of the heading that names the selected month. */
  monthTitleId: string;
  onSelect: (index: number) => void;
  /** The index of the selected month in the summary's totals. */
  selected: number;
  summary: BillsSummary;
}

interface ChartedBill {
  bill: Bill;
  index: number;
}

interface BillsChartHeaderProps {
  activeMonth: BillsSummary['totals'][number] | undefined;
  average: number;
  copy: Translator;
  currency: CurrencyCode;
  hidden: boolean;
}

function BillsChartHeader({ activeMonth, average, copy, currency, hidden }: BillsChartHeaderProps) {
  const [averageBefore = '', averageAfter = ''] = copy
    .t('bills.chartAverage', { amount: '\u0000' })
    .split('\u0000');

  return (
    <div className="bills-chart-head">
      {activeMonth !== undefined && (
        <p className="bills-chart-readout">
          <span className="bills-readout-month">
            {copy.month(monthDate(activeMonth.month), true)}
          </span>
          <span className="bills-readout-value">
            {activeMonth.total === null ? (
              '–'
            ) : hidden ? (
              <HiddenAmount copy={copy} />
            ) : (
              formatCurrency(activeMonth.total, currency, copy.locale)
            )}
          </span>
        </p>
      )}
      <p className="bills-chart-key">
        <span aria-hidden="true" className="bills-average-key" />
        {hidden ? (
          <>
            {averageBefore}
            <HiddenAmount copy={copy} />
            {averageAfter}
          </>
        ) : (
          copy.t('bills.chartAverage', {
            amount: formatCurrency(average, currency, copy.locale),
          })
        )}
      </p>
    </div>
  );
}

interface BillsDataTableProps {
  charted: readonly ChartedBill[];
  copy: Translator;
  currency: CurrencyCode;
  hidden: boolean;
  totals: BillsSummary['totals'];
}

function BillsDataTable({ charted, copy, currency, hidden, totals }: BillsDataTableProps) {
  const tableAmount = (value: number | null) => {
    if (value === null) return '–';
    return hidden ? copy.t('earnings.hiddenAmount') : formatCurrency(value, currency, copy.locale);
  };

  function handleExportCsv() {
    if (charted.length === 0) return;
    const csv = formatBillsCsv(
      charted.map(({ bill }) => bill),
      totals,
      currency,
      { month: copy.t('fixedCosts.month'), total: copy.t('bills.total') },
    );
    downloadTextFile(csv, `affordi-bills-${localDateStamp()}.csv`, 'text/csv;charset=utf-8');
  }

  return (
    <details className="chart-data">
      <summary>
        <span>{copy.t('bills.data')}</span>
        <ChevronDown aria-hidden="true" className="disclosure-chevron" size={16} strokeWidth={2} />
      </summary>
      <div className="chart-data-toolbar">
        <button
          className="pill-button chart-export-button"
          disabled={charted.length === 0}
          onClick={handleExportCsv}
          type="button"
        >
          <Download aria-hidden="true" size={15} strokeWidth={2} />
          {copy.t('bills.exportCsv')}
        </button>
      </div>
      <div className="chart-table-scroll">
        <table>
          <caption className="visually-hidden">{copy.t('bills.chartTitle')}</caption>
          <thead>
            <tr>
              <th scope="col">{copy.t('fixedCosts.month')}</th>
              {charted.map(({ bill }) => (
                <th key={bill.id} scope="col">
                  {bill.name}
                </th>
              ))}
              <th scope="col">{copy.t('bills.total')}</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((month) => (
              <tr key={month.month}>
                <th scope="row">{copy.month(monthDate(month.month), true)}</th>
                {charted.map(({ bill }) => (
                  <td key={bill.id}>{tableAmount(billAmount(bill, month.month))}</td>
                ))}
                <td>{tableAmount(month.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Bills per month over the last year as columns, each bill a color stacked in the order they
 * were added, with the average as a hairline and a live readout of the focused or selected month.
 */
export function BillsChart({
  bills,
  copy,
  currency,
  hidden,
  monthTitleId,
  onSelect,
  selected,
  summary,
}: BillsChartProps) {
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const { average, totals } = summary;
  const scale = Math.max(average, ...totals.map((month) => month.total ?? 0)) || 1;
  // The bills with an amount in the chart. Once there are two, the key names them, and those past
  // the last color together.
  const charted = bills.flatMap((bill, index) =>
    totals.some(({ month }) => billAmount(bill, month) !== null) ? [{ bill, index }] : [],
  );
  const named = charted.length > 1 ? charted.filter(({ index }) => index < BILL_COLORS) : [];
  const others = charted.length > 1 && charted.length > named.length;

  const activeIndex = hovered ?? Math.min(Math.max(selected, 0), totals.length - 1);
  const activeMonth = totals[activeIndex];

  function select(index: number) {
    onSelect(Math.min(Math.max(index, 0), totals.length - 1));
  }

  function indexFromPointer(event: PointerEvent<HTMLDivElement>): number | null {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0) return null;
    return Math.min(
      Math.max(Math.floor(((event.clientX - box.left) / box.width) * totals.length), 0),
      totals.length - 1,
    );
  }

  function selectFromPointer(event: PointerEvent<HTMLDivElement>) {
    const next = indexFromPointer(event);
    if (next !== null) select(next);
  }

  /** Only a pressed pointer drags the selection, while hover updates only the passive readout. */
  function dragFromPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch') {
      const pointerIndex = indexFromPointer(event);
      if (pointerIndex !== null) setHovered(pointerIndex);
    }
    const start = pointerStart.current;
    if (event.buttons !== 1 || start === null) return;
    if (Math.abs(event.clientY - start.y) > 10) pointerStart.current = null;
    else if (Math.abs(event.clientX - start.x) > 10) selectFromPointer(event);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: selected - 1,
      ArrowRight: selected + 1,
      Home: 0,
      End: totals.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  }

  return (
    <div className="bills-chart-card">
      <BillsChartHeader
        activeMonth={activeMonth}
        average={average}
        copy={copy}
        currency={currency}
        hidden={hidden}
      />
      {named.length > 0 && (
        <ul className="bills-legend">
          {named.map(({ bill, index }) => (
            <li key={bill.id}>
              <span aria-hidden="true" className="bills-swatch" style={billColor(index)} />
              {bill.name}
            </li>
          ))}
          {others && (
            <li>
              <span aria-hidden="true" className="bills-swatch" />
              {copy.t('bills.other')}
            </li>
          )}
        </ul>
      )}
      <div
        aria-describedby={monthTitleId}
        aria-label={copy.t('bills.chartTitle')}
        className="bills-chart"
        onKeyDown={handleKeyDown}
        onPointerDown={(event) => {
          pointerStart.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerCancel={() => {
          pointerStart.current = null;
          setHovered(null);
        }}
        onPointerLeave={() => setHovered(null)}
        onPointerUp={(event) => {
          const start = pointerStart.current;
          pointerStart.current = null;
          if (start !== null && Math.abs(event.clientY - start.y) < 10) selectFromPointer(event);
        }}
        onPointerMove={dragFromPointer}
        role="group"
        tabIndex={0}
      >
        <div aria-hidden="true" className="bills-plot">
          <span className="bills-average-line" style={{ bottom: `${(average / scale) * 100}%` }} />
          {totals.map((month, index) => (
            <span
              className="bills-column"
              data-hovered={index === hovered || undefined}
              data-selected={index === selected || undefined}
              key={month.month}
            >
              {month.total === null ? (
                <span className="bills-bar-empty" />
              ) : (
                <span
                  className="bills-bar"
                  style={{ blockSize: `${(month.total / scale) * 100}%` }}
                >
                  {columnParts(bills, month.month).map((part) => (
                    <span
                      className="bills-segment"
                      key={part.key}
                      style={{ ...part.style, flexGrow: part.amount }}
                    />
                  ))}
                </span>
              )}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="bills-months">
          {totals.map((month, index) => (
            <span data-selected={index === selected || undefined} key={month.month}>
              {copy.monthInitial(monthDate(month.month))}
            </span>
          ))}
        </div>
      </div>
      {/* A table is never narrower than its cells, so a box around it hides it without widening the page. */}
      <BillsDataTable
        charted={charted}
        copy={copy}
        currency={currency}
        hidden={hidden}
        totals={totals}
      />
    </div>
  );
}
