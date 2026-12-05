import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import ArrowLeftRight from 'lucide-react/icons/arrow-left-right';
import CalendarClock from 'lucide-react/icons/calendar-clock';
import Check from 'lucide-react/icons/check';
import Plus from 'lucide-react/icons/plus';
import Repeat from 'lucide-react/icons/repeat';
import X from 'lucide-react/icons/x';

import type { Bill } from '../domain/bills';
import {
  calculateHourlyRate,
  isPriceRepeat,
  priceRepeats,
  quickPricePresets,
  type PriceRepeat,
} from '../domain/calculations';
import { formatRate } from '../domain/earningsText';
import { MAX_FIXED_COSTS, type FixedCost } from '../domain/fixedCosts';
import { createTranslator, type Translator } from '../domain/i18n';
import { formatDecimalInput } from '../domain/input';
import { formatCurrency, getCurrencySymbol } from '../domain/locale';
import { summarizeMonth } from '../domain/monthly';
import {
  describeAnnouncement,
  describeResult,
  describeTimeResult,
  type PriceResult,
  type ShareSegment,
  type TimeResult,
} from '../domain/priceResult';
import type { AffordiSettings } from '../domain/storage';
import { afterStorageSave } from '../domain/storageSync';
import { FixedCostDialog, type FixedCostDraft } from './FixedCostDialog';
import { HiddenAmount } from './HiddenAmount';
import { useDecimalInput } from './useDecimalInput';
import { useNow } from './useNow';

/** Screen readers hear the result once typing pauses instead of on every keystroke. */
const ANNOUNCEMENT_DELAY_MS = 700;
/** When a price will have been earned is shown to the minute. */
const CLOCK_MS = 60_000;
const QUICK_HOURS = [1, 2, 4, 8] as const;

type CalculatorMode = 'price' | 'time';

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

interface ShareBlockProps {
  share: string;
  shareMultiple: string | null;
  shareSegments: readonly ShareSegment[];
}

