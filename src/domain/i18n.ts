import type { PayFrequency } from './calculations';
import type { ThemePreference } from './theme';

/** The languages currently available in the Affordi interface. */
export const supportedLocales = ['en', 'de', 'fr', 'it', 'sr'] as const;

export type Locale = (typeof supportedLocales)[number];

type DurationUnit = 'minute' | 'hour' | 'workday' | 'week';

interface DurationPart {
  value: number;
  unit: DurationUnit;
}

/**
 * Keep copy keys in one place. Components can use `TranslationKey` to make
 * missing or misspelled copy keys a type error.
 */
export const translationKeys = [
  'validation.schedule',
  'validation.workBreak',
  'form.customHours',
  'form.workBreak',
  'calculator.clearPrice',
  'calculator.noDisposable',
  'calculator.disposable',
  'calculator.disposableContext',
  'fixedCosts.frequencyLabel',
  'fixedCosts.frequency.monthly',
  'fixedCosts.frequency.quarterly',
  'fixedCosts.frequency.yearly',
  'fixedCosts.amountQuarterlyLabel',
  'fixedCosts.amountYearlyLabel',
  'price.quarterly',
  'currency.description',
  'currency.change',
  'data.failure',
  'data.replace',
  'data.replaceDescription',
  'data.replaceTitle',
  'data.import',
  'data.export',
  'data.privacy',
  'data.title',
  'fixedCosts.scheduled',
  'fixedCosts.trackPayments',
  'storage.visitOnly',
  'storage.couldNotSave',
  'calculator.settings',
  'calculator.title',
  'calculator.priceDescription',
  'calculator.priceError',
  'calculator.done',
  'calculator.resultIs',
  'calculator.payContext',
  'calculator.repeatLabel',
  'calculator.repeat.once',
  'calculator.repeat.workday',
  'calculator.repeat.weekly',
  'calculator.repeat.monthly',
  'calculator.repeat.yearly',
  'price.workday',
  'price.weekly',
  'price.monthly',
  'price.yearly',
  'calculator.overYear',
  'calculator.eachMonth',
  'calculator.earnedToday',
  'calculator.earnedTomorrow',
  'calculator.earnedOn',
  'calculator.earnedDate',
  'nav.cost',
  'nav.earnings',
  'earnings.title',
  'earnings.today',
  'earnings.todayMode',
  'earnings.startsAt',
  'earnings.workingUntil',
  'earnings.timeLeft',
  'earnings.finishedAt',
  'earnings.dayOff',
  'earnings.month',
  'earnings.monthShare',
  'earnings.monthTotal',
  'earnings.hideAmounts',
  'earnings.showAmounts',
  'earnings.hiddenAmount',
  'earnings.breakdown',
  'earnings.period',
  'earnings.aroundTheClock',
  'earnings.whileWorking',
  'earnings.per.second',
  'earnings.per.minute',
  'earnings.per.hour',
  'earnings.per.day',
  'earnings.per.week',
  'earnings.per.month',
  'earnings.per.year',
  'nav.monthly',
  'monthly.title',
  'fixedCosts.add',
  'fixedCosts.addShort',
  'monthly.total',
  'monthly.left',
  'monthly.short',
  'monthly.perDay',
  'fixedCosts.list',
  'fixedCosts.ofPay',
  'fixedCosts.share',
  'fixedCosts.lastPayment',
  'fixedCosts.ended',
  'fixedCosts.limit',
  'fixedCosts.couldNotSave',
  'fixedCosts.addTitle',
  'fixedCosts.editTitle',
  'fixedCosts.edit',
  'fixedCosts.close',
  'fixedCosts.nameLabel',
  'fixedCosts.namePlaceholder',
  'fixedCosts.amountLabel',
  'fixedCosts.amountDescription',
  'fixedCosts.lastPaymentLabel',
  'fixedCosts.firstPaymentLabel',
  'fixedCosts.paidAndLeft',
  'fixedCosts.leftToPay',
  'fixedCosts.paidSoFar',
  'fixedCosts.paidInTotal',
  'fixedCosts.paidShare',
  'fixedCosts.loans',
  'fixedCosts.loansPaid',
  'fixedCosts.month',
  'fixedCosts.year',
  'fixedCosts.save',
  'fixedCosts.delete',
  'fixedCosts.deleteTitle',
  'fixedCosts.deleteDescription',
  'fixedCosts.keep',
  'validation.costName',
  'validation.costAmount',
  'validation.billAmount',
  'validation.lastPayment',
  'validation.lastPaymentPast',
  'validation.firstPaymentAfterLast',
  'earnings.fixedCosts',
  'earnings.fixedCostsShare',
  'bills.add',
  'bills.addShort',
  'bills.chartTitle',
  'bills.data',
  'bills.exportCsv',
  'bills.chartAverage',
  'bills.other',
  'bills.list',
  'bills.above',
  'bills.below',
  'bills.noRecent',
  'bills.limit',
  'bills.couldNotSave',
  'bills.addTitle',
  'bills.edit',
  'bills.namePlaceholder',
  'bills.amountLabel',
  'bills.noAmounts',
  'bills.deleteDescription',
  'monthly.breakdown',
  'bills.previousMonth',
  'bills.nextMonth',
  'bills.total',
  'bills.editTitle',
  'bills.chooseMonth',
  'bills.monthNoAmounts',
  'bills.missed',
  'bills.enterMissed',
  'earnings.costsWithBills',
  'earnings.costsWithBillsShare',
  'form.heading',
  'form.incomeLabel',
  'form.incomeDescription',
  'form.payFrequencyLabel',
  'form.workStartLabel',
  'form.workEndLabel',
  'form.workDaysLabel',
  'form.currencyLabel',
  'form.languageLabel',
  'form.themeLabel',
  'form.cancel',
  'form.start',
  'form.save',
  'privacy.showIncome',
  'privacy.hideIncome',
  'validation.income',
  'validation.payFrequency',
  'validation.workStart',
  'validation.workEnd',
  'validation.workDays',
  'validation.currency',
  'validation.language',
  'validation.theme',
  'settings.title',
  'settings.close',
  'settings.resetTitle',
  'settings.resetDescription',
  'settings.resetFailure',
  'settings.keep',
  'settings.reset',
  'settings.resetSaved',
  'update.newReady',
  'update.update',
  'update.dismiss',
  'duration.lessThanMinute',
  'duration.moreThanWeeks',
  'duration.and',
  'duration.ofWork',
  'theme.system',
  'theme.light',
  'theme.dark',
  'setup.stepIncome',
  'setup.stepSchedule',
  'setup.continue',
  'setup.back',
  'setup.presetStandard',
  'setup.presetEarly',
  'setup.presetFourDay',
  'setup.weeklyHours',
  'settings.sectionIncome',
  'settings.sectionSchedule',
  'settings.sectionPreferences',
  'calculator.saveAsFixedCost',
  'calculator.savedAsFixedCost',
  'earnings.viewMonthly',
  'monthly.allocation',
  'calculator.swapToTime',
  'calculator.swapToPrice',
  'calculator.modeLabel',
  'calculator.priceLead',
  'calculator.timeLead',
  'calculator.timeTitle',
  'calculator.hoursUnit',
  'calculator.hoursDescription',
  'calculator.hoursError',
  'calculator.clearHours',
  'calculator.hourlyRate',
  'earnings.coveredBy',
  'earnings.coveredOn',
  'monthly.totalYearly',
  'monthly.leftYearly',
  'monthly.shortYearly',
  'monthly.periodToggle',
  'bills.repeatPrevious',
  'bills.enteredCount',
  'fixedCosts.endedGroup',
  'fixedCosts.chartTitle',
  'fixedCosts.timelineTitle',
  'fixedCosts.now',
  'fixedCosts.ongoing',
  'fixedCosts.ending',
  'fixedCosts.milestoneEnds',
  'fixedCosts.milestoneStarts',
  'currency.switchTitle',
  'currency.modeLabel',
  'currency.modeConvert',
  'currency.modeKeep',
  'currency.convertDescription',
  'currency.rateLabel',
  'currency.ratePreview',
  'currency.convertAction',
  'currency.convertFailure',
  'validation.exchangeRate',
] as const;

