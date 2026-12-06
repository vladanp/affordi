import { mergeChanges, mergeList } from './storageSync';
import { isItemId, isItemName } from './items';
import { currencyDigits, type CurrencyCode } from './locale';
import { readRecord, writeRecord } from './localStore';
import { monthValue, parseMonth, recentMonths } from './months';

export const BILLS_STORAGE_KEY = 'affordi.bills.v1';
export const MAX_BILLS = 20;
/** Ten years of monthly amounts for each bill. */
const MAX_BILL_ENTRIES = 120;
/** Averages and the chart look back over this many months, ending with this one. */
const RECENT_MONTHS = 12;

/** What a bill came to in one month, saved as YYYY-MM. */
interface BillEntry {
  month: string;
  amount: number;
}

/** A bill that changes from month to month, such as electricity, with one amount per month. */
export interface Bill {
  id: string;
  name: string;
  /** Oldest first, one entry per month. */
  entries: BillEntry[];
}

function isBillEntry(value: unknown): value is BillEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    'month' in value &&
    'amount' in value &&
    typeof value.month === 'string' &&
    parseMonth(value.month) !== null &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount >= 0
  );
}

/** Entries in order of their months, with no month twice. */
function inMonthOrder(entries: readonly BillEntry[]): boolean {
  return entries.every((entry, index) => index === 0 || entries[index - 1]!.month < entry.month);
}

export function isBill(value: unknown): value is Bill {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    !('name' in value) ||
    !('entries' in value) ||
    !Array.isArray(value.entries)
  ) {
    return false;
  }

  const entries: unknown[] = value.entries;
  return (
    isItemId(value.id) &&
    isItemName(value.name) &&
    entries.length <= MAX_BILL_ENTRIES &&
    entries.every(isBillEntry) &&
    inMonthOrder(entries.filter(isBillEntry))
  );
}

/** Reads saved bills defensively, dropping any malformed or repeated bill. */
export function loadBills(): Bill[] {
  const saved = readRecord(BILLS_STORAGE_KEY, 'bills');
  if (!Array.isArray(saved)) return [];

  const ids = new Set<string>();
  const bills: Bill[] = [];
  for (const value of saved) {
    if (!isBill(value) || ids.has(value.id)) continue;
    ids.add(value.id);
    bills.push({
      id: value.id,
      name: value.name,
      entries: value.entries.map(({ month, amount }) => ({ month, amount })),
    });
  }
  return bills.slice(0, MAX_BILLS);
}

export function saveBills(bills: readonly Bill[]): boolean {
  return (
    bills.length <= MAX_BILLS &&
    bills.every(isBill) &&
    writeRecord(BILLS_STORAGE_KEY, 'bills', bills)
  );
}

/** The bill with an amount for a month, replacing one already there and keeping the newest. */
export function withBillAmount(bill: Bill, month: string, amount: number): Bill {
  const entries = [...bill.entries.filter((entry) => entry.month !== month), { month, amount }];
  return {
    ...bill,
    entries: entries
      .toSorted((first, second) => first.month.localeCompare(second.month))
      .slice(-MAX_BILL_ENTRIES),
  };
}

/** The bill without an amount for a month. */
export function withoutBillAmount(bill: Bill, month: string): Bill {
  return { ...bill, entries: bill.entries.filter((entry) => entry.month !== month) };
}

/** The amount saved for a month, if any. */
export function billAmount(bill: Bill, month: string): number | null {
  return bill.entries.find((entry) => entry.month === month)?.amount ?? null;
}

/** The most recent saved amount strictly before `month`, used for one-tap bill entry. */
export function previousBillAmount(bill: Bill, month: string): number | null {
  for (let index = bill.entries.length - 1; index >= 0; index -= 1) {
    const entry = bill.entries[index]!;
    if (entry.month < month) return entry.amount;
  }
  return null;
}

/** The months of the recent window as YYYY-MM, oldest first. */
function recentMonthValues(now: Date): string[] {
  return recentMonths(now, RECENT_MONTHS).map(monthValue);
}

/** Last month, with the bills that have no amount for it yet. */
export interface MissedMonth {
  month: string;
  bills: Bill[];
}

/**
 * The bills paid two months ago that have no amount for last month, which is most likely an
 * amount forgotten. A bill paid only some months, such as heating, is named once at most.
 */
