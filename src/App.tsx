import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import { loadWorkspace } from './components/asyncViewLoaders';
import { AsyncDataDialog, AsyncWorkspace } from './components/AsyncViews';
import { Brand } from './components/Brand';
import { IncomeForm } from './components/IncomeForm';
import { StorageNotice } from './components/StorageNotice';
import { UpdatePrompt } from './components/UpdatePrompt';
import {
  createTranslator,
  detectLocale,
  loadedLocaleCount,
  loadLocale,
  subscribeToLocales,
  type Locale,
} from './domain/i18n';
import {
  clearSettings,
  loadSettings,
  saveSettings,
  SETTINGS_STORAGE_KEY,
  type AffordiSettings,
} from './domain/storage';
import { mergeChanges, withStorageLock } from './domain/storageSync';
import { applyTheme } from './domain/theme';

/**
 * The language the app shows: one being previewed, the saved one, or the browser's. It loads
 * the language's copy, and renders again once one chosen before it loaded arrives.
 */
function useLanguage(preview: Locale | null, saved: Locale | undefined): Locale {
  const language = preview ?? saved ?? detectLocale();
  useSyncExternalStore(subscribeToLocales, loadedLocaleCount, loadedLocaleCount);
  useEffect(() => {
    loadLocale(language).catch(() => undefined);
  }, [language]);
  return language;
}

function shouldRefreshSettings(event: StorageEvent, editing: boolean): boolean {
  if (event.key !== null && event.key !== SETTINGS_STORAGE_KEY) return false;
  return event.key === null || !editing || loadSettings() === null;
}

function rebaseSettings(
  base: AffordiSettings | null,
  next: AffordiSettings,
  latest = loadSettings(),
): AffordiSettings | null {
  if (base !== null && latest === null) return null;
  return base === null || latest === null ? next : mergeChanges(base, next, latest);
}

/** The complete settings transaction, called while holding the cross-tab storage lock. */
function saveRebasedSettings(base: AffordiSettings | null, nextSettings: AffordiSettings) {
  const next = rebaseSettings(base, nextSettings);
  return { next, saved: next !== null && saveSettings(next) };
}

/** Cancel drops form edits while retaining visit-only values and fresh changes from other tabs. */
function loadRebasedSettings(base: AffordiSettings | null, session: AffordiSettings | null) {
  const latest = loadSettings();
  return { latest, current: session === null ? latest : rebaseSettings(base, session, latest) };
}

/** Owns the saved snapshot separately from values retained for this visit after a failed write. */
function useSettingsStorage() {
  const [settings, setSettings] = useState<AffordiSettings | null>(() => loadSettings());
  const storedSettings = useRef(settings);
  const [storageNotice, setStorageNotice] = useState(false);

  function persist(nextSettings: AffordiSettings, onComplete?: () => void) {
    const base = storedSettings.current;
    void withStorageLock(() => {
      const { next, saved } = saveRebasedSettings(base, nextSettings);
      setStorageNotice(next !== null && !saved);
      if (saved || next === null) storedSettings.current = next;
      setSettings(next);
      onComplete?.();
    });
  }

  function reloadForCancel() {
    const { latest, current } = loadRebasedSettings(storedSettings.current, settings);
    setSettings(current);
    storedSettings.current = latest;
  }

  function forgetSettings() {
    setSettings(null);
    storedSettings.current = null;
    setStorageNotice(false);
  }

  function commitSettings(next: AffordiSettings) {
    storedSettings.current = next;
    setSettings(next);
    setStorageNotice(false);
  }

  return {
    settings,
    storedSettings,
    storageNotice,
    setStorageNotice,
    setSettings,
    commitSettings,
    persist,
    reloadForCancel,
    forgetSettings,
  };
}

function useDialogFocus<T extends HTMLElement>() {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<T | null>(null);
  const restoreRef = useRef(false);

  useEffect(() => {
    if (open || !restoreRef.current) return;
    restoreRef.current = false;
    const opener = openerRef.current;
    if (opener?.isConnected === true) opener.focus();
  }, [open]);

  function openFrom(opener?: T) {
    if (opener !== undefined) openerRef.current = opener;
    setOpen(true);
  }

  function closeWithFocus() {
    restoreRef.current = true;
    setOpen(false);
  }

  return { open, setOpen, openerRef, openFrom, closeWithFocus };
}