export type TranslationKey = (typeof translationKeys)[number];
export type Catalog = Record<TranslationKey, string>;

const english: Catalog = {
  'validation.schedule':
    'Choose valid, non-overlapping shifts and a break shorter than each shift.',
  'validation.workBreak': 'Enter break minutes shorter than the shift.',
  'form.customHours': 'Different hours by day',
  'form.workBreak': 'Unpaid break (minutes)',
  'calculator.clearPrice': 'Clear price',
  'calculator.noDisposable': 'No pay left after monthly costs',
  'calculator.disposable': 'Use pay left after monthly costs',
  'calculator.disposableContext': '{{percentage}}% of your {{period}} pay left after costs',
  'fixedCosts.frequencyLabel': 'How often',
  'fixedCosts.frequency.monthly': 'Monthly',
  'fixedCosts.frequency.quarterly': 'Quarterly',
  'fixedCosts.frequency.yearly': 'Yearly',
  'fixedCosts.amountQuarterlyLabel': 'Amount every 3 months',
  'fixedCosts.amountYearlyLabel': 'Amount each year',
  'price.quarterly': '{{price}} every 3 months',
  'currency.description':
    'Relabel all saved income, bills and fixed costs from {{from}} to {{to}}? Numbers stay the same; no exchange conversion is applied.',
  'currency.change': 'Change denomination',
  'data.failure': 'Could not import this backup. Check the file and available device storage.',
  'data.replace': 'Replace data',
  'data.replaceDescription':
    'This replaces all saved income, settings, bills and fixed costs on this device with data from the file. Bills: {{bills}}. Fixed costs: {{costs}}.',
  'data.replaceTitle': 'Replace saved data?',
  'data.import': 'Import backup',
  'data.export': 'Export backup',
  'data.privacy':
    'Income, bills and settings stay in this browser. No accounts, tracking or cloud storage. Exported files contain your financial data; keep them private.',
  'data.title': 'On this device',
  'storage.visitOnly': 'Saved for this visit. Your browser blocked local saving.',
  'storage.couldNotSave': 'Settings are available for this visit, but could not be saved.',
  'calculator.settings': 'Settings',
  'calculator.title': 'How much does it cost?',
  'calculator.priceDescription': 'Price in {{currency}}.',
  'calculator.priceError': 'Enter a price of 0 or more.',
  'calculator.done': 'Done',
  'calculator.resultIs': '{{price}} is',
  'calculator.payContext': '{{percentage}}% of your {{period}} take home pay',
  'calculator.repeatLabel': 'How often you pay',
  'calculator.repeat.once': 'Once',
  'calculator.repeat.workday': 'Every workday',
  'calculator.repeat.weekly': 'Weekly',
  'calculator.repeat.monthly': 'Monthly',
  'calculator.repeat.yearly': 'Yearly',
  'price.workday': '{{price}} every workday',
  'price.weekly': '{{price}} a week',
  'price.monthly': '{{price}} a month',
  'price.yearly': '{{price}} a year',
  'calculator.overYear': 'Over a year: {{duration}}',
  'calculator.eachMonth': 'Each month: {{duration}}',
  'calculator.earnedToday': 'Earned by {{time}} today',
  'calculator.earnedTomorrow': 'Earned by {{time}} tomorrow',
  'calculator.earnedOn': 'Earned by {{day}} at {{time}}',
  'calculator.earnedDate': 'Earned by {{date}}',
  'nav.cost': 'Cost',
  'nav.earnings': 'Earnings',
  'earnings.title': 'How much do you earn?',
  'earnings.today': 'Earned today',
  'earnings.todayMode': 'Today’s earnings basis',
  'earnings.startsAt': 'Starts at {{time}}',
  'earnings.workingUntil': 'Working until {{time}}',
  'earnings.timeLeft': '{{duration}} left',
  'earnings.finishedAt': 'Finished at {{time}}',
  'earnings.dayOff': 'No work today',
  'earnings.month': 'Earned this month',
  'earnings.monthShare': '{{percentage}} of this month’s take home pay',
  'earnings.monthTotal': 'of {{total}}',
  'earnings.hideAmounts': 'Hide amounts',
  'earnings.showAmounts': 'Show amounts',
  'earnings.hiddenAmount': 'Hidden',
  'earnings.breakdown': 'Average pay rates',
  'earnings.period': 'Period',
  'earnings.aroundTheClock': '24/7',
  'earnings.whileWorking': 'At work',
  'earnings.per.second': 'Per second',
  'earnings.per.minute': 'Per minute',
  'earnings.per.hour': 'Per hour',
  'earnings.per.day': 'Per day',
  'earnings.per.week': 'Per week',
  'earnings.per.month': 'Per month',
  'earnings.per.year': 'Per year',
  'nav.monthly': 'Budget',
  'monthly.title': 'What do you pay each month?',
  'fixedCosts.add': 'Add fixed cost',
  'fixedCosts.addShort': 'Add',
  'monthly.total': 'Each month',
  'monthly.left': 'Left each month',
  'monthly.short': 'Short each month',
  'monthly.perDay': '{{amount}} per day',
  'fixedCosts.list': 'Fixed costs',
  'fixedCosts.ofPay': '{{percentage}}% of your pay',
  'fixedCosts.share': '{{percentage}}%',
  'fixedCosts.lastPayment': 'Last payment: {{month}}',
  'fixedCosts.ended': 'Ended',
  'fixedCosts.limit': 'You can add up to {{count}} fixed costs.',
  'fixedCosts.couldNotSave': 'Fixed costs are available for this visit, but could not be saved.',
  'fixedCosts.addTitle': 'Add a fixed cost',
  'fixedCosts.editTitle': 'Edit fixed cost',
  'fixedCosts.edit': 'Edit {{name}}',
  'fixedCosts.close': 'Close',
  'fixedCosts.nameLabel': 'Name',
  'fixedCosts.namePlaceholder': 'Mortgage',
  'fixedCosts.amountLabel': 'Amount each month',
  'fixedCosts.amountDescription': 'Amount in {{currency}}.',
  'fixedCosts.lastPaymentLabel': 'Last payment',
  'fixedCosts.trackPayments': 'Track payments',
  'fixedCosts.scheduled': 'Scheduled',
  'fixedCosts.firstPaymentLabel': 'First payment',
  'fixedCosts.paidAndLeft': '{{paid}} paid · {{left}} left',
  'fixedCosts.leftToPay': '{{amount}} left to pay',
  'fixedCosts.paidSoFar': '{{amount}} paid so far',
  'fixedCosts.paidInTotal': '{{amount}} paid in total',
  'fixedCosts.paidShare': '{{percentage}} paid',
  'fixedCosts.loans': 'Left to pay on loans',
  'fixedCosts.loansPaid': '{{paid}} of {{total}} paid',
  'fixedCosts.month': 'Month',
  'fixedCosts.year': 'Year',
  'fixedCosts.save': 'Save',
  'fixedCosts.delete': 'Delete',
  'fixedCosts.deleteTitle': 'Delete {{name}}?',
  'fixedCosts.deleteDescription': 'This removes it from this device.',
  'fixedCosts.keep': 'Keep',
  'validation.costName': 'Enter a name.',
  'validation.billAmount': 'Enter an amount of 0 or more.',
  'validation.costAmount': 'Enter an amount greater than 0.',
  'validation.lastPayment': 'Choose a month and a year, or leave both empty.',
  'validation.lastPaymentPast': 'Choose this month or later.',
  'validation.firstPaymentAfterLast': 'Choose a month no later than the last payment.',
  'earnings.fixedCosts': 'Fixed costs this month',
  'earnings.fixedCostsShare': '{{percentage}} of this month’s fixed costs covered',
  'bills.add': 'Add bill',
  'bills.addShort': 'Add',
  'bills.data': 'View data',
  'bills.exportCsv': 'Export CSV',
  'bills.chartTitle': 'Bills per month',
  'bills.chartAverage': 'Average {{amount}}',
  'bills.other': 'Other',
  'bills.list': 'Bills',
  'bills.above': '{{percentage}} above average',
  'bills.below': '{{percentage}} below average',
  'bills.noRecent': 'No amounts in the last 12 months',
  'bills.limit': 'You can add up to {{count}} bills.',
  'bills.couldNotSave': 'Bills are available for this visit, but could not be saved.',
  'bills.addTitle': 'Add a bill',
  'bills.edit': 'Edit {{name}}',
  'bills.namePlaceholder': 'Electricity',
  'bills.amountLabel': 'Amount',
  'bills.noAmounts': 'No amounts yet.',
  'bills.deleteDescription': 'This removes the bill and all its amounts from this device.',
  'monthly.breakdown': 'Bills {{bills}} on average · Fixed costs {{fixed}}',
  'bills.previousMonth': 'Previous month',
  'bills.nextMonth': 'Next month',
  'bills.total': 'Total',
  'bills.editTitle': 'Edit bill',
  'bills.chooseMonth': 'Choose a month',
  'bills.monthNoAmounts': '{{month}} · no amounts',
  'bills.missed': 'No amount for {{month}} yet: {{names}}.',
  'bills.enterMissed': 'Enter amounts',
  'earnings.costsWithBills': 'Bills and fixed costs this month',
  'earnings.costsWithBillsShare': '{{percentage}} of this month’s bills and fixed costs covered',
  'form.heading': 'Turn prices into working time',
  'form.incomeLabel': 'Take home income',
  'form.incomeDescription': 'Amount in {{currency}}, after tax.',
  'form.payFrequencyLabel': 'Pay frequency',
  'form.workStartLabel': 'Work starts',
  'form.workEndLabel': 'Work ends',
  'form.workDaysLabel': 'Work days',
  'form.currencyLabel': 'Currency',
  'form.languageLabel': 'Language',
  'form.themeLabel': 'Appearance',
  'form.cancel': 'Cancel',
  'form.start': 'Start calculating',
  'form.save': 'Save',
  'privacy.showIncome': 'Show income',
  'privacy.hideIncome': 'Hide income',
  'validation.income': 'Enter an income greater than 0.',
  'validation.payFrequency': 'Choose how often you are paid.',
  'validation.workStart': 'Choose when work starts.',
  'validation.workEnd': 'Choose an end time different from the start.',
  'validation.workDays': 'Choose at least one work day.',
  'validation.currency': 'Choose a currency.',
  'validation.language': 'Choose a language.',
  'validation.theme': 'Choose an appearance.',
  'settings.title': 'Settings',
  'settings.close': 'Close settings',
  'settings.resetTitle': 'Reset settings?',
  'settings.resetDescription':
    'This removes your income details, fixed costs, and bills from this device.',
  'settings.resetFailure': 'Could not clear saved settings. Nothing was changed.',
  'settings.keep': 'Keep settings',
  'settings.reset': 'Reset',
  'settings.resetSaved': 'Reset saved settings',
  'update.newReady': 'A new version of Affordi is ready.',
  'update.update': 'Update',
  'update.dismiss': 'Dismiss notification',
  'duration.lessThanMinute': 'Less than 1 minute',
  'duration.moreThanWeeks': 'More than {{count}} weeks',
  'duration.and': 'and',
  'duration.ofWork': '{{duration}} of work',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'setup.stepIncome': 'Income',
  'setup.stepSchedule': 'Schedule',
  'setup.continue': 'Continue',
  'setup.back': 'Back',
  'setup.presetStandard': 'Mon–Fri · 9–5',
  'setup.presetEarly': 'Mon–Fri · 8–4',
  'setup.presetFourDay': '4 days · 10h',
  'setup.weeklyHours': '{{hours}}h / week',
  'settings.sectionIncome': 'Income',
  'settings.sectionSchedule': 'Work schedule',
  'settings.sectionPreferences': 'Preferences',
  'calculator.saveAsFixedCost': 'Save as fixed cost',
  'calculator.savedAsFixedCost': 'Saved to Budget',
  'earnings.viewMonthly': 'View monthly costs',
  'monthly.allocation': 'Monthly income breakdown',
  'calculator.swapToTime': 'Hours to money',
  'calculator.swapToPrice': 'Price to time',
  'calculator.modeLabel': 'Calculator mode',
  'calculator.priceLead': 'Enter a price to see how much work time it takes',
  'calculator.timeLead': 'Enter work hours to see what you earn',
  'calculator.timeTitle': 'What is your time worth?',
  'calculator.hoursUnit': 'h',
  'calculator.hoursDescription': 'Hours of work.',
  'calculator.hoursError': 'Enter 0 or more hours.',
  'calculator.clearHours': 'Clear hours',
  'calculator.hourlyRate': '{{rate}} / h',
  'earnings.coveredBy': 'Covered by {{date}}',
  'earnings.coveredOn': 'Covered on {{date}}',
  'monthly.totalYearly': 'Each year',
  'monthly.leftYearly': 'Left each year',
  'monthly.shortYearly': 'Short each year',
  'monthly.periodToggle': 'Overview period',
  'bills.repeatPrevious': 'Use {{amount}} for {{name}}',
  'bills.enteredCount': '{{entered}} of {{total}}',
  'fixedCosts.endedGroup': 'Ended ({{count}})',
  'fixedCosts.chartTitle': 'Fixed costs breakdown',
  'fixedCosts.timelineTitle': 'Upcoming changes',
  'fixedCosts.now': 'Now',
  'fixedCosts.ongoing': 'Ongoing',
  'fixedCosts.ending': 'Ending',
  'fixedCosts.milestoneEnds': 'After {{names}}',
  'fixedCosts.milestoneStarts': 'Starts: {{names}}',
  'currency.switchTitle': 'Switch {{from}} to {{to}}',
  'currency.modeLabel': 'How to handle saved amounts',
  'currency.modeConvert': 'Convert amounts',
  'currency.modeKeep': 'Keep numbers',
  'currency.convertDescription':
    'Recalculate saved income, fixed costs, and bills from {{from}} to {{to}} using your exchange rate.',
  'currency.rateLabel': 'Exchange rate (1 {{from}} in {{to}})',
  'currency.ratePreview': 'Example: {{from}} → {{to}}',
  'currency.convertAction': 'Convert & save',
  'currency.convertFailure': 'Could not save converted data. Nothing was changed.',
  'validation.exchangeRate': 'Enter a valid rate greater than 0.',
};

