import { Activity, useEffect, useRef, useState, type RefObject } from 'react';
import Settings2 from 'lucide-react/icons/settings-2';

import { loadBills, mergeBill, saveBills, type Bill } from '../domain/bills';
import { loadFixedCosts, saveFixedCosts, type FixedCost } from '../domain/fixedCosts';
import {
  createTranslator,
  loadLocale,
  supportedLocales,
  type Locale,
  type Translator,
} from '../domain/i18n';
import { loadSettings, type AffordiSettings } from '../domain/storage';
import { mergeList, withStorageLock } from '../domain/storageSync';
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

  return { items, persist, saveFailed };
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

export interface WorkspaceProps {
  copy: Translator;
  language: Locale;
  onCloseSettings: () => void;
  onOpenData: (opener: HTMLElement) => void;
  onOpenSettings: () => void;
  onLanguagePreview: (language: Locale) => void;
  onPersist: (nextSettings: AffordiSettings) => void;
  onReset: () => boolean | Promise<boolean>;
  onSaveSettings: (nextSettings: AffordiSettings) => void;
  onThemePreview: (theme: ThemePreference) => void;
  settings: AffordiSettings;
  settingsButtonRef: RefObject<HTMLButtonElement | null>;
  showSettings: boolean;
  storageNotice: boolean;
  storedSettings: RefObject<AffordiSettings | null>;
}

/**
 * The post-setup calculator, earnings, monthly workspace, and settings dialog.
 * Loaded on demand so first-visit setup does not parse or evaluate post-setup code.
 */
export function Workspace({
  copy,
  language,
  onCloseSettings,
  onOpenData,
  onOpenSettings,
  onLanguagePreview,
  onPersist,
  onReset,
  onSaveSettings,
  onThemePreview,
  settings,
  settingsButtonRef,
  showSettings,
  storageNotice,
  storedSettings,
}: WorkspaceProps) {
  const fixedCosts = useSavedList(loadFixedCosts, saveFixedCosts, storedSettings);
  const bills = useSavedList(loadBills, saveBills, storedSettings, mergeBill);

  // Warm the remaining bundled locales as soon as Settings opens so previewing is instant.
  useEffect(() => {
    if (!showSettings) return;
    for (const locale of supportedLocales) loadLocale(locale).catch(() => undefined);
  }, [showSettings]);

  return (
    <main className="app-shell calculator-shell">
      <PageShell
        bills={bills.items}
        fixedCosts={fixedCosts.items}
        onBillsChange={bills.persist}
        onFixedCostsChange={fixedCosts.persist}
        onHideAmountsChange={(hideAmounts) => onPersist({ ...settings, hideAmounts })}
        onOpenSettings={onOpenSettings}
        settings={settings}
        settingsButtonRef={settingsButtonRef}
      />
      <StorageNotice copy={copy} message="storage.couldNotSave" visible={storageNotice} />
      <StorageNotice
        copy={copy}
        message="fixedCosts.couldNotSave"
        visible={fixedCosts.saveFailed}
      />
      <StorageNotice copy={copy} message="bills.couldNotSave" visible={bills.saveFailed} />
      {showSettings && (
        <SettingsDialog
          language={language}
          onClose={onCloseSettings}
          onLanguagePreview={onLanguagePreview}
          onOpenData={onOpenData}
          onReset={onReset}
          onSave={onSaveSettings}
          onThemePreview={onThemePreview}
          settings={settings}
        />
      )}
    </main>
  );
}
