import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import ArrowLeft from 'lucide-react/icons/arrow-left';
import ArrowRight from 'lucide-react/icons/arrow-right';
import Eye from 'lucide-react/icons/eye';
import EyeOff from 'lucide-react/icons/eye-off';

import { isPayFrequency, payFrequencies } from '../domain/calculations';
import {
  createTranslator,
  isLocale,
  supportedLocales,
  type Locale,
  type TranslationKey,
  type Translator,
} from '../domain/i18n';
import {
  formatDecimalInput,
  parseBreakMinutes,
  parseDecimalInput,
  translateDecimalInput,
} from '../domain/input';
import { currencyOptions, getCurrencySymbol, isCurrencyCode } from '../domain/locale';
import { isWorkSchedule, parseTimeInput, timeInputValue, type Weekday } from '../domain/schedule';
import {
  defaultSettings,
  isValidAffordiSettings,
  withScheduleHours,
  type AffordiSettings,
} from '../domain/storage';
import { isThemePreference, themePreferences, type ThemePreference } from '../domain/theme';
import { FieldError } from './FieldError';
import { Segmented, type SegmentOption } from './Segmented';
import { WorkScheduleFields, type ScheduleErrors, type SchedulePreset } from './WorkScheduleFields';

interface IncomeFormBaseProps {
  onSubmit: (settings: AffordiSettings) => void;
}

interface SetupIncomeFormProps extends IncomeFormBaseProps {
  mode?: 'setup';
  onStepAdvance?: () => void;
}

interface EditIncomeFormProps extends IncomeFormBaseProps {
  /** A last action of the form, such as resetting, placed before Cancel and Save. */
  children?: ReactNode;
  hidden?: boolean;
  initialValues: AffordiSettings;
  mode: 'edit';
  onCancel: () => void;
  onLanguagePreview: (language: Locale) => void;
  onThemePreview: (theme: ThemePreference) => void;
}

type IncomeFormProps = SetupIncomeFormProps | EditIncomeFormProps;

type SetupStep = 'income' | 'schedule';

interface FormValues {
  netIncome: string;
  payFrequency: string;
  workStart: string;
  workEnd: string;
  workDays: readonly Weekday[];
  workBreak: string;
  customHours: boolean;
  dayHours: Record<number, { workStart: string; workEnd: string; workBreak: string }>;
  currency: string;
  language: string;
  theme: string;
}

type TextValueName = Exclude<keyof FormValues, 'workDays' | 'customHours' | 'dayHours'>;
type FormErrors = Partial<Record<keyof FormValues, TranslationKey>>;
type UpdateField = (name: TextValueName, value: string) => void;

type FieldOption = SegmentOption<string>;

interface SelectFieldProps {
  error: string | undefined;
  label: string;
  name: 'payFrequency' | 'language';
  onChange: UpdateField;
  options: readonly FieldOption[];
  value: string;
}

function SelectField({ error, label, name, onChange, options, value }: SelectFieldProps) {
  const errorId = `${name}-error`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={name}>
        {label}
      </label>
      <span className="select-wrap">
        <select
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error !== undefined}
          id={name}
          name={name}
          onChange={(event) => onChange(name, event.target.value)}
          value={value}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span aria-hidden="true" className="select-chevron" />
      </span>
      <FieldError error={error} id={errorId} />
    </div>
  );
}

interface SegmentedFieldProps {
  error: string | undefined;
  label: string;
  name: 'currency' | 'theme';
  onChange: UpdateField;
  options: readonly FieldOption[];
  value: string;
}

/** A radio group styled as a segmented control for short lists of choices. */
function SegmentedField({ error, label, name, onChange, options, value }: SegmentedFieldProps) {
  const errorId = `${name}-error`;
  return (
    <fieldset
      aria-describedby={error ? errorId : undefined}
      className="field segmented-field"
      data-field={name}
    >
      <legend className="field-label">{label}</legend>
      <Segmented
        name={name}
        onChange={(option) => onChange(name, option)}
        options={options}
        value={value}
      />
      <FieldError error={error} id={errorId} />
    </fieldset>
  );
}

interface IncomeFieldProps {
  copy: Translator;
  currency: string;
  error: string | undefined;
  initiallyVisible: boolean;
  onChange: (value: string) => void;
  value: string;
}

/**
 * The income input with a visibility toggle. Each change of visibility mounts a
 * fresh input, because WebKit keeps a focused field in secure text mode after
 * `-webkit-text-security` is removed, which left the digits hidden on iPhone.
 */
