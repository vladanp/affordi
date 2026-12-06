import { isBill, type Bill } from './bills';
import { isFixedCost, normalizeFixedCost, type FixedCost } from './fixedCosts';
import { currencyDigits, type CurrencyCode } from './locale';
import { isValidAffordiSettings, type AffordiSettings } from './storage';

/** Rounds an amount to the target currency's standard minor unit. */
export function roundCurrencyAmount(amount: number, currency: CurrencyCode): number {
  const digits = currencyDigits(currency, 'en');
  const factor = 10 ** digits;
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

function minimumPositiveUnit(currency: CurrencyCode): number {
  return 10 ** -currencyDigits(currency, 'en');
}

function convertPositiveAmount(
  amount: number,
  rate: number,
  currency: CurrencyCode,
  clampMinimum: boolean,
): number | null {
  const scaled = amount * rate;
  if (!Number.isFinite(scaled) || scaled <= 0) return null;
  const rounded = roundCurrencyAmount(scaled, currency);
  if (!Number.isFinite(rounded)) return null;
  if (rounded > 0) return rounded;
  return clampMinimum ? minimumPositiveUnit(currency) : null;
}

function convertNonNegativeAmount(
  amount: number,
  rate: number,
  currency: CurrencyCode,
): number | null {
  if (amount === 0) return 0;
  const scaled = amount * rate;
  if (!Number.isFinite(scaled) || scaled < 0) return null;
  const rounded = roundCurrencyAmount(scaled, currency);
  return Number.isFinite(rounded) && rounded >= 0 ? rounded : null;
}

interface ConvertedData {
  settings: AffordiSettings;
  fixedCosts: FixedCost[];
  bills: Bill[];
}

function convertFixedCosts(
  fixedCosts: readonly FixedCost[],
  rate: number,
  currency: CurrencyCode,
): FixedCost[] | null {
  const nextFixedCosts: FixedCost[] = [];
  for (const cost of fixedCosts) {
    const amount = convertPositiveAmount(cost.amount, rate, currency, true);
    if (amount === null) return null;
    const converted = normalizeFixedCost({ ...cost, amount });
    if (!isFixedCost(converted)) return null;
    nextFixedCosts.push(converted);
  }
  return nextFixedCosts;
}

function convertBills(bills: readonly Bill[], rate: number, currency: CurrencyCode): Bill[] | null {
  const nextBills: Bill[] = [];
  for (const bill of bills) {
    const entries: Bill['entries'] = [];
    for (const entry of bill.entries) {
      const amount = convertNonNegativeAmount(entry.amount, rate, currency);
      if (amount === null) return null;
      entries.push({ month: entry.month, amount });
    }
    const converted: Bill = { ...bill, entries };
    if (!isBill(converted)) return null;
    nextBills.push(converted);
  }
  return nextBills;
}

/**
 * Recalculates income, fixed costs, and every saved bill entry into `settings.currency` using
 * `rate` (units of the new currency per 1 unit of the old currency). Returns null if the rate
 * or any converted record would be invalid.
 */
export function convertAllData(
  settings: AffordiSettings,
  fixedCosts: readonly FixedCost[],
  bills: readonly Bill[],
  rate: number,
): ConvertedData | null {
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const targetCurrency = settings.currency;
  const netIncome = convertPositiveAmount(settings.netIncome, rate, targetCurrency, false);
  if (netIncome === null) return null;
  const nextSettings: AffordiSettings = { ...settings, netIncome };
  if (!isValidAffordiSettings(nextSettings)) return null;

  const nextFixedCosts = convertFixedCosts(fixedCosts, rate, targetCurrency);
  if (nextFixedCosts === null) return null;

  const nextBills = convertBills(bills, rate, targetCurrency);
  if (nextBills === null) return null;

  return { settings: nextSettings, fixedCosts: nextFixedCosts, bills: nextBills };
}