/** The languages loaded so far. English is always there and stands in for the others. */
const catalogs: Partial<Record<Locale, Catalog>> = { en: english };

const catalogLoaders: Record<Exclude<Locale, 'en'>, () => Promise<{ default: Catalog }>> = {
  de: () => import('./locales/de'),
  fr: () => import('./locales/fr'),
  it: () => import('./locales/it'),
  sr: () => import('./locales/sr'),
};

const localeListeners = new Set<() => void>();
let loadedLocales = 1;

/**
 * Loads a language's copy. Only English is part of the first screen; the others are small
 * files that load before the app first renders in them and are cached for offline use.
 */
export async function loadLocale(locale: Locale): Promise<void> {
  if (locale === 'en' || catalogs[locale] !== undefined) return;
  const { default: catalog } = await catalogLoaders[locale]();
  if (catalogs[locale] !== undefined) return;
  catalogs[locale] = catalog;
  loadedLocales += 1;
  for (const listener of localeListeners) listener();
}

/** Calls back when a language finishes loading, for components that should then re-render. */
export function subscribeToLocales(onChange: () => void): () => void {
  localeListeners.add(onChange);
  return () => localeListeners.delete(onChange);
}

/** How many languages have loaded, which changes whenever another one does. */
export function loadedLocaleCount(): number {
  return loadedLocales;
}
const supportedLocaleSet: ReadonlySet<string> = new Set(supportedLocales);

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && supportedLocaleSet.has(value);
}