function IncomeField({
  copy,
  currency,
  error,
  initiallyVisible,
  onChange,
  value,
}: IncomeFieldProps) {
  const [visible, setVisible] = useState(initiallyVisible);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const restoreFocusRef = useRef(false);

  // Keeps typing in place when the toggle replaces a focused input.
  function attachInput(input: HTMLInputElement | null) {
    inputRef.current = input;
    if (input === null || !restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function toggleVisibility() {
    const input = inputRef.current;
    restoreFocusRef.current = input !== null && input === input.ownerDocument.activeElement;
    setVisible((current) => !current);
  }

  return (
    <div className="field">
      <label className="field-label" htmlFor="netIncome">
        {copy.t('form.incomeLabel')}
      </label>
      <span className="input-with-prefix">
        <span aria-hidden="true" className="input-prefix">
          {isCurrencyCode(currency) ? getCurrencySymbol(currency, copy.locale) : currency}
        </span>
        <input
          aria-describedby={
            error ? 'income-currency-description income-error' : 'income-currency-description'
          }
          aria-invalid={error !== undefined}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          data-masked={!visible}
          enterKeyHint="done"
          id="netIncome"
          inputMode="decimal"
          key={visible ? 'visible' : 'masked'}
          name="netIncome"
          onChange={(event) => onChange(event.target.value)}
          placeholder="3000"
          ref={attachInput}
          spellCheck={false}
          type="text"
          value={value}
        />
        <button
          aria-label={copy.t(visible ? 'privacy.hideIncome' : 'privacy.showIncome')}
          aria-pressed={visible}
          className="income-visibility-button"
          onClick={toggleVisibility}
          type="button"
        >
          {visible ? (
            <EyeOff aria-hidden="true" size={20} strokeWidth={1.75} />
          ) : (
            <Eye aria-hidden="true" size={20} strokeWidth={1.75} />
          )}
        </button>
      </span>
      <small className="visually-hidden" id="income-currency-description">
        {copy.t('form.incomeDescription', { currency })}
      </small>
      <FieldError error={error} id="income-error" />
    </div>
  );
}

function valuesFromSettings(settings: AffordiSettings): FormValues {
  return {
    netIncome: formatDecimalInput(settings.netIncome, settings.language),
    payFrequency: settings.payFrequency,
    workStart: timeInputValue(settings.workStart),
    workEnd: timeInputValue(settings.workEnd),
    workDays: settings.workDays,
    workBreak: String(settings.workBreak ?? 0),
    customHours: settings.workSessions !== undefined,
    dayHours: Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].map((day) => {
        const session = settings.workSessions?.find((item) => item.day === day);
        return [
          day,
          {
            workStart: timeInputValue(session?.workStart ?? settings.workStart),
            workEnd: timeInputValue(session?.workEnd ?? settings.workEnd),
            workBreak: String(session?.workBreak ?? settings.workBreak ?? 0),
          },
        ];
      }),
    ),
    currency: settings.currency,
    language: settings.language,
    theme: settings.theme,
  };
}

const choiceFields = [
  { name: 'payFrequency', isValid: isPayFrequency, message: 'validation.payFrequency' },
  { name: 'currency', isValid: isCurrencyCode, message: 'validation.currency' },
  { name: 'language', isValid: isLocale, message: 'validation.language' },
  { name: 'theme', isValid: isThemePreference, message: 'validation.theme' },
] as const satisfies readonly {
  name: keyof FormValues;
  isValid: (value: unknown) => boolean;
  message: TranslationKey;
}[];

/** Field names in the order they appear, so focus lands on the first visible problem. */
const fieldOrder = [
  'netIncome',
  'payFrequency',
  'currency',
  'workStart',
  'workEnd',
  'workBreak',
  'workDays',
  'language',
  'theme',
] as const satisfies readonly (keyof FormValues)[];

function shiftLengthMinutes(start: number, end: number): number {
  return end > start ? end - start : end + 24 * 60 - start;
}

function scheduleErrors(
  workStart: number | null,
  workEnd: number | null,
  workBreak: number | null,
  workDays: readonly Weekday[],
): ScheduleErrors {
  const errors: ScheduleErrors = {};
  if (workStart === null) errors.workStart = 'validation.workStart';
  if (workEnd === null || (workStart !== null && workEnd === workStart)) {
    errors.workEnd = 'validation.workEnd';
  }
  if (
    workBreak === null ||
    (workStart !== null &&
      workEnd !== null &&
      workEnd !== workStart &&
      workBreak >= shiftLengthMinutes(workStart, workEnd))
  ) {
    errors.workBreak = 'validation.workBreak';
  }
  if (workDays.length === 0) errors.workDays = 'validation.workDays';
  return errors;
}

