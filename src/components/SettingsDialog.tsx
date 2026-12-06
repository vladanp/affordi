import { useEffect, useRef, useState, type FormEvent } from 'react';
import ChevronRight from 'lucide-react/icons/chevron-right';
import HardDrive from 'lucide-react/icons/hard-drive';
import RotateCcw from 'lucide-react/icons/rotate-ccw';

import { roundCurrencyAmount } from '../domain/currencyConversion';
import { createTranslator, type Locale } from '../domain/i18n';
import { formatDecimalInput, parseDecimalInput } from '../domain/input';
import { formatCurrency } from '../domain/locale';
import type { AffordiSettings } from '../domain/storage';
import type { ThemePreference } from '../domain/theme';
import { FieldError } from './FieldError';
import { IncomeForm } from './IncomeForm';
import { Segmented } from './Segmented';
import { ConfirmView, SheetDialog } from './SheetDialog';

interface SettingsDialogProps {
  language: Locale;
  settings: AffordiSettings;
  onClose: () => void;
  onConvertCurrency: (settings: AffordiSettings, rate: number) => boolean | Promise<boolean>;
  onOpenData: (opener: HTMLElement) => void;
  onLanguagePreview: (language: Locale) => void;
  onReset: () => boolean | Promise<boolean>;
  onSave: (settings: AffordiSettings) => void;
  onThemePreview: (theme: ThemePreference) => void;
}

type ConfirmState =
  | { kind: 'reset'; error: boolean }
  | { kind: 'currency'; settings: AffordiSettings }
  | null;

type CurrencyChangeMode = 'convert' | 'keep';

function focusOnMount(node: HTMLButtonElement | null) {
  node?.focus();
}

interface CurrencyConfirmProps {
  copy: ReturnType<typeof createTranslator>;
  currentCurrency: AffordiSettings['currency'];
  nextSettings: AffordiSettings;
  onCancel: () => void;
  onConvert: (next: AffordiSettings, rate: number) => boolean | Promise<boolean>;
  onKeepNumbers: (next: AffordiSettings) => void;
}

function CurrencyConfirm({
  copy,
  currentCurrency,
  nextSettings,
  onCancel,
  onConvert,
  onKeepNumbers,
}: CurrencyConfirmProps) {
  const [mode, setMode] = useState<CurrencyChangeMode>('convert');
  const [rateDraft, setRateDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);
  const targetCurrency = nextSettings.currency;
  const parsedRate = parseDecimalInput(rateDraft, copy.locale);
  const previewAmount =
    parsedRate !== null && parsedRate > 0 && Number.isFinite(100 * parsedRate)
      ? roundCurrencyAmount(100 * parsedRate, targetCurrency)
      : null;

  function applyResult(result: boolean | Promise<boolean>) {
    if (result === false) setError(copy.t('currency.convertFailure'));
    else if (result instanceof Promise) {
      void result.then((ok) => {
        if (!ok) setError(copy.t('currency.convertFailure'));
      });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === 'keep') {
      onKeepNumbers(nextSettings);
      return;
    }
    if (parsedRate === null || parsedRate <= 0 || !Number.isFinite(parsedRate)) {
      setError(copy.t('validation.exchangeRate'));
      rateInputRef.current?.focus();
      return;
    }
    setError(null);
    applyResult(onConvert(nextSettings, parsedRate));
  }

  return (
    <form className="reset-view currency-convert-view" noValidate onSubmit={handleSubmit}>
      <fieldset className="field segmented-field">
        <legend className="visually-hidden">{copy.t('currency.modeLabel')}</legend>
        <Segmented
          name="currencyChangeMode"
          onChange={(nextMode) => {
            setMode(nextMode);
            setError(null);
          }}
          options={[
            { label: copy.t('currency.modeConvert'), value: 'convert' },
            { label: copy.t('currency.modeKeep'), value: 'keep' },
          ]}
          value={mode}
        />
      </fieldset>

      {mode === 'convert' ? (
        <>
          <p className="reset-copy">
            {copy.t('currency.convertDescription', {
              from: currentCurrency,
              to: targetCurrency,
            })}
          </p>
          <div className="field">
            <label className="field-label" htmlFor="currency-exchange-rate">
              {copy.t('currency.rateLabel', { from: currentCurrency, to: targetCurrency })}
            </label>
            <span className="input-with-prefix">
              <span aria-hidden="true" className="input-prefix">
                1 {currentCurrency} =
              </span>
              <input
                aria-describedby={error === null ? undefined : 'currency-rate-error'}
                aria-invalid={error !== null}
                autoComplete="off"
                enterKeyHint="done"
                id="currency-exchange-rate"
                inputMode="decimal"
                onChange={(event) => {
                  setRateDraft(event.target.value);
                  setError(null);
                }}
                placeholder={formatDecimalInput(1, copy.locale, 2)}
                ref={rateInputRef}
                spellCheck={false}
                type="text"
                value={rateDraft}
              />
              <span aria-hidden="true" className="input-prefix">
                {targetCurrency}
              </span>
            </span>
            <FieldError error={error ?? undefined} id="currency-rate-error" />
          </div>
          {previewAmount !== null && previewAmount >= 0 && (
            <p className="currency-rate-preview">
              {copy.t('currency.ratePreview', {
                from: formatCurrency(100, currentCurrency, copy.locale),
                to: formatCurrency(previewAmount, targetCurrency, copy.locale),
              })}
            </p>
          )}
        </>
      ) : (
        <p className="reset-copy">
          {copy.t('currency.description', {
            from: currentCurrency,
            to: targetCurrency,
          })}
        </p>
      )}

      <div className="form-actions">
        <button className="button button-quiet" onClick={onCancel} ref={focusOnMount} type="button">
          {copy.t('form.cancel')}
        </button>
        <button className="button button-primary" type="submit">
          {copy.t(mode === 'convert' ? 'currency.convertAction' : 'currency.change')}
        </button>
      </div>
    </form>
  );
}