function browserLocales(): string[] {
  if (typeof navigator === 'undefined') return [];
  return [...(navigator.languages ?? []), navigator.language].filter(
    (value, index, all): value is string =>
      typeof value === 'string' && all.indexOf(value) === index,
  );
}

/** Resolves a BCP-47 language tag to one of Affordi's supported locales. */
export function detectLocale(input?: string | readonly string[]): Locale {
  const candidates =
    input === undefined ? browserLocales() : typeof input === 'string' ? [input] : input;

  for (const candidate of candidates) {
    const language = candidate.trim().toLowerCase().replace('_', '-').split('-')[0] ?? '';
    if (isLocale(language)) return language;
  }

  return 'en';
}

function interpolate(template: string, values?: Readonly<Record<string, string | number>>): string {
  if (values === undefined) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
}

const numberFormats = new Map<Locale, Intl.NumberFormat>();

function numberFor(locale: Locale, value: number): string {
  if (!Number.isFinite(value)) return String(value);
  let format = numberFormats.get(locale);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale);
    numberFormats.set(locale, format);
  }
  return format.format(value);
}

function serbianUnit(value: number, one: string, few: string, many: string): string {
  const integer = Math.abs(Math.trunc(value));
  const lastTwo = integer % 100;
  if (integer % 10 === 1 && lastTwo !== 11) return one;
  if (integer % 10 >= 2 && integer % 10 <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

const serbianUnitForms: Record<DurationUnit, readonly [string, string, string]> = {
  minute: ['minut', 'minuta', 'minuta'],
  hour: ['sat', 'sata', 'sati'],
  workday: ['dan', 'dana', 'dana'],
  week: ['nedelja', 'nedelje', 'nedelja'],
};

const unitForms: Record<Exclude<Locale, 'sr'>, Record<DurationUnit, readonly [string, string]>> = {
  en: {
    minute: ['minute', 'minutes'],
    hour: ['hour', 'hours'],
    workday: ['day', 'days'],
    week: ['week', 'weeks'],
  },
  de: {
    minute: ['Minute', 'Minuten'],
    hour: ['Stunde', 'Stunden'],
    workday: ['Tag', 'Tage'],
    week: ['Woche', 'Wochen'],
  },
  fr: {
    minute: ['minute', 'minutes'],
    hour: ['heure', 'heures'],
    workday: ['jour', 'jours'],
    week: ['semaine', 'semaines'],
  },
  it: {
    minute: ['minuto', 'minuti'],
    hour: ['ora', 'ore'],
    workday: ['giorno', 'giorni'],
    week: ['settimana', 'settimane'],
  },
};

const pluralRulesByLocale: Record<Exclude<Locale, 'sr'>, Intl.PluralRules> = {
  en: new Intl.PluralRules('en'),
  de: new Intl.PluralRules('de'),
  fr: new Intl.PluralRules('fr'),
  it: new Intl.PluralRules('it'),
};

const payFrequencyForms: Record<Locale, Record<PayFrequency, string>> = {
  en: {
    hourly: 'Hourly',
    weekly: 'Weekly',
    biweekly: 'Every two weeks',
    monthly: 'Monthly',
    yearly: 'Yearly',
  },
  de: {
    hourly: 'Stündlich',
    weekly: 'Wöchentlich',
    biweekly: 'Alle zwei Wochen',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
  },
  fr: {
    hourly: 'Chaque heure',
    weekly: 'Chaque semaine',
    biweekly: 'Toutes les deux semaines',
    monthly: 'Chaque mois',
    yearly: 'Chaque année',
  },
  it: {
    hourly: 'Ogni ora',
    weekly: 'Ogni settimana',
    biweekly: 'Ogni due settimane',
    monthly: 'Ogni mese',
    yearly: 'Ogni anno',
  },
  sr: {
    hourly: 'Po satu',
    weekly: 'Nedeljno',
    biweekly: 'Na svake dve nedelje',
    monthly: 'Mesečno',
    yearly: 'Godišnje',
  },
};

/** Pay periods as they read inside `calculator.payContext` for each locale. */
const payPeriodForms: Record<Locale, Record<PayFrequency, string>> = {
  en: {
    hourly: 'hourly',
    weekly: 'weekly',
    biweekly: 'biweekly',
    monthly: 'monthly',
    yearly: 'yearly',
  },
  de: {
    hourly: 'stündlichen',
    weekly: 'wöchentlichen',
    biweekly: 'zweiwöchentlichen',
    monthly: 'monatlichen',
    yearly: 'jährlichen',
  },
  fr: {
    hourly: 'chaque heure',
    weekly: 'chaque semaine',
    biweekly: 'toutes les deux semaines',
    monthly: 'chaque mois',
    yearly: 'chaque année',
  },
  it: {
    hourly: 'ogni ora',
    weekly: 'ogni settimana',
    biweekly: 'ogni due settimane',
    monthly: 'ogni mese',
    yearly: 'ogni anno',
  },
  sr: {
    hourly: 'po satu',
    weekly: 'nedeljno',
    biweekly: 'na svake dve nedelje',
    monthly: 'mesečno',
    yearly: 'godišnje',
  },
};

/**
 * Short weekday names start every full name, so the visible chip text stays
 * part of the accessible name. Indexes follow `Date.getDay()`, Sunday first.
 */
const weekdayNames: Record<Locale, Record<'short' | 'long', readonly string[]>> = {
  en: {
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  de: {
    short: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    long: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  },
  fr: {
    short: ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'],
    long: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  },
  it: {
    short: ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'],
    long: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
  },
  sr: {
    short: ['ned', 'pon', 'uto', 'sre', 'čet', 'pet', 'sub'],
    long: ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'],
  },
};

/** Intl writes Serbian dates in Cyrillic unless asked for the Latin script Affordi uses. */
function intlLocale(locale: Locale): string {
  return locale === 'sr' ? 'sr-Latn' : locale;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
/** French and Italian write the first of the month as an ordinal. */
const firstDayForms: Partial<Record<Locale, string>> = { fr: '1er', it: '1°' };

/** A day and month, with the year when it is not the current one. */
function dateFor(locale: Locale, date: Date, withYear: boolean): string {
  const key = `${locale}|${withYear}`;
  let format = dateFormats.get(key);
  if (format === undefined) {
    format = new Intl.DateTimeFormat(intlLocale(locale), {
      day: 'numeric',
      month: 'long',
      ...(withYear ? { year: 'numeric' } : {}),
    });
    dateFormats.set(key, format);
  }

  const firstOfMonth = date.getDate() === 1 ? firstDayForms[locale] : undefined;
  return format
    .formatToParts(date)
    .map((part) => (part.type === 'day' && firstOfMonth !== undefined ? firstOfMonth : part.value))
    .join('');
}

const monthFormats = new Map<string, Intl.DateTimeFormat>();

type MonthForm = 'long' | 'long-year' | 'narrow';

/** A month name such as "March", with its year as "March 2049", or as an initial "M". */
function monthFor(locale: Locale, date: Date, form: MonthForm): string {
  const key = `${locale}|${form}`;
  let format = monthFormats.get(key);
  if (format === undefined) {
    format = new Intl.DateTimeFormat(intlLocale(locale), {
      month: form === 'narrow' ? 'narrow' : 'long',
      ...(form === 'long-year' ? { year: 'numeric' } : {}),
    });
    monthFormats.set(key, format);
  }
  return format.format(date);
}

const timeFormats = new Map<Locale, Intl.DateTimeFormat>();

function timeFor(locale: Locale, date: Date): string {
  let format = timeFormats.get(locale);
  if (format === undefined) {
    format = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
    timeFormats.set(locale, format);
  }
  return format.format(date);
}

const listFormats = new Map<Locale, Intl.ListFormat>();

/** Names joined the way the language lists them, such as "Mortgage and Car loan". */
function listFor(locale: Locale, items: readonly string[]): string {
  let format = listFormats.get(locale);
  if (format === undefined) {
    format = new Intl.ListFormat(intlLocale(locale), { type: 'conjunction' });
    listFormats.set(locale, format);
  }
  return format.format(items);
}

const languageNames: Record<Locale, string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  sr: 'Srpski',
};

export interface Translator {
  readonly locale: Locale;
  t(key: TranslationKey, values?: Readonly<Record<string, string | number>>): string;
  payFrequency(frequency: PayFrequency): string;
  payPeriod(frequency: PayFrequency): string;
  language(language: Locale): string;
  theme(theme: ThemePreference): string;
  /** A weekday name for a `Date.getDay()` number, 0 for Sunday. */
  weekday(day: number, form: 'short' | 'long'): string;
  time(date: Date): string;
  date(date: Date, withYear: boolean): string;
  /** The month of a date, alone or with its year. */
  month(date: Date, withYear: boolean): string;
  /** The initial of a month, for chart labels. */
  monthInitial(date: Date): string;
  unit(value: number, unit: DurationUnit): string;
  duration(parts: readonly (DurationPart | string)[]): string;
  lessThanMinute(): string;
  moreThanWeeks(count: number): string;
  ofWork(duration: string): string;
  list(items: readonly string[]): string;
}

/** Creates a small translator without runtime dependencies for components and domain formatters. */
export function createTranslator(requestedLocale?: string): Translator {
  const detected = detectLocale(requestedLocale);
  // Until a language has loaded, everything is in English rather than half translated.
  const locale = catalogs[detected] === undefined ? 'en' : detected;
  const catalog = catalogs[locale] ?? english;

  function t(key: TranslationKey, values?: Readonly<Record<string, string | number>>) {
    return interpolate(catalog[key], values);
  }

  function unit(value: number, durationUnit: DurationUnit): string {
    const amount = numberFor(locale, value);
    if (locale === 'sr') {
      const [one, few, many] = serbianUnitForms[durationUnit];
      return `${amount} ${serbianUnit(value, one, few, many)}`;
    }

    const [singular, plural] = unitForms[locale][durationUnit];
    return `${amount} ${pluralRulesByLocale[locale].select(value) === 'one' ? singular : plural}`;
  }

  return {
    locale,
    t,
    payFrequency: (frequency) => payFrequencyForms[locale][frequency],
    payPeriod: (frequency) => payPeriodForms[locale][frequency],
    language: (language) => languageNames[language],
    theme: (theme) => t(`theme.${theme}`),
    weekday: (day, form) => weekdayNames[locale][form][day] ?? '',
    time: (date) => timeFor(locale, date),
    date: (date, withYear) => dateFor(locale, date, withYear),
    month: (date, withYear) => monthFor(locale, date, withYear ? 'long-year' : 'long'),
    monthInitial: (date) => monthFor(locale, date, 'narrow'),
    unit,
    duration: (parts) =>
      parts
        .map((part) => (typeof part === 'string' ? part : unit(part.value, part.unit)))
        .join(` ${t('duration.and')} `),
    lessThanMinute: () => t('duration.lessThanMinute'),
    moreThanWeeks: (count) => t('duration.moreThanWeeks', { count: numberFor(locale, count) }),
    ofWork: (duration) => t('duration.ofWork', { duration }),
    list: (items) => listFor(locale, items),
  };
}