function scheduleFromValues(values: FormValues) {
  const workSessions = values.workDays.map((day) => ({
    day,
    workStart: parseTimeInput(values.dayHours[day]!.workStart, 'start'),
    workEnd: parseTimeInput(values.dayHours[day]!.workEnd, 'end'),
    workBreak: parseBreakMinutes(values.dayHours[day]!.workBreak),
  }));
  const first = values.customHours ? workSessions[0] : undefined;
  return {
    workStart: first?.workStart ?? parseTimeInput(values.workStart, 'start'),
    workEnd: first?.workEnd ?? parseTimeInput(values.workEnd, 'end'),
    workDays: values.workDays,
    workBreak: first?.workBreak ?? parseBreakMinutes(values.workBreak),
    ...(values.customHours ? { workSessions } : {}),
  };
}

function changeFormValue(current: FormValues, name: TextValueName, value: string): FormValues {
  const uniform = new Set(['workStart', 'workEnd', 'workBreak']);
  return {
    ...current,
    [name]: value,
    netIncome:
      name === 'language'
        ? translateDecimalInput(current.netIncome, current.language, value)
        : name === 'netIncome'
          ? value
          : current.netIncome,
    dayHours:
      !current.customHours && uniform.has(name)
        ? Object.fromEntries(
            Object.entries(current.dayHours).map(([day, hours]) => [
              day,
              { ...hours, [name]: value },
            ]),
          )
        : current.dayHours,
  };
}

function validateIncomeStep(values: FormValues, copy: Translator): FormErrors {
  const errors: FormErrors = {};
  const netIncome = parseDecimalInput(values.netIncome, copy.locale);
  if (netIncome === null || netIncome <= 0) errors.netIncome = 'validation.income';
  if (!isPayFrequency(values.payFrequency)) errors.payFrequency = 'validation.payFrequency';
  if (!isCurrencyCode(values.currency)) errors.currency = 'validation.currency';
  return errors;
}

function validate(
  values: FormValues,
  copy: Translator,
  hideAmounts: boolean,
): { settings?: AffordiSettings; errors: FormErrors } {
  const netIncome = parseDecimalInput(values.netIncome, copy.locale);
  const schedule = scheduleFromValues(values);
  const errors: FormErrors = values.customHours
    ? values.workDays.length === 0
      ? { workDays: 'validation.workDays' }
      : {}
    : scheduleErrors(schedule.workStart, schedule.workEnd, schedule.workBreak, schedule.workDays);

  if (netIncome === null || netIncome <= 0) errors.netIncome = 'validation.income';
  for (const field of choiceFields) {
    if (!field.isValid(values[field.name])) errors[field.name] = field.message;
  }
  if (Object.keys(errors).length === 0 && !isWorkSchedule(schedule))
    errors.workDays = 'validation.schedule';
  if (Object.keys(errors).length > 0 || !isWorkSchedule(schedule)) return { errors };

  const candidate = {
    netIncome,
    payFrequency: values.payFrequency,
    ...withScheduleHours(schedule),
    currency: values.currency,
    language: values.language,
    theme: values.theme,
    hideAmounts,
  };
  if (!isValidAffordiSettings(candidate)) return { errors };
  return { errors, settings: candidate };
}

/** The first control of a field, since radio and checkbox groups share one name. */
function firstControl(form: HTMLFormElement, name: string): Element | null {
  const control = form.elements.namedItem(name);
  return control instanceof RadioNodeList ? (control.item(0) ?? null) : control;
}

function focusInvalid(form: HTMLFormElement, errors: FormErrors, customHours: boolean) {
  const firstInvalidName = fieldOrder.find((name) => errors[name] !== undefined);
  const firstInvalidControl =
    customHours && errors.workDays === 'validation.schedule'
      ? form.querySelector('[data-schedule] input')
      : firstControl(form, firstInvalidName ?? '');
  if (firstInvalidControl instanceof HTMLElement) firstInvalidControl.focus();
}

interface SetupStepperProps {
  copy: Translator;
  onSelect: (next: SetupStep) => void;
  step: SetupStep;
}

