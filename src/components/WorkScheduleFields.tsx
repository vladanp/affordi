import type { TranslationKey, Translator } from '../domain/i18n';
import { parseBreakMinutes } from '../domain/input';
import {
  isWorkSchedule,
  parseTimeInput,
  scheduleHours,
  weekdays,
  type Weekday,
} from '../domain/schedule';
import { FieldError } from './FieldError';

interface ScheduleValues {
  workStart: string;
  workEnd: string;
  workDays: readonly Weekday[];
  workBreak: string;
  customHours: boolean;
  dayHours: Record<number, { workStart: string; workEnd: string; workBreak: string }>;
}

export type ScheduleErrors = Partial<Record<keyof ScheduleValues, TranslationKey>>;

export interface SchedulePreset {
  id: 'standard' | 'early' | 'fourDay';
  labelKey: 'setup.presetStandard' | 'setup.presetEarly' | 'setup.presetFourDay';
  workStart: string;
  workEnd: string;
  workBreak: string;
  workDays: readonly Weekday[];
}

const schedulePresets: readonly SchedulePreset[] = [
  {
    id: 'standard',
    labelKey: 'setup.presetStandard',
    workStart: '09:00',
    workEnd: '17:00',
    workBreak: '0',
    workDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'early',
    labelKey: 'setup.presetEarly',
    workStart: '08:00',
    workEnd: '16:00',
    workBreak: '0',
    workDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'fourDay',
    labelKey: 'setup.presetFourDay',
    workStart: '08:00',
    workEnd: '18:00',
    workBreak: '0',
    workDays: [1, 2, 3, 4],
  },
];

function matchesPreset(values: ScheduleValues, preset: SchedulePreset): boolean {
  return (
    !values.customHours &&
    values.workStart === preset.workStart &&
    values.workEnd === preset.workEnd &&
    (values.workBreak.trim() === '' ? '0' : values.workBreak.trim()) === preset.workBreak &&
    values.workDays.length === preset.workDays.length &&
    preset.workDays.every((day, index) => values.workDays[index] === day)
  );
}

/** Derives weekly paid hours from the current schedule draft, or null while invalid. */
function derivedWeeklyHours(values: ScheduleValues): number | null {
  const workSessions = values.workDays.map((day) => ({
    day,
    workStart: parseTimeInput(values.dayHours[day]!.workStart, 'start'),
    workEnd: parseTimeInput(values.dayHours[day]!.workEnd, 'end'),
    workBreak: parseBreakMinutes(values.dayHours[day]!.workBreak),
  }));
  const first = values.customHours ? workSessions[0] : undefined;
  const candidate = {
    workStart: first?.workStart ?? parseTimeInput(values.workStart, 'start'),
    workEnd: first?.workEnd ?? parseTimeInput(values.workEnd, 'end'),
    workDays: values.workDays,
    workBreak: first?.workBreak ?? parseBreakMinutes(values.workBreak),
    ...(values.customHours ? { workSessions } : {}),
  };
  if (!isWorkSchedule(candidate)) return null;
  return scheduleHours(candidate).weeklyHours;
}

const hoursFormats = new Map<string, Intl.NumberFormat>();

function formatHours(hours: number, locale: string): string {
  const digits = Number.isInteger(hours) ? 0 : 1;
  const key = `${locale}|${digits}`;
  let format = hoursFormats.get(key);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
    hoursFormats.set(key, format);
  }
  return format.format(hours);
}

interface TimeFieldProps {
  error: string | undefined;
  label: string;
  name: 'workStart' | 'workEnd';
  id?: string;
  onChange: (name: 'workStart' | 'workEnd', value: string) => void;
  value: string;
}

function TimeField({ error, label, name, id = name, onChange, value }: TimeFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error !== undefined}
        id={id}
        name={name}
        onChange={(event) => onChange(name, event.target.value)}
        type="time"
        value={value}
      />
      <FieldError error={error} id={errorId} />
    </div>
  );
}

interface DayPickerProps {
  copy: Translator;
  error: string | undefined;
  onChange: (days: Weekday[]) => void;
  value: readonly Weekday[];
}

/** Checkboxes styled as chips, Monday first, because a week can have any set of work days. */
function DayPicker({ copy, error, onChange, value }: DayPickerProps) {
  const selected = new Set(value);

  function toggle(day: Weekday) {
    onChange(
      selected.has(day)
        ? value.filter((selectedDay) => selectedDay !== day)
        : [...value, day].toSorted((first, second) => first - second),
    );
  }

  return (
    <fieldset
      aria-describedby={error ? 'workDays-error' : undefined}
      className="field form-wide"
      data-field="workDays"
    >
      <legend className="field-label">{copy.t('form.workDaysLabel')}</legend>
      <span className="day-picker">
        {weekdays.map((day) => (
          <label className="day-chip" key={day}>
            <input
              aria-label={copy.weekday(day, 'long')}
              checked={selected.has(day)}
              name="workDays"
              onChange={() => toggle(day)}
              type="checkbox"
              value={day}
            />
            <span aria-hidden="true">{copy.weekday(day, 'short')}</span>
          </label>
        ))}
      </span>
      <FieldError error={error} id="workDays-error" />
    </fieldset>
  );
}