function ShareBlock({ share, shareMultiple, shareSegments }: ShareBlockProps) {
  const over = shareSegments.length > 1;
  return (
    <div className={`result-share${over ? ' result-share-over' : ''}`}>
      <div className="share-row">
        <p>{share}</p>
        {shareMultiple !== null && (
          <span aria-hidden="true" className="share-multiple">
            {shareMultiple}
          </span>
        )}
      </div>
      <span aria-hidden="true" className="share-meter">
        {shareSegments.map((segment) => (
          <span className="share-segment" key={segment.period}>
            <span style={{ inlineSize: `${segment.fill * 100}%` }} />
          </span>
        ))}
      </span>
    </div>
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
  return (
    <div className="result-context">
      <div className="result-meta-lines">
        <p className="result-approx" aria-hidden={result.secondary === null}>
          {result.secondary === null ? '\u00a0' : `≈ ${result.secondary}`}
        </p>
        <ResultNote result={result} />
      </div>
      <ShareBlock
        share={result.share}
        shareMultiple={result.shareMultiple}
        shareSegments={result.shareSegments}
      />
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

interface TimeResultPanelProps {
  copy: Translator;
  hidden: boolean;
  hourlyLabel: string | null;
  result: TimeResult;
  resultRef: RefObject<HTMLDivElement | null>;
}

/** The money earned for a given number of hours, shown in reverse mode. */
function TimeResultPanel({ copy, hidden, hourlyLabel, result, resultRef }: TimeResultPanelProps) {
  return (
    <div className="result-card" id="calculator-result" ref={resultRef}>
      <p className="result-primary">
        {hidden ? <HiddenAmount copy={copy} /> : result.formattedAmount}
      </p>
      <div className="result-context">
        <div className="result-meta-lines">
          <p className="result-approx" aria-hidden={result.secondary === null}>
            {result.secondary === null ? '\u00a0' : `≈ ${result.secondary}`}
          </p>
          {hourlyLabel !== null && (
            <p className="result-note">
              <span>{hidden ? <HiddenAmount copy={copy} /> : hourlyLabel}</span>
            </p>
          )}
        </div>
        <ShareBlock
          share={result.share}
          shareMultiple={result.shareMultiple}
          shareSegments={result.shareSegments}
        />
      </div>
    </div>
  );
}

interface EmptyRateBadgeProps {
  copy: Translator;
  hidden: boolean;
  hourlyLabel: string | null;
}

/** Quiet hourly rate indicator shown while no price or hours are entered yet. */
function EmptyRateBadge({ copy, hidden, hourlyLabel }: EmptyRateBadgeProps) {
  if (hourlyLabel === null) return null;
  return (
    <p className="calculator-rate-pill">
      {hidden ? (
        <>
          <HiddenAmount copy={copy} /> / {copy.t('calculator.hoursUnit')}
        </>
      ) : (
        hourlyLabel
      )}
    </p>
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
  mode: CalculatorMode,
  value: number | null,
  repeat: PriceRepeat,
  settings: AffordiSettings,
  bills: readonly Bill[],
  fixedCosts: readonly FixedCost[],
  disposable: boolean,
  now: Date,
) {
  const left = disposable ? (summarizeMonth(fixedCosts, bills, settings, now)?.left ?? 0) : 0;
  const noDisposable = disposable && left <= 0;
  const resultSettings: AffordiSettings = disposable
    ? { ...settings, netIncome: left, payFrequency: 'monthly' }
    : settings;
  const priceResult =
    mode !== 'price' || noDisposable
      ? null
      : describeResult(value, repeat, resultSettings, now, disposable);
  const timeResult =
    mode !== 'time' || noDisposable ? null : describeTimeResult(value, resultSettings, disposable);
  return { priceResult, timeResult, noDisposable, resultSettings };
}

function dismissPrice(event: FormEvent<HTMLFormElement>, result: HTMLDivElement | null) {
  event.preventDefault();
  const active = event.currentTarget.ownerDocument.activeElement;
  if (active instanceof HTMLElement && event.currentTarget.contains(active)) active.blur();
  result?.scrollIntoView?.({ block: 'nearest' });
}

function describeLiveAnnouncement(
  mode: CalculatorMode,
  inputError: boolean,
  noDisposable: boolean,
  value: number | null,
  priceResult: PriceResult | null,
  timeResult: TimeResult | null,
  hidden: boolean,
  copy: Translator,
): string {
  if (inputError)
    return copy.t(mode === 'price' ? 'calculator.priceError' : 'calculator.hoursError');
  if (noDisposable && value !== null) return copy.t('calculator.noDisposable');
  if (mode === 'price') return priceResult === null ? '' : describeAnnouncement(priceResult);
  if (timeResult === null) return '';
  const lead = hidden ? copy.t('earnings.hiddenAmount') : timeResult.formattedAmount;
  return `${lead}. ${timeResult.share}`;
}

function isInputInvalid(
  value: string,
  amount: number | null,
  noDisposable: boolean,
  hasResult: boolean,
): boolean {
  if (value.trim() === '') return false;
  return amount === null || amount < 0 || (!noDisposable && !hasResult);
}

function formatHourlyLabel(
  noDisposable: boolean,
  resultSettings: AffordiSettings,
  settings: AffordiSettings,
  copy: Translator,
): string | null {
  if (noDisposable) return null;
  const hourly = calculateHourlyRate(resultSettings);
  if (hourly === null) return null;
  return copy.t('calculator.hourlyRate', {
    rate: formatRate(hourly, settings.currency, settings.language),
  });
}

function useCalculator({ settings, bills = emptyBills, fixedCosts = emptyCosts }: CalculatorProps) {
  const [mode, setMode] = useState<CalculatorMode>('price');
  const [disposable, setDisposable] = useState(false);
  const hasCosts = bills.length > 0 || fixedCosts.length > 0;
  const effectiveDisposable = disposable && hasCosts;
  const priceDraft = useDecimalInput('', settings.language);
  const hoursDraft = useDecimalInput('', settings.language);
  const activeDraft = mode === 'price' ? priceDraft : hoursDraft;
  const [repeat, setRepeat] = useState<PriceRepeat>('once');
  const priceInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const copy = createTranslator(settings.language);
  const now = useNow(CLOCK_MS);
  const { priceResult, timeResult, noDisposable, resultSettings } = calculateContext(
    mode,
    activeDraft.amount,
    repeat,
    settings,
    bills,
    fixedCosts,
    effectiveDisposable,
    now,
  );
  const hasResult = priceResult !== null || timeResult !== null;
  const inputError = isInputInvalid(activeDraft.value, activeDraft.amount, noDisposable, hasResult);
  const announcement = describeLiveAnnouncement(
    mode,
    inputError,
    noDisposable,
    activeDraft.amount,
    priceResult,
    timeResult,
    settings.hideAmounts,
    copy,
  );
  const spokenResult = useDelayedValue(announcement, ANNOUNCEMENT_DELAY_MS);
  const hourlyLabel = formatHourlyLabel(noDisposable, resultSettings, settings, copy);

  return {
    mode,
    setMode,
    disposable: effectiveDisposable,
    hasCosts,
    setDisposable,
    inputValue: activeDraft.value,
    setInputValue: activeDraft.setValue,
    numericValue: activeDraft.amount,
    repeat,
    setRepeat,
    priceInputRef,
    resultRef,
    copy,
    now,
    priceResult,
    timeResult,
    noDisposable,
    inputError,
    spokenResult,
    resultSettings,
    hourlyLabel,
  };
}

function useSaveFixedCost(
  mode: CalculatorMode,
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

  const isRecurringFixed = mode === 'price' && (repeat === 'monthly' || repeat === 'yearly');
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

interface PresetControlsProps {
  copy: Translator;
  mode: CalculatorMode;
  numericValue: number | null;
  onRepeatChange: (repeat: PriceRepeat) => void;
  onSelectValue: (value: string) => void;
  quickAmounts: readonly number[];
  repeat: PriceRepeat;
  settings: AffordiSettings;
}

function PresetControls({
  copy,
  mode,
  numericValue,
  onRepeatChange,
  onSelectValue,
  quickAmounts,
  repeat,
  settings,
}: PresetControlsProps) {
  return (
    <div className="calculator-controls">
      {mode === 'price' ? (
        <>
          <PriceRepeatField copy={copy} onChange={onRepeatChange} value={repeat} />
          <div className="price-presets">
            {quickAmounts.map((amount) => (
              <button
                className="preset-chip"
                data-active={numericValue === amount || undefined}
                key={amount}
                onClick={() => onSelectValue(formatDecimalInput(amount, settings.language, 0))}
                type="button"
              >
                {formatCurrency(amount, settings.currency, copy.locale).replace(/\.00|,00/, '')}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="price-presets">
          {QUICK_HOURS.map((hours) => (
            <button
              className="preset-chip"
              data-active={numericValue === hours || undefined}
              key={hours}
              onClick={() => onSelectValue(formatDecimalInput(hours, settings.language, 0))}
              type="button"
            >
              {hours}
              {copy.t('calculator.hoursUnit')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface CalculatorFormProps {
  copy: Translator;
  hasResult: boolean;
  inputError: boolean;
  inputValue: string;
  mode: CalculatorMode;
  numericValue: number | null;
  onInputChange: (value: string) => void;
  onRepeatChange: (repeat: PriceRepeat) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  priceInputRef: RefObject<HTMLInputElement | null>;
  quickAmounts: readonly number[];
  repeat: PriceRepeat;
  settings: AffordiSettings;
}

function PriceInputBar({
  copy,
  hasResult,
  inputError,
  inputValue,
  isPrice,
  onInputChange,
  priceInputRef,
  settings,
}: {
  copy: Translator;
  hasResult: boolean;
  inputError: boolean;
  inputValue: string;
  isPrice: boolean;
  onInputChange: (value: string) => void;
  priceInputRef: RefObject<HTMLInputElement | null>;
  settings: AffordiSettings;
}) {
  return (
    <span className="price-input-wrap">
      {isPrice && (
        <span aria-hidden="true" className="currency-symbol">
          {getCurrencySymbol(settings.currency, settings.language)}
        </span>
      )}
      <input
        aria-describedby={
          inputError ? 'price-currency-description price-error' : 'price-currency-description'
        }
        aria-invalid={inputError}
        aria-labelledby="calculator-title"
        autoComplete="off"
        enterKeyHint="done"
        id="item-price"
        inputMode="decimal"
        onChange={(event) => onInputChange(event.target.value)}
        placeholder={isPrice ? '750' : '2'}
        ref={priceInputRef}
        spellCheck={false}
        type="text"
        value={inputValue}
      />
      {!isPrice && (
        <span aria-hidden="true" className="currency-symbol">
          {copy.t('calculator.hoursUnit')}
        </span>
      )}
      {inputValue !== '' && (
        <button
          aria-label={copy.t(isPrice ? 'calculator.clearPrice' : 'calculator.clearHours')}
          className="price-clear-button"
          onClick={() => {
            onInputChange('');
            priceInputRef.current?.focus();
          }}
          type="button"
        >
          <X aria-hidden="true" size={18} strokeWidth={2} />
        </button>
      )}
      <button
        aria-controls={hasResult ? 'calculator-result' : undefined}
        className="price-done-button"
        type="submit"
      >
        {copy.t('calculator.done')}
      </button>
    </span>
  );
}

function CalculatorForm({
  copy,
  hasResult,
  inputError,
  inputValue,
  mode,
  numericValue,
  onInputChange,
  onRepeatChange,
  onSubmit,
  priceInputRef,
  quickAmounts,
  repeat,
  settings,
}: CalculatorFormProps) {
  const isPrice = mode === 'price';
  return (
    <form className="price-field" onSubmit={onSubmit}>
      <PriceInputBar
        copy={copy}
        hasResult={hasResult}
        inputError={inputError}
        inputValue={inputValue}
        isPrice={isPrice}
        onInputChange={onInputChange}
        priceInputRef={priceInputRef}
        settings={settings}
      />
      <small className="visually-hidden" id="price-currency-description">
        {isPrice
          ? copy.t('calculator.priceDescription', { currency: settings.currency })
          : copy.t('calculator.hoursDescription')}
      </small>

      <PresetControls
        copy={copy}
        mode={mode}
        numericValue={numericValue}
        onRepeatChange={onRepeatChange}
        onSelectValue={onInputChange}
        quickAmounts={quickAmounts}
        repeat={repeat}
        settings={settings}
      />

      {inputError && (
        <small className="field-error price-error" id="price-error">
          {copy.t(isPrice ? 'calculator.priceError' : 'calculator.hoursError')}
        </small>
      )}
    </form>
  );
}

interface CalculatorOutputProps {
  canSaveFixedCost: boolean;
  copy: Translator;
  hidden: boolean;
  hourlyLabel: string | null;
  noDisposable: boolean;
  numericValue: number | null;
  onSaveAsFixedCost: (opener: HTMLButtonElement) => void;
  priceResult: PriceResult | null;
  resultRef: RefObject<HTMLDivElement | null>;
  savedCost: boolean;
  timeResult: TimeResult | null;
}

function CalculatorOutput({
  canSaveFixedCost,
  copy,
  hidden,
  hourlyLabel,
  noDisposable,
  numericValue,
  onSaveAsFixedCost,
  priceResult,
  resultRef,
  savedCost,
  timeResult,
}: CalculatorOutputProps) {
  return (
    <div className="calculator-output">
      {noDisposable && numericValue !== null && (
        <div className="result-card result-card-empty">
          <p className="result-primary">{copy.t('calculator.noDisposable')}</p>
        </div>
      )}
      {priceResult !== null && (
        <ResultPanel
          canSaveFixedCost={canSaveFixedCost}
          copy={copy}
          onSaveAsFixedCost={onSaveAsFixedCost}
          result={priceResult}
          resultRef={resultRef}
          savedCost={savedCost}
        />
      )}
      {timeResult !== null && (
        <TimeResultPanel
          copy={copy}
          hidden={hidden}
          hourlyLabel={hourlyLabel}
          result={timeResult}
          resultRef={resultRef}
        />
      )}
    </div>
  );
}

export function Calculator(props: CalculatorProps) {
  const { settings, fixedCosts = emptyCosts, onAddFixedCost } = props;
  const calc = useCalculator(props);
  const save = useSaveFixedCost(
    calc.mode,
    calc.repeat,
    calc.numericValue,
    fixedCosts.length,
    onAddFixedCost,
  );
  const hasResult = calc.priceResult !== null || calc.timeResult !== null;
  const showOutput = hasResult || (calc.noDisposable && calc.numericValue !== null);
  const quickAmounts = quickPricePresets(calc.noDisposable ? settings : calc.resultSettings);
  const swapLabel = calc.copy.t(
    calc.mode === 'price' ? 'calculator.swapToTime' : 'calculator.swapToPrice',
  );

  function toggleMode() {
    calc.setMode((current) => (current === 'price' ? 'time' : 'price'));
    calc.priceInputRef.current?.focus();
  }

  return (
    <section aria-labelledby="calculator-title" className="calculator">
      <div className="calculator-stage">
        <div className="calculator-entry">
          <div className="calculator-heading">
            <h1 id="calculator-title" tabIndex={-1}>
              {calc.copy.t(calc.mode === 'price' ? 'calculator.title' : 'calculator.timeTitle')}
            </h1>
            <button
              aria-label={swapLabel}
              aria-pressed={calc.mode === 'time'}
              className="pill-button round-button swap-mode-button"
              data-active={calc.mode === 'time' || undefined}
              onClick={toggleMode}
              title={swapLabel}
              type="button"
            >
              <ArrowLeftRight aria-hidden="true" size={18} strokeWidth={2} />
            </button>
          </div>

          <CalculatorForm
            copy={calc.copy}
            hasResult={hasResult}
            inputError={calc.inputError}
            inputValue={calc.inputValue}
            mode={calc.mode}
            numericValue={calc.numericValue}
            onInputChange={calc.setInputValue}
            onRepeatChange={calc.setRepeat}
            onSubmit={(event) => dismissPrice(event, calc.resultRef.current)}
            priceInputRef={calc.priceInputRef}
            quickAmounts={quickAmounts}
            repeat={calc.repeat}
            settings={settings}
          />

          {calc.hasCosts && (
            <label className="switch-toggle disposable-toggle">
              <span className="switch-label">{calc.copy.t('calculator.disposable')}</span>
              <span className="switch-control">
                <input
                  type="checkbox"
                  checked={calc.disposable}
                  onChange={(event) => calc.setDisposable(event.target.checked)}
                />
                <span aria-hidden="true" className="switch-track" />
              </span>
            </label>
          )}

          {!showOutput && (
            <EmptyRateBadge
              copy={calc.copy}
              hidden={settings.hideAmounts}
              hourlyLabel={calc.hourlyLabel}
            />
          )}
        </div>

        {showOutput && (
          <CalculatorOutput
            canSaveFixedCost={save.canSaveFixedCost}
            copy={calc.copy}
            hidden={settings.hideAmounts}
            hourlyLabel={calc.hourlyLabel}
            noDisposable={calc.noDisposable}
            numericValue={calc.numericValue}
            onSaveAsFixedCost={save.openSaveDialog}
            priceResult={calc.priceResult}
            resultRef={calc.resultRef}
            savedCost={save.savedCost}
            timeResult={calc.timeResult}
          />
        )}
      </div>

      {save.saveDraft !== null && (
        <FixedCostDialog
          copy={calc.copy}
          cost={null}
          currency={settings.currency}
          draft={save.saveDraft}
          now={calc.now}
          onClose={save.closeSaveDialog}
          onDelete={() => undefined}
          onSave={save.commitFixedCost}
        />
      )}

      <p aria-atomic="true" aria-live="polite" className="visually-hidden">
        {calc.spokenResult}
      </p>
    </section>
  );
}