function SetupStepper({ copy, onSelect, step }: SetupStepperProps) {
  return (
    <div className="setup-steps form-wide">
      <button
        aria-current={step === 'income' ? 'step' : undefined}
        className="setup-step-pill"
        data-active={step === 'income' || undefined}
        data-complete={step === 'schedule' || undefined}
        onClick={() => onSelect('income')}
        type="button"
      >
        <span aria-hidden="true" className="setup-step-number">
          1
        </span>
        {copy.t('setup.stepIncome')}
      </button>
      <button
        aria-current={step === 'schedule' ? 'step' : undefined}
        className="setup-step-pill"
        data-active={step === 'schedule' || undefined}
        onClick={() => onSelect('schedule')}
        type="button"
      >
        <span aria-hidden="true" className="setup-step-number">
          2
        </span>
        {copy.t('setup.stepSchedule')}
      </button>
    </div>
  );
}

interface EditSettingsBodyProps {
  children?: ReactNode;
  copy: Translator;
  errors: FormErrors;
  incomeFields: ReactNode;
  onCancel: () => void;
  onUpdate: (name: TextValueName, value: string) => void;
  scheduleFields: ReactNode;
  values: FormValues;
}

function EditSettingsBody({
  children,
  copy,
  errors,
  incomeFields,
  onCancel,
  onUpdate,
  scheduleFields,
  values,
}: EditSettingsBodyProps) {
  return (
    <>
      <div className="form-section form-wide">
        <h3 className="form-section-title">{copy.t('settings.sectionIncome')}</h3>
        <div className="form-section-grid">{incomeFields}</div>
      </div>

      <div className="form-section form-wide">
        <h3 className="form-section-title">{copy.t('settings.sectionSchedule')}</h3>
        <div className="form-section-grid">{scheduleFields}</div>
      </div>

      <div className="form-section form-wide">
        <h3 className="form-section-title">{copy.t('settings.sectionPreferences')}</h3>
        <div className="form-section-grid">
          <SelectField
            error={errors.language === undefined ? undefined : copy.t(errors.language)}
            label={copy.t('form.languageLabel')}
            name="language"
            onChange={onUpdate}
            options={supportedLocales.map((language) => ({
              label: copy.language(language),
              value: language,
            }))}
            value={values.language}
          />
          <SegmentedField
            error={errors.theme === undefined ? undefined : copy.t(errors.theme)}
            label={copy.t('form.themeLabel')}
            name="theme"
            onChange={onUpdate}
            options={themePreferences.map((theme) => ({
              label: copy.theme(theme),
              value: theme,
            }))}
            value={values.theme}
          />
        </div>
      </div>

      {children}

      <div className="form-actions form-wide">
        <button className="button button-quiet" onClick={onCancel} type="button">
          {copy.t('form.cancel')}
        </button>
        <button className="button button-primary" type="submit">
          {copy.t('form.save')}
        </button>
      </div>
    </>
  );
}

interface SetupFlowBodyProps {
  copy: Translator;
  incomeFields: ReactNode;
  onBack: () => void;
  onSelectStep: (step: SetupStep) => void;
  scheduleFields: ReactNode;
  step: SetupStep;
}

function SetupFlowBody({
  copy,
  incomeFields,
  onBack,
  onSelectStep,
  scheduleFields,
  step,
}: SetupFlowBodyProps) {
  return (
    <>
      <SetupStepper copy={copy} onSelect={onSelectStep} step={step} />
      {step === 'income' ? (
        <>
          {incomeFields}
          <div className="form-actions form-wide">
            <button className="button button-primary button-with-icon" type="submit">
              {copy.t('setup.continue')}
              <ArrowRight aria-hidden="true" size={18} strokeWidth={2} />
            </button>
          </div>
        </>
      ) : (
        <>
          {scheduleFields}
          <div className="form-actions form-wide">
            <button className="button button-quiet button-with-icon" onClick={onBack} type="button">
              <ArrowLeft aria-hidden="true" size={18} strokeWidth={2} />
              {copy.t('setup.back')}
            </button>
            <button className="button button-primary" type="submit">
              {copy.t('form.start')}
            </button>
          </div>
        </>
      )}
    </>
  );
}

