import { Activity, useEffect, useRef, useState, type RefObject } from 'react';
import Settings2 from 'lucide-react/icons/settings-2';

import { restoreBackup } from '../domain/backup';
import { loadBills, mergeBill, saveBills, type Bill } from '../domain/bills';
import { convertAllData } from '../domain/currencyConversion';
import { loadFixedCosts, saveFixedCosts, type FixedCost } from '../domain/fixedCosts';
import {
  createTranslator,
  loadLocale,
  supportedLocales,
  type Locale,
  type Translator,
} from '../domain/i18n';
import { loadSettings, type AffordiSettings } from '../domain/storage';
import { mergeChanges, mergeList, withStorageLock } from '../domain/storageSync';
import type { ThemePreference } from '../domain/theme';
import { Brand } from './Brand';
import { Calculator } from './Calculator';
import { Earnings } from './Earnings';
import { HideAmountsButton } from './HiddenAmount';
import { Monthly } from './Monthly';
import { PageNav } from './PageNav';
import { pageNames, usePage, usePageMotion } from './pages';
import { SettingsDialog } from './SettingsDialog';
import { StorageNotice } from './StorageNotice';

const APP_NAME = 'Affordi';

/** A saved list, such as fixed costs or bills, with whether the last change could be saved. */
function useSavedList<T extends { id: string }>(
  load: () => T[],
  save: (items: readonly T[]) => boolean,
  storedSettings: RefObject<AffordiSettings | null>,
  merge?: (base: T, next: T, latest: T) => T,
) {
  const [items, setItems] = useState<T[]>(load);
  const confirmed = useRef(items);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      const latest = load();
      const base = confirmed.current;
      confirmed.current = latest;
      if (event.key === null || (storedSettings.current !== null && loadSettings() === null)) {
        setItems(latest);
        setSaveFailed(false);
      } else setItems((current) => mergeList(base, current, latest, merge));
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [load, merge, storedSettings]);

  function persist(nextItems: T[]) {
    const base = saveFailed ? confirmed.current : items;
    const hadStoredSettings = storedSettings.current !== null;
    setItems(nextItems);
    return withStorageLock(() => {
      const next =
        hadStoredSettings && loadSettings() === null
          ? []
          : mergeList(base, nextItems, load(), merge);
      const saved = save(next);
      setSaveFailed(!saved);
      if (saved) confirmed.current = next;
      setItems(saved ? next : nextItems);
    });
  }

  function replace(nextItems: T[]) {
    confirmed.current = nextItems;
    setItems(nextItems);
    setSaveFailed(false);
  }

  return { items, persist, replace, saveFailed };
}

interface PageShellProps {
  bills: readonly Bill[];
  fixedCosts: readonly FixedCost[];
  onBillsChange: (bills: Bill[]) => void | Promise<void>;
  onFixedCostsChange: (fixedCosts: FixedCost[]) => void | Promise<void>;
  onHideAmountsChange: (hideAmounts: boolean) => void;
  onOpenSettings: () => void;
  settings: AffordiSettings;
  settingsButtonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The top bar and page navigation around every page. Hidden pages keep their
 * state, so a typed price survives a visit to earnings, and their timers stop.
 */
function PageShell({
  bills,
  fixedCosts,
  onBillsChange,
  onFixedCostsChange,
  onHideAmountsChange,
  onOpenSettings,
  settings,
  settingsButtonRef,
}: PageShellProps) {
  const page = usePage();
  const motion = usePageMotion(page);
  const copy = createTranslator(settings.language);
  const title = page === 'cost' ? APP_NAME : `${copy.t(pageNames[page])} · ${APP_NAME}`;

  // Each page names itself in the tab, the history list, and to screen readers.
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);

  return (
    <div className="page" data-page={page} data-motion={motion ?? undefined}>
      <header className="topbar">
        <Brand />
        <PageNav copy={copy} page={page} />
        <div className="topbar-actions">
          <HideAmountsButton
            copy={copy}
            hidden={settings.hideAmounts}
            onChange={onHideAmountsChange}
          />
          <button
            aria-label={copy.t('calculator.settings')}
            className="pill-button round-button settings-button"
            onClick={onOpenSettings}
            ref={settingsButtonRef}
            title={copy.t('calculator.settings')}
            type="button"
          >
            <Settings2 aria-hidden="true" size={18} strokeWidth={2} />
          </button>
        </div>
      </header>
      <Activity mode={page === 'cost' ? 'visible' : 'hidden'}>
        <Calculator
          bills={bills}
          fixedCosts={fixedCosts}
          onAddFixedCost={(cost) => onFixedCostsChange([...fixedCosts, cost])}
          settings={settings}
        />
      </Activity>
      <Activity mode={page === 'earnings' ? 'visible' : 'hidden'}>
        <Earnings bills={bills} fixedCosts={fixedCosts} settings={settings} />
      </Activity>
      <Activity mode={page === 'monthly' ? 'visible' : 'hidden'}>
        <Monthly
          bills={bills}
          fixedCosts={fixedCosts}
          onBillsChange={onBillsChange}
          onFixedCostsChange={onFixedCostsChange}
          settings={settings}
        />
      </Activity>
    </div>
  );
}