interface WorkScheduleFieldsProps {
  copy: Translator;
  errors: ScheduleErrors;
  onTimeChange: (name: 'workStart' | 'workEnd' | 'workBreak', value: string) => void;
  onCustomChange: (custom: boolean) => void;
  onDayChange: (
    day: Weekday,
    hours: { workStart: string; workEnd: string; workBreak: string },
  ) => void;
  onPresetApply: (preset: SchedulePreset) => void;
  onWorkDaysChange: (days: Weekday[]) => void;
  values: ScheduleValues;
}

/** Start and end times with quick presets, live weekly hours, and work days. */
export function WorkScheduleFields({
  copy,
  errors,
  onTimeChange,
  onCustomChange,
  onDayChange,
  onPresetApply,
  onWorkDaysChange,
  values,
}: WorkScheduleFieldsProps) {
  const selectedDays = new Set(values.workDays);
  const weeklyHours = derivedWeeklyHours(values);

  return (
    <>
      <div className="schedule-toolbar form-wide">
        <div className="schedule-presets">
          {schedulePresets.map((preset) => {
            const active = matchesPreset(values, preset);
            return (
              <button
                aria-pressed={active}
                className="preset-chip"
                data-active={active || undefined}
                key={preset.id}
                onClick={() => onPresetApply(preset)}
                type="button"
              >
                {copy.t(preset.labelKey)}
              </button>
            );
          })}
        </div>
        {weeklyHours !== null && (
          <span className="schedule-hours-pill">
            {copy.t('setup.weeklyHours', { hours: formatHours(weeklyHours, copy.locale) })}
          </span>
        )}
      </div>

      {!values.customHours && (
        <>
          <div className="time-range form-wide">
            <TimeField
              error={errors.workStart === undefined ? undefined : copy.t(errors.workStart)}
              label={copy.t('form.workStartLabel')}
              name="workStart"
              onChange={onTimeChange}
              value={values.workStart}
            />
            <TimeField
              error={errors.workEnd === undefined ? undefined : copy.t(errors.workEnd)}
              label={copy.t('form.workEndLabel')}
              name="workEnd"
              onChange={onTimeChange}
              value={values.workEnd}
            />
          </div>
          <div className="field form-wide">
            <label className="field-label" htmlFor="workBreak">
              {copy.t('form.workBreak')}
            </label>
            <input
              aria-describedby={errors.workBreak === undefined ? undefined : 'workBreak-error'}
              aria-invalid={errors.workBreak !== undefined}
              autoComplete="off"
              id="workBreak"
              inputMode="numeric"
              name="workBreak"
              onChange={(event) => onTimeChange('workBreak', event.target.value)}
              spellCheck={false}
              type="text"
              value={values.workBreak}
            />
            <FieldError
              error={errors.workBreak === undefined ? undefined : copy.t(errors.workBreak)}
              id="workBreak-error"
            />
          </div>
        </>
      )}

      <label className="switch-toggle form-wide">
        <span className="switch-label">{copy.t('form.customHours')}</span>
        <span className="switch-control">
          <input
            type="checkbox"
            checked={values.customHours}
            onChange={(event) => onCustomChange(event.target.checked)}
          />
          <span aria-hidden="true" className="switch-track" />
        </span>
      </label>

      <DayPicker
        copy={copy}
        error={errors.workDays === undefined ? undefined : copy.t(errors.workDays)}
        onChange={onWorkDaysChange}
        value={values.workDays}
      />

      {values.customHours && (
        <div className="day-schedules form-wide" data-schedule>
          {weekdays
            .filter((day) => selectedDays.has(day))
            .map((day) => {
              const hours = values.dayHours[day]!;
              return (
                <fieldset className="field day-schedule-card" key={day}>
                  <legend className="field-label">{copy.weekday(day, 'long')}</legend>
                  <div className="time-range">
                    <TimeField
                      name="workStart"
                      id={`workStart-${day}`}
                      label={copy.t('form.workStartLabel')}
                      value={hours.workStart}
                      error={undefined}
                      onChange={(name, value) => onDayChange(day, { ...hours, [name]: value })}
                    />
                    <TimeField
                      name="workEnd"
                      id={`workEnd-${day}`}
                      label={copy.t('form.workEndLabel')}
                      value={hours.workEnd}
                      error={undefined}
                      onChange={(name, value) => onDayChange(day, { ...hours, [name]: value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`workBreak-${day}`}>
                      {copy.t('form.workBreak')}
                    </label>
                    <input
                      autoComplete="off"
                      id={`workBreak-${day}`}
                      inputMode="numeric"
                      name="workBreak"
                      onChange={(event) =>
                        onDayChange(day, { ...hours, workBreak: event.target.value })
                      }
                      spellCheck={false}
                      type="text"
                      value={hours.workBreak}
                    />
                  </div>
                </fieldset>
              );
            })}
        </div>
      )}
    </>
  );
}