export function IncomeForm(props: IncomeFormProps) {
  const editMode = props.mode === 'edit';
  const [step, setStep] = useState<SetupStep>('income');
  const [values, setValues] = useState<FormValues>(() => {
    if (props.mode === 'edit') return valuesFromSettings(props.initialValues);
    const defaults = defaultSettings();
    return { ...valuesFromSettings(defaults), netIncome: '' };
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const copy = createTranslator(values.language);

  function update(name: TextValueName, value: string) {
    if (props.mode === 'edit' && name === 'theme' && isThemePreference(value)) {
      props.onThemePreview(value);
    }
    if (props.mode === 'edit' && name === 'language' && isLocale(value)) {
      props.onLanguagePreview(value);
    }
    setValues((current) => changeFormValue(current, name, value));
    clearError(name);
    if (name === 'workStart' || name === 'workEnd') clearError('workBreak');
  }

  function updateWorkDays(workDays: Weekday[]) {
    setValues((current) => ({ ...current, workDays }));
    clearError('workDays');
  }

  function applyPreset(preset: SchedulePreset) {
    setValues((current) => ({
      ...current,
      workStart: preset.workStart,
      workEnd: preset.workEnd,
      workBreak: preset.workBreak,
      workDays: preset.workDays,
      customHours: false,
      dayHours: Object.fromEntries(
        Object.keys(current.dayHours).map((day) => [
          day,
          {
            workStart: preset.workStart,
            workEnd: preset.workEnd,
            workBreak: preset.workBreak,
          },
        ]),
      ),
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next.workStart;
      delete next.workEnd;
      delete next.workBreak;
      delete next.workDays;
      return next;
    });
  }

  function clearError(name: keyof FormValues) {
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function advanceToSchedule(form: HTMLFormElement | null) {
    const stepErrors = validateIncomeStep(values, copy);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((current) => ({ ...current, ...stepErrors }));
      if (form !== null) focusInvalid(form, stepErrors, false);
      return;
    }
    if (props.mode !== 'edit') props.onStepAdvance?.();
    setStep('schedule');
  }

  function selectStep(next: SetupStep) {
    if (next === 'income') {
      setStep('income');
      return;
    }
    advanceToSchedule(formRef.current);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editMode && step === 'income') {
      advanceToSchedule(event.currentTarget);
      return;
    }
    // Hidden amounts are chosen on the earnings page, so the form keeps the saved choice.
    const hideAmounts = props.mode === 'edit' && props.initialValues.hideAmounts;
    const result = validate(values, copy, hideAmounts);
    setErrors(result.errors);
    if (result.settings !== undefined) {
      props.onSubmit(result.settings);
      return;
    }

    focusInvalid(event.currentTarget, result.errors, values.customHours);
  }

  const incomeFields = (
    <>
      <IncomeField
        copy={copy}
        currency={values.currency}
        error={errors.netIncome === undefined ? undefined : copy.t(errors.netIncome)}
        initiallyVisible={!editMode}
        onChange={(value) => update('netIncome', value)}
        value={values.netIncome}
      />
      <SelectField
        error={errors.payFrequency === undefined ? undefined : copy.t(errors.payFrequency)}
        label={copy.t('form.payFrequencyLabel')}
        name="payFrequency"
        onChange={update}
        options={payFrequencies.map((frequency) => ({
          label: copy.payFrequency(frequency),
          value: frequency,
        }))}
        value={values.payFrequency}
      />
      <SegmentedField
        error={errors.currency === undefined ? undefined : copy.t(errors.currency)}
        label={copy.t('form.currencyLabel')}
        name="currency"
        onChange={update}
        options={currencyOptions.map((currency) => ({ label: currency, value: currency }))}
        value={values.currency}
      />
    </>
  );

  const scheduleFields = (
    <WorkScheduleFields
      copy={copy}
      errors={errors}
      onTimeChange={update}
      onWorkDaysChange={updateWorkDays}
      onPresetApply={applyPreset}
      onCustomChange={(customHours) => {
        setValues((current) => ({ ...current, customHours }));
        clearError('workDays');
      }}
      onDayChange={(day, hours) => {
        setValues((current) => ({ ...current, dayHours: { ...current.dayHours, [day]: hours } }));
        clearError('workDays');
      }}
      values={values}
    />
  );

  return (
    <form
      className={`income-form${editMode ? ' settings-form' : ' setup-card'}`}
      hidden={props.mode === 'edit' && props.hidden === true}
      noValidate
      onSubmit={handleSubmit}
      ref={formRef}
    >
      {props.mode === 'edit' ? (
        <EditSettingsBody
          copy={copy}
          errors={errors}
          incomeFields={incomeFields}
          onCancel={props.onCancel}
          onUpdate={update}
          scheduleFields={scheduleFields}
          values={values}
        >
          {props.children}
        </EditSettingsBody>
      ) : (
        <SetupFlowBody
          copy={copy}
          incomeFields={incomeFields}
          onBack={() => setStep('income')}
          onSelectStep={selectStep}
          scheduleFields={scheduleFields}
          step={step}
        />
      )}
    </form>
  );
}
