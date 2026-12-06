import { describe, expect, it } from 'vite-plus/test';

import type { Bill } from './bills';
import { convertAllData, roundCurrencyAmount } from './currencyConversion';
import type { FixedCost } from './fixedCosts';
import { defaultSettings, type AffordiSettings } from './storage';

const settings: AffordiSettings = {
  ...defaultSettings(),
  netIncome: 3_000,
  currency: 'RSD',
};

const fixedCosts: FixedCost[] = [
  { id: 'rent', name: 'Rent', amount: 850, firstPayment: '2024-01', lastPayment: null },
  {
    id: 'ins',
    name: 'Insurance',
    amount: 1_200,
    frequency: 'yearly',
    firstPayment: null,
    lastPayment: null,
  },
];

const bills: Bill[] = [
  {
    id: 'elec',
    name: 'Electricity',
    entries: [
      { month: '2026-08', amount: 0 },
      { month: '2026-09', amount: 91.5 },
    ],
  },
];

describe('currency conversion', () => {
  it('rounds amounts to currency digits', () => {
    expect(roundCurrencyAmount(12.345, 'EUR')).toBe(12.35);
    expect(roundCurrencyAmount(100 * 117.2, 'RSD')).toBe(11_720);
    expect(roundCurrencyAmount(0.00853 * 100, 'EUR')).toBe(0.85);
  });

  it('recalculates income, fixed costs, and every bill entry using the passed rate', () => {
    const converted = convertAllData(settings, fixedCosts, bills, 117.2);
    expect(converted).not.toBeNull();
    expect(converted!.settings.currency).toBe('RSD');
    expect(converted!.settings.netIncome).toBe(351_600);
    expect(converted!.fixedCosts).toEqual([
      { id: 'rent', name: 'Rent', amount: 99_620, firstPayment: '2024-01', lastPayment: null },
      {
        id: 'ins',
        name: 'Insurance',
        amount: 140_640,
        frequency: 'yearly',
        firstPayment: null,
        lastPayment: null,
      },
    ]);
    expect(converted!.bills).toEqual([
      {
        id: 'elec',
        name: 'Electricity',
        entries: [
          { month: '2026-08', amount: 0 },
          { month: '2026-09', amount: 10_723.8 },
        ],
      },
    ]);
  });

  it('clamps tiny positive fixed costs to the smallest currency unit while keeping zero bills at zero', () => {
    const tinyCost: FixedCost = {
      id: 'tiny',
      name: 'Tiny',
      amount: 1,
      firstPayment: null,
      lastPayment: null,
    };
    const converted = convertAllData(
      { ...settings, netIncome: 100_000, currency: 'EUR' },
      [tinyCost],
      bills,
      0.001,
    );
    expect(converted).not.toBeNull();
    expect(converted!.settings.netIncome).toBe(100);
    expect(converted!.fixedCosts[0]!.amount).toBe(0.01);
    expect(converted!.bills[0]!.entries[0]!.amount).toBe(0);
    expect(converted!.bills[0]!.entries[1]!.amount).toBe(0.09);
  });

  it('rejects non-positive, non-finite, overflowing, or underflowing rates', () => {
    expect(convertAllData(settings, fixedCosts, bills, 0)).toBeNull();
    expect(convertAllData(settings, fixedCosts, bills, -2)).toBeNull();
    expect(convertAllData(settings, fixedCosts, bills, Number.NaN)).toBeNull();
    expect(convertAllData(settings, fixedCosts, bills, Number.POSITIVE_INFINITY)).toBeNull();
    expect(convertAllData(settings, fixedCosts, bills, 1e-12)).toBeNull();
    expect(convertAllData(settings, fixedCosts, bills, 1e308)).toBeNull();
  });
});
