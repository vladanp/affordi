import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { CalendarClock, Check, Plus, Repeat, X } from 'lucide-react';

import type { Bill } from '../domain/bills';
import { isPriceRepeat, priceRepeats, type PriceRepeat } from '../domain/calculations';
import { MAX_FIXED_COSTS, type FixedCost } from '../domain/fixedCosts';
import { createTranslator, type Translator } from '../domain/i18n';
import { formatDecimalInput } from '../domain/input';
import { formatCurrency, getCurrencySymbol, type CurrencyCode } from '../domain/locale';
import { summarizeMonth } from '../domain/monthly';
import { describeAnnouncement, describeResult, type PriceResult } from '../domain/priceResult';
import type { AffordiSettings } from '../domain/storage';
import { afterStorageSave } from '../domain/storageSync';
import { FixedCostDialog, type FixedCostDraft } from './FixedCostDialog';
import { useDecimalInput } from './useDecimalInput';
import { useNow } from './useNow';

/** Screen readers hear the result once typing pauses instead of on every keystroke. */
const ANNOUNCEMENT_DELAY_MS = 700;
/** When a price will have been earned is shown to the minute. */
const CLOCK_MS = 60_000;

const QUICK_AMOUNTS: Record<CurrencyCode, readonly number[]> = {
  EUR: [15, 50, 150, 500],
  USD: [15, 50, 150, 500],
  RSD: [1_000, 5_000, 15_000, 50_000],
};

interface CalculatorProps {
  settings: AffordiSettings;
  bills?: readonly Bill[];
  fixedCosts?: readonly FixedCost[];
  onAddFixedCost?: (cost: FixedCost) => void | Promise<void>;
}

interface PriceRepeatFieldProps {
  copy: Translator;
  onChange: (repeat: PriceRepeat) => void;
  value: PriceRepeat;
}