function useAppState() {
  const {
    settings,
    storedSettings,
    storageNotice,
    setStorageNotice,
    setSettings,
    commitSettings,
    persist,
    reloadForCancel,
    forgetSettings,
  } = useSettingsStorage();
  const dataDialog = useDialogFocus<HTMLElement>();
  const settingsDialog = useDialogFocus<HTMLButtonElement>();
  const [previewLanguage, setPreviewLanguage] = useState<Locale | null>(null);
  const [previewTheme, setPreviewTheme] = useState<AffordiSettings['theme'] | null>(null);
  const language = useLanguage(previewLanguage, settings?.language);
  const theme = previewTheme ?? settings?.theme ?? 'system';
  const copy = createTranslator(language);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    applyTheme(theme);
  }, [language, theme]);

  const {
    open: showSettings,
    setOpen: setShowSettings,
    openerRef: settingsButtonRef,
    closeWithFocus: closeSettingsDialog,
  } = settingsDialog;

  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (!shouldRefreshSettings(event, showSettings)) return;
      const latest = loadSettings();
      storedSettings.current = latest;
      setSettings(latest);
      setShowSettings(false);
      setPreviewLanguage(null);
      setPreviewTheme(null);
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [showSettings, setSettings, setShowSettings, storedSettings]);

  function dismissSettings() {
    setPreviewLanguage(null);
    setPreviewTheme(null);
    closeSettingsDialog();
  }

  function closeSettings() {
    reloadForCancel();
    dismissSettings();
  }

  function saveAndCloseSettings(nextSettings: AffordiSettings) {
    persist(nextSettings, dismissSettings);
  }

  function applyConvertedSettings(nextSettings: AffordiSettings) {
    commitSettings(nextSettings);
    dismissSettings();
  }

  function reset(): boolean | Promise<boolean> {
    let cleared = false;
    const done = withStorageLock(() => {
      if (!clearSettings()) {
        setStorageNotice(true);
        return;
      }
      cleared = true;
      setPreviewLanguage(null);
      setPreviewTheme(null);
      forgetSettings();
      setShowSettings(false);
    });
    return done === undefined ? cleared : done.then(() => cleared);
  }

  return {
    settings,
    storedSettings,
    showSettings,
    showData: dataDialog.open,
    openData: dataDialog.openFrom,
    closeData: dataDialog.closeWithFocus,
    setShowSettings,
    storageNotice,
    setPreviewLanguage,
    setPreviewTheme,
    settingsButtonRef,
    language,
    copy,
    persist,
    closeSettings,
    saveAndCloseSettings,
    applyConvertedSettings,
    reset,
  };
}

export function App() {
  const {
    settings,
    storedSettings,
    showSettings,
    showData,
    openData,
    closeData,
    setShowSettings,
    storageNotice,
    setPreviewLanguage,
    setPreviewTheme,
    settingsButtonRef,
    language,
    copy,
    persist,
    closeSettings,
    saveAndCloseSettings,
    applyConvertedSettings,
    reset,
  } = useAppState();

  return (
    <>
      {settings === null ? (
        <main className="app-shell setup-shell">
          <div className="setup-intro">
            <div className="setup-topbar">
              <Brand />
              <button
                className="pill-button"
                type="button"
                onClick={(event) => openData(event.currentTarget)}
              >
                {copy.t('data.title')}
              </button>
            </div>
            <h1>{copy.t('form.heading')}</h1>
          </div>
          <div className="setup-panel">
            <IncomeForm
              onStepAdvance={() => {
                void loadWorkspace().catch(() => undefined);
              }}
              onSubmit={persist}
            />
            <StorageNotice copy={copy} message="storage.visitOnly" visible={storageNotice} />
          </div>
        </main>
      ) : (
        <AsyncWorkspace
          copy={copy}
          language={language}
          onPersist={persist}
          settings={settings}
          settingsDialog={{
            buttonRef: settingsButtonRef,
            onApplyConverted: applyConvertedSettings,
            onClose: closeSettings,
            onLanguagePreview: setPreviewLanguage,
            onOpen: () => setShowSettings(true),
            onOpenData: openData,
            onReset: reset,
            onSave: saveAndCloseSettings,
            onThemePreview: setPreviewTheme,
            open: showSettings,
          }}
          storageNotice={storageNotice}
          storedSettings={storedSettings}
        />
      )}
      {showData && <AsyncDataDialog copy={copy} onClose={closeData} />}
      <UpdatePrompt language={language} />
    </>
  );
}