interface SettingsConfirmProps {
  confirm: Exclude<ConfirmState, null>;
  copy: ReturnType<typeof createTranslator>;
  currentCurrency: AffordiSettings['currency'];
  onCancel: () => void;
  onConfirmCurrency: (next: AffordiSettings) => void;
  onConfirmReset: () => void;
  onConvertCurrency: (next: AffordiSettings, rate: number) => boolean | Promise<boolean>;
}

function SettingsConfirm({
  confirm,
  copy,
  currentCurrency,
  onCancel,
  onConfirmCurrency,
  onConfirmReset,
  onConvertCurrency,
}: SettingsConfirmProps) {
  if (confirm.kind === 'reset') {
    return (
      <ConfirmView
        cancelLabel={copy.t('settings.keep')}
        confirmLabel={copy.t('settings.reset')}
        confirmVariant="danger"
        description={copy.t('settings.resetDescription')}
        {...(confirm.error ? { error: copy.t('settings.resetFailure') } : {})}
        onCancel={onCancel}
        onConfirm={onConfirmReset}
      />
    );
  }
  return (
    <CurrencyConfirm
      copy={copy}
      currentCurrency={currentCurrency}
      nextSettings={confirm.settings}
      onCancel={onCancel}
      onConvert={onConvertCurrency}
      onKeepNumbers={onConfirmCurrency}
    />
  );
}

function dialogTitle(
  confirm: ConfirmState,
  currentCurrency: AffordiSettings['currency'],
  copy: ReturnType<typeof createTranslator>,
) {
  if (confirm === null) return copy.t('settings.title');
  if (confirm.kind === 'reset') return copy.t('settings.resetTitle');
  return copy.t('currency.switchTitle', {
    from: currentCurrency,
    to: confirm.settings.currency,
  });
}

export function SettingsDialog({
  language,
  settings,
  onClose,
  onConvertCurrency,
  onOpenData,
  onLanguagePreview,
  onReset,
  onSave,
  onThemePreview,
}: SettingsDialogProps) {
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const restoreResetFocusRef = useRef(false);
  const copy = createTranslator(language);

  useEffect(() => {
    if (confirm !== null || !restoreResetFocusRef.current) return;
    restoreResetFocusRef.current = false;
    resetButtonRef.current?.focus();
  }, [confirm]);

  function dismissConfirm() {
    if (confirm?.kind === 'reset') restoreResetFocusRef.current = true;
    setConfirm(null);
  }

  function handleReset() {
    const result = onReset();
    if (result === false) setConfirm({ kind: 'reset', error: true });
    else if (result instanceof Promise) {
      void result.then((ok) => {
        if (!ok) setConfirm({ kind: 'reset', error: true });
      });
    }
  }

  function handleFormSubmit(nextSettings: AffordiSettings) {
    if (nextSettings.currency !== settings.currency) {
      setConfirm({ kind: 'currency', settings: nextSettings });
      return;
    }
    onSave(nextSettings);
  }

  return (
    <SheetDialog
      className="settings-dialog"
      closeLabel={copy.t('settings.close')}
      onBack={confirm === null ? null : dismissConfirm}
      onClose={onClose}
      title={dialogTitle(confirm, settings.currency, copy)}
      titleId="settings-title"
    >
      {confirm !== null && (
        <SettingsConfirm
          confirm={confirm}
          copy={copy}
          currentCurrency={settings.currency}
          onCancel={dismissConfirm}
          onConfirmCurrency={onSave}
          onConfirmReset={handleReset}
          onConvertCurrency={onConvertCurrency}
        />
      )}
      <IncomeForm
        hidden={confirm !== null}
        initialValues={settings}
        mode="edit"
        onCancel={onClose}
        onLanguagePreview={onLanguagePreview}
        onSubmit={handleFormSubmit}
        onThemePreview={onThemePreview}
      >
        <div className="settings-action-list form-wide">
          <button
            className="settings-action-row"
            onClick={(event) => onOpenData(event.currentTarget)}
            type="button"
          >
            <HardDrive
              aria-hidden="true"
              className="settings-action-icon"
              size={18}
              strokeWidth={2}
            />
            <span className="settings-action-label">{copy.t('data.title')}</span>
            <ChevronRight
              aria-hidden="true"
              className="settings-action-chevron"
              size={18}
              strokeWidth={2}
            />
          </button>
          <button
            className="settings-action-row settings-action-danger"
            onClick={() => setConfirm({ kind: 'reset', error: false })}
            ref={resetButtonRef}
            type="button"
          >
            <RotateCcw
              aria-hidden="true"
              className="settings-action-icon"
              size={18}
              strokeWidth={2}
            />
            <span className="settings-action-label">{copy.t('settings.resetSaved')}</span>
          </button>
        </div>
      </IncomeForm>
    </SheetDialog>
  );
}