interface WorkspaceSettingsDialog {
  buttonRef: RefObject<HTMLButtonElement | null>;
  onApplyConverted: (nextSettings: AffordiSettings) => void;
  onClose: () => void;
  onLanguagePreview: (language: Locale) => void;
  onOpen: () => void;
  onOpenData: (opener: HTMLElement) => void;
  onReset: () => boolean | Promise<boolean>;
  onSave: (nextSettings: AffordiSettings) => void;
  onThemePreview: (theme: ThemePreference) => void;
  open: boolean;
}

export interface WorkspaceProps {
  copy: Translator;
  language: Locale;
  onPersist: (nextSettings: AffordiSettings) => void;
  settings: AffordiSettings;
  settingsDialog: WorkspaceSettingsDialog;
  storageNotice: boolean;
  storedSettings: RefObject<AffordiSettings | null>;
}

interface CurrencyConversionContext {
  base: AffordiSettings | null;
  bills: ReturnType<typeof useSavedList<Bill>>;
  fixedCosts: ReturnType<typeof useSavedList<FixedCost>>;
  nextSettings: AffordiSettings;
  onApplyConvertedSettings: (settings: AffordiSettings) => void;
  rate: number;
}

function persistCurrencyConversion({
  base,
  bills,
  fixedCosts,
  nextSettings,
  onApplyConvertedSettings,
  rate,
}: CurrencyConversionContext): boolean | Promise<boolean> {
  let ok = false;
  const done = withStorageLock(() => {
    const latestSettings = loadSettings();
    if (base !== null && latestSettings === null) return;
    const targetSettings =
      base === null || latestSettings === null
        ? nextSettings
        : mergeChanges(base, nextSettings, latestSettings);
    const currentCosts = fixedCosts.saveFailed ? fixedCosts.items : loadFixedCosts();
    const currentBills = bills.saveFailed ? bills.items : loadBills();
    const converted = convertAllData(targetSettings, currentCosts, currentBills, rate);
    if (converted === null) return;
    if (!restoreBackup({ version: 1, ...converted })) return;
    ok = true;
    fixedCosts.replace(converted.fixedCosts);
    bills.replace(converted.bills);
    onApplyConvertedSettings(converted.settings);
  });
  return done === undefined ? ok : done.then(() => ok);
}

function useWarmLocales(active: boolean) {
  useEffect(() => {
    if (!active) return;
    for (const locale of supportedLocales) loadLocale(locale).catch(() => undefined);
  }, [active]);
}

/**
 * The post-setup calculator, earnings, monthly workspace, and settings dialog.
 * Loaded on demand so first-visit setup does not parse or evaluate post-setup code.
 */
export function Workspace({
  copy,
  language,
  onPersist,
  settings,
  settingsDialog,
  storageNotice,
  storedSettings,
}: WorkspaceProps) {
  const fixedCosts = useSavedList(loadFixedCosts, saveFixedCosts, storedSettings);
  const bills = useSavedList(loadBills, saveBills, storedSettings, mergeBill);

  // Warm the remaining bundled locales as soon as Settings opens so previewing is instant.
  useWarmLocales(settingsDialog.open);

  const convertCurrency = (nextSettings: AffordiSettings, rate: number) =>
    persistCurrencyConversion({
      base: storedSettings.current,
      bills,
      fixedCosts,
      nextSettings,
      onApplyConvertedSettings: settingsDialog.onApplyConverted,
      rate,
    });

  return (
    <main className="app-shell calculator-shell">
      <PageShell
        bills={bills.items}
        fixedCosts={fixedCosts.items}
        onBillsChange={bills.persist}
        onFixedCostsChange={fixedCosts.persist}
        onHideAmountsChange={(hideAmounts) => onPersist({ ...settings, hideAmounts })}
        onOpenSettings={settingsDialog.onOpen}
        settings={settings}
        settingsButtonRef={settingsDialog.buttonRef}
      />
      <StorageNotice copy={copy} message="storage.couldNotSave" visible={storageNotice} />
      <StorageNotice
        copy={copy}
        message="fixedCosts.couldNotSave"
        visible={fixedCosts.saveFailed}
      />
      <StorageNotice copy={copy} message="bills.couldNotSave" visible={bills.saveFailed} />
      {settingsDialog.open && (
        <SettingsDialog
          language={language}
          onClose={settingsDialog.onClose}
          onConvertCurrency={convertCurrency}
          onLanguagePreview={settingsDialog.onLanguagePreview}
          onOpenData={settingsDialog.onOpenData}
          onReset={settingsDialog.onReset}
          onSave={settingsDialog.onSave}
          onThemePreview={settingsDialog.onThemePreview}
          settings={settings}
        />
      )}
    </main>
  );
}