/** A compact select, because five choices do not fit a segmented control on a phone. */
function PriceRepeatField({ copy, onChange, value }: PriceRepeatFieldProps) {
  return (
    <span className={`price-repeat${value === 'once' ? '' : ' price-repeat-active'}`}>
      <Repeat aria-hidden="true" className="price-repeat-icon" size={16} strokeWidth={2} />
      <label className="visually-hidden" htmlFor="price-repeat">
        {copy.t('calculator.repeatLabel')}
      </label>
      <select
        id="price-repeat"
        onChange={(event) => {
          if (isPriceRepeat(event.target.value)) onChange(event.target.value);
        }}
        value={value}
      >
        {priceRepeats.map((option) => (
          <option key={option} value={option}>
            {copy.t(`calculator.repeat.${option}`)}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="select-chevron" />
    </span>
  );
}

/** Supporting lines under the headline, ending with the share of pay and its meter. */
function ResultNote({ result }: { result: PriceResult }) {
  const hasNote = result.repeatNote !== null || result.earnedBy !== null;
  return (
    <p className="result-note" aria-hidden={!hasNote} data-empty={!hasNote || undefined}>
      {result.repeatNote !== null ? (
        <Repeat aria-hidden="true" size={15} strokeWidth={2} />
      ) : result.earnedBy !== null ? (
        <CalendarClock aria-hidden="true" size={15} strokeWidth={2} />
      ) : null}
      <span className={result.repeatNote === null ? 'result-earned-by' : 'result-repeat'}>
        {result.repeatNote ?? result.earnedBy ?? '\u00a0'}
      </span>
    </p>
  );
}

function ResultContext({ result }: { result: PriceResult }) {
  const over = result.shareSegments.length > 1;
  return (
    <div className="result-context">
      <div className="result-meta-lines">
        <p className="result-approx" aria-hidden={result.secondary === null}>
          {result.secondary === null ? '\u00a0' : `≈ ${result.secondary}`}
        </p>
        <ResultNote result={result} />
      </div>
      <div className={`result-share${over ? ' result-share-over' : ''}`}>
        <div className="share-row">
          <p>{result.share}</p>
          {result.shareMultiple !== null && (
            <span aria-hidden="true" className="share-multiple">
              {result.shareMultiple}
            </span>
          )}
        </div>
        <span aria-hidden="true" className="share-meter">
          {result.shareSegments.map((segment) => (
            <span className="share-segment" key={segment.period}>
              <span style={{ inlineSize: `${segment.fill * 100}%` }} />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

interface ResultPanelProps {
  canSaveFixedCost: boolean;
  copy: Translator;
  onSaveAsFixedCost: (opener: HTMLButtonElement) => void;
  result: PriceResult;
  resultRef: RefObject<HTMLDivElement | null>;
  savedCost: boolean;
}

/** The time a price costs, read with the price it is for. */
function ResultPanel({
  canSaveFixedCost,
  copy,
  onSaveAsFixedCost,
  result,
  resultRef,
  savedCost,
}: ResultPanelProps) {
  return (
    <div className="result-card" id="calculator-result" ref={resultRef}>
      <p className="result-primary">
        <span className="visually-hidden">{result.label} </span>
        {result.primary}
      </p>
      <ResultContext result={result} />
      {canSaveFixedCost && (
        <div className="result-action-row">
          <button
            className="result-action-button"
            onClick={(event) => onSaveAsFixedCost(event.currentTarget)}
            type="button"
          >
            {savedCost ? (
              <Check aria-hidden="true" size={16} strokeWidth={2.25} />
            ) : (
              <Plus aria-hidden="true" size={16} strokeWidth={2.25} />
            )}
            {copy.t(savedCost ? 'calculator.savedAsFixedCost' : 'calculator.saveAsFixedCost')}
          </button>
        </div>
      )}
    </div>
  );
}

function useDelayedValue(value: string, delay: number): string {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDelayed(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return delayed;
}

const emptyBills: readonly Bill[] = [];
const emptyCosts: readonly FixedCost[] = [];

function calculateContext(
  price: number | null,
  repeat: PriceRepeat,
  settings: AffordiSettings,
  bills: readonly Bill[],
  fixedCosts: readonly FixedCost[],
  disposable: boolean,
  now: Date,
) {
  const left = summarizeMonth(fixedCosts, bills, settings, now)?.left ?? 0;
  const noDisposable = disposable && left <= 0;
  const resultSettings: AffordiSettings = disposable
    ? { ...settings, netIncome: left, payFrequency: 'monthly' }
    : settings;
  const result = noDisposable
    ? null
    : describeResult(price, repeat, resultSettings, now, disposable);
  return { result, noDisposable };
}

function dismissPrice(event: FormEvent<HTMLFormElement>, result: HTMLDivElement | null) {
  event.preventDefault();
  const active = event.currentTarget.ownerDocument.activeElement;
  if (active instanceof HTMLElement && event.currentTarget.contains(active)) active.blur();
  result?.scrollIntoView?.({ block: 'nearest' });
}

function describeLiveAnnouncement(
  priceError: boolean,
  noDisposable: boolean,
  price: number | null,
  result: PriceResult | null,
  copy: ReturnType<typeof createTranslator>,
): string {
  if (priceError) return copy.t('calculator.priceError');
  if (noDisposable && price !== null) return copy.t('calculator.noDisposable');
  return result === null ? '' : describeAnnouncement(result);
}

function useCalculator({ settings, bills = emptyBills, fixedCosts = emptyCosts }: CalculatorProps) {
  const [disposable, setDisposable] = useState(false);
  const hasCosts = bills.length > 0 || fixedCosts.length > 0;
  const effectiveDisposable = disposable && hasCosts;
  const priceDraft = useDecimalInput('', settings.language);
  const itemPrice = priceDraft.value;
  const setItemPrice = priceDraft.setValue;
  const [repeat, setRepeat] = useState<PriceRepeat>('once');
  const priceInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const copy = createTranslator(settings.language);
  const price = priceDraft.amount;
  const now = useNow(CLOCK_MS);
  const { result, noDisposable } = calculateContext(
    price,
    repeat,
    settings,
    bills,
    fixedCosts,
    effectiveDisposable,
    now,
  );
  const priceError =
    itemPrice.trim() !== '' && (price === null || price < 0 || (!noDisposable && result === null));
  const announcement = describeLiveAnnouncement(priceError, noDisposable, price, result, copy);
  const spokenResult = useDelayedValue(announcement, ANNOUNCEMENT_DELAY_MS);

  return {
    disposable: effectiveDisposable,
    hasCosts,
    setDisposable,
    itemPrice,
    setItemPrice,
    repeat,
    setRepeat,
    priceInputRef,
    resultRef,
    copy,
    price,
    now,
    result,
    noDisposable,
    priceError,
    spokenResult,
  };
}

function useSaveFixedCost(
  repeat: PriceRepeat,
  price: number | null,
  fixedCostsCount: number,
  onAddFixedCost?: (cost: FixedCost) => void | Promise<void>,
) {
  const [saveDraft, setSaveDraft] = useState<FixedCostDraft | null>(null);
  const [savedSignature, setSavedSignature] = useState<string | null>(null);
  const saveOpenerRef = useRef<HTMLButtonElement | null>(null);
  const restoreSaveFocusRef = useRef(false);

  useEffect(() => {
    if (saveDraft !== null || !restoreSaveFocusRef.current) return;
    restoreSaveFocusRef.current = false;
    if (saveOpenerRef.current?.isConnected === true) saveOpenerRef.current.focus();
  }, [saveDraft]);

  const isRecurringFixed = repeat === 'monthly' || repeat === 'yearly';
  const canSaveFixedCost =
    onAddFixedCost !== undefined &&
    isRecurringFixed &&
    price !== null &&
    price > 0 &&
    fixedCostsCount < MAX_FIXED_COSTS;
  const currentSignature = canSaveFixedCost ? `${repeat}:${price}` : null;
  const savedCost = currentSignature !== null && savedSignature === currentSignature;

  function openSaveDialog(opener: HTMLButtonElement) {
    if (!canSaveFixedCost || !isRecurringFixed || price === null) return;
    saveOpenerRef.current = opener;
    setSaveDraft({ amount: price, frequency: repeat });
  }

  function closeSaveDialog() {
    restoreSaveFocusRef.current = true;
    setSaveDraft(null);
  }

  function commitFixedCost(cost: FixedCost) {
    if (onAddFixedCost === undefined) return;
    afterStorageSave(onAddFixedCost(cost), () => {
      setSavedSignature(currentSignature);
      closeSaveDialog();
    });
  }

  return {
    canSaveFixedCost,
    closeSaveDialog,
    commitFixedCost,
    openSaveDialog,
    saveDraft,
    savedCost,
  };
}

export function Calculator(props: CalculatorProps) {
  const { settings, fixedCosts = emptyCosts, onAddFixedCost } = props;
  const {
    disposable,
    hasCosts,
    setDisposable,
    itemPrice,
    setItemPrice,
    repeat,
    setRepeat,
    priceInputRef,
    resultRef,
    copy,
    price,
    now,
    result,
    noDisposable,
    priceError,
    spokenResult,
  } = useCalculator(props);

  const {
    canSaveFixedCost,
    closeSaveDialog,
    commitFixedCost,
    openSaveDialog,
    saveDraft,
    savedCost,
  } = useSaveFixedCost(repeat, price, fixedCosts.length, onAddFixedCost);

  const showOutput = result !== null || (noDisposable && price !== null);
  const quickAmounts = QUICK_AMOUNTS[settings.currency];

  return (
    <section aria-labelledby="calculator-title" className="calculator">
      <div className="calculator-stage">
        <div className="calculator-entry">
          <h1 id="calculator-title" tabIndex={-1}>
            {copy.t('calculator.title')}
          </h1>

          <form
            className="price-field"
            onSubmit={(event) => dismissPrice(event, resultRef.current)}
          >
            <span className="price-input-wrap">
              <span aria-hidden="true" className="currency-symbol">
                {getCurrencySymbol(settings.currency, settings.language)}
              </span>
              <input
                aria-describedby={
                  priceError
                    ? 'price-currency-description price-error'
                    : 'price-currency-description'
                }
                aria-invalid={priceError}
                aria-labelledby="calculator-title"
                autoComplete="off"
                enterKeyHint="done"
                id="item-price"
                inputMode="decimal"
                onChange={(event) => setItemPrice(event.target.value)}
                placeholder="750"
                ref={priceInputRef}
                spellCheck={false}
                type="text"
                value={itemPrice}
              />
              {itemPrice !== '' && (
                <button
                  aria-label={copy.t('calculator.clearPrice')}
                  className="price-clear-button"
                  onClick={() => {
                    setItemPrice('');
                    priceInputRef.current?.focus();
                  }}
                  type="button"
                >
                  <X aria-hidden="true" size={18} strokeWidth={2} />
                </button>
              )}
              <button
                aria-controls={result === null ? undefined : 'calculator-result'}
                className="price-done-button"
                type="submit"
              >
                {copy.t('calculator.done')}
              </button>
            </span>
            <small className="visually-hidden" id="price-currency-description">
              {copy.t('calculator.priceDescription', { currency: settings.currency })}
            </small>

            <div className="calculator-controls">
              <PriceRepeatField copy={copy} onChange={setRepeat} value={repeat} />
              <div className="price-presets">
                {quickAmounts.map((amount) => (
                  <button
                    className="preset-chip"
                    data-active={price === amount || undefined}
                    key={amount}
                    onClick={() => setItemPrice(formatDecimalInput(amount, settings.language, 0))}
                    type="button"
                  >
                    {formatCurrency(amount, settings.currency, copy.locale).replace(/\.00|,00/, '')}
                  </button>
                ))}
              </div>
            </div>

            {priceError && (
              <small className="field-error price-error" id="price-error">
                {copy.t('calculator.priceError')}
              </small>
            )}
          </form>

          {hasCosts && (
            <label className="switch-toggle disposable-toggle">
              <span className="switch-label">{copy.t('calculator.disposable')}</span>
              <span className="switch-control">
                <input
                  type="checkbox"
                  checked={disposable}
                  onChange={(event) => setDisposable(event.target.checked)}
                />
                <span aria-hidden="true" className="switch-track" />
              </span>
            </label>
          )}
        </div>

        {showOutput && (
          <div className="calculator-output">
            {noDisposable && price !== null && (
              <div className="result-card result-card-empty">
                <p className="result-primary">{copy.t('calculator.noDisposable')}</p>
              </div>
            )}
            {result !== null && (
              <ResultPanel
                canSaveFixedCost={canSaveFixedCost}
                copy={copy}
                onSaveAsFixedCost={openSaveDialog}
                result={result}
                resultRef={resultRef}
                savedCost={savedCost}
              />
            )}
          </div>
        )}
      </div>

      {saveDraft !== null && (
        <FixedCostDialog
          copy={copy}
          cost={null}
          currency={settings.currency}
          draft={saveDraft}
          now={now}
          onClose={closeSaveDialog}
          onDelete={() => undefined}
          onSave={commitFixedCost}
        />
      )}

      <p aria-atomic="true" aria-live="polite" className="visually-hidden">
        {spokenResult}
      </p>
    </section>
  );
}