export function missedLastMonth(bills: readonly Bill[], now: Date): MissedMonth | null {
  const [beforeLast, last] = recentMonths(now, 3).map(monthValue);
  if (beforeLast === undefined || last === undefined) return null;
  const missed = bills.filter(
    (bill) => billAmount(bill, last) === null && billAmount(bill, beforeLast) !== null,
  );
  return missed.length === 0 ? null : { month: last, bills: missed };
}

/** A bill's recent average and its latest amount, which may be older than the window. */
export interface BillStats {
  /** The average over the months with an amount in the recent window, or null without one. */
  average: number | null;
  latest: BillEntry | null;
}

export function billStats(bill: Bill, now: Date): BillStats {
  const window = new Set(recentMonthValues(now));
  const recent = bill.entries.filter((entry) => window.has(entry.month));
  const average =
    recent.length === 0
      ? null
      : recent.reduce((sum, entry) => sum + entry.amount, 0) / recent.length;
  return { average, latest: bill.entries.at(-1) ?? null };
}

/** All bills added up for one month, or null when no bill has an amount for it. */
export interface MonthTotal {
  month: string;
  total: number | null;
}

export function monthlyBillTotals(
  bills: readonly Bill[],
  now: Date,
  months = recentMonthValues(now),
): MonthTotal[] {
  return months.map((month) => {
    const amounts = bills.flatMap((bill) => {
      const amount = billAmount(bill, month);
      return amount === null ? [] : [amount];
    });
    return {
      month,
      total: amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0),
    };
  });
}

function averageOfTotals(totals: readonly MonthTotal[]): number {
  const recorded = totals.flatMap(({ total }) => (total === null ? [] : [total]));
  return recorded.length === 0
    ? 0
    : recorded.reduce((sum, total) => sum + total, 0) / recorded.length;
}

/** What bills cost in a typical month: the average of recorded monthly totals in the last year. */
export function averageMonthlyBills(bills: readonly Bill[], now: Date): number {
  return averageOfTotals(monthlyBillTotals(bills, now));
}

/** The last twelve months of bills, for the chart. */
export interface BillsSummary {
  /** What bills cost in a typical month. */
  average: number;
  totals: MonthTotal[];
}

export function summarizeBills(bills: readonly Bill[], now: Date): BillsSummary {
  const totals = monthlyBillTotals(bills, now);
  return { average: averageOfTotals(totals), totals };
}

/** Every retained month can be viewed, including sparse history older than ten calendar years. */
export function billHistoryMonths(bills: readonly Bill[], now: Date): string[] {
  const current = monthValue({ year: now.getFullYear(), month: now.getMonth() + 1 });
  return [
    ...new Set([
      ...recentMonthValues(now),
      ...bills.flatMap((bill) =>
        bill.entries.map((entry) => entry.month).filter((month) => month <= current),
      ),
    ]),
  ].toSorted();
}

/** Two tabs may edit different months of the same bill. Rebase those entries independently. */
export function mergeBill(base: Bill, next: Bill, latest: Bill): Bill {
  const entries = mergeList(
    base.entries.map((entry) => ({ ...entry, id: entry.month })),
    next.entries.map((entry) => ({ ...entry, id: entry.month })),
    latest.entries.map((entry) => ({ ...entry, id: entry.month })),
  )
    .map(({ month, amount }) => ({ month, amount }))
    .toSorted((a, b) => a.month.localeCompare(b.month))
    .slice(-MAX_BILL_ENTRIES);
  return { ...mergeChanges(base, next, latest), entries };
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvTextCell(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

interface BillsCsvHeaders {
  month: string;
  total: string;
}

/**
 * Formats the bills table as RFC 4180 CSV with a UTF-8 BOM so spreadsheets preserve accents,
 * plain numeric amounts for formulas, and formula-injection guards on bill names.
 */
export function formatBillsCsv(
  bills: readonly Bill[],
  totals: readonly MonthTotal[],
  currency: CurrencyCode,
  headers: BillsCsvHeaders,
): string {
  const digits = currencyDigits(currency, 'en');
  const formatAmount = (amount: number | null) => (amount === null ? '' : amount.toFixed(digits));
  const headerRow = [
    csvTextCell(headers.month),
    ...bills.map((bill) => csvTextCell(bill.name)),
    csvTextCell(`${headers.total} (${currency})`),
  ].join(',');
  const rows = totals.map((row) =>
    [
      row.month,
      ...bills.map((bill) => formatAmount(billAmount(bill, row.month))),
      formatAmount(row.total),
    ].join(','),
  );
  return `\uFEFF${[headerRow, ...rows].join('\r\n')}\r\n`;
}
