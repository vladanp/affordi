import { useRef, useState } from 'react';
import Download from 'lucide-react/icons/download';
import Upload from 'lucide-react/icons/upload';
import { createBackup, parseBackup, restoreBackup, type Backup } from '../domain/backup';
import type { Translator } from '../domain/i18n';
import { loadSettings } from '../domain/storage';
import { withStorageLock } from '../domain/storageSync';
import { downloadTextFile, localDateStamp } from './downloadFile';
import { SheetDialog } from './SheetDialog';

function download() {
  const backup = createBackup();
  if (backup === null) return;
  downloadTextFile(
    JSON.stringify(backup, null, 2),
    `affordi-${localDateStamp()}.json`,
    'application/json',
  );
}

export function DataDialog({ copy, onClose }: { copy: Translator; onClose: () => void }) {
  const [pending, setPending] = useState<Backup | null>(null);
  const [error, setError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const available = loadSettings() !== null;

  async function readFile(file: File | undefined) {
    setError(false);
    if (file === undefined) return;
    if (file.size > 2_000_000) {
      setError(true);
      return;
    }
    try {
      const backup = parseBackup(await file.text());
      if (backup === null) setError(true);
      else setPending(backup);
    } catch {
      setError(true);
    }
  }

  function replace() {
    if (pending === null) return;
    void withStorageLock(() => {
      if (!restoreBackup(pending)) {
        setError(true);
        return;
      }
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      onClose();
    });
  }

  return (
    <SheetDialog
      closeLabel={copy.t('fixedCosts.close')}
      title={copy.t(pending === null ? 'data.title' : 'data.replaceTitle')}
      onClose={onClose}
      onBack={pending === null ? null : () => setPending(null)}
    >
      {pending === null ? (
        <div className="data-view">
          <p className="reset-copy">{copy.t('data.privacy')}</p>
          <div className="form-actions">
            <button
              type="button"
              className="button button-quiet button-with-icon"
              disabled={!available}
              onClick={download}
            >
              <Download aria-hidden="true" size={17} strokeWidth={2} />
              {copy.t('data.export')}
            </button>
            <button
              type="button"
              className="button button-primary button-with-icon"
              onClick={() => fileRef.current?.click()}
            >
              <Upload aria-hidden="true" size={17} strokeWidth={2} />
              {copy.t('data.import')}
            </button>
          </div>
          <input
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            ref={fileRef}
            aria-label={copy.t('data.import')}
            onChange={(event) => {
              void readFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </div>
      ) : (
        <div className="reset-view">
          <p className="reset-copy">
            {copy.t('data.replaceDescription', {
              bills: pending.bills.length,
              costs: pending.fixedCosts.length,
            })}
          </p>
          <div className="form-actions">
            <button type="button" className="button button-quiet" onClick={() => setPending(null)}>
              {copy.t('form.cancel')}
            </button>
            <button type="button" className="button button-danger" onClick={replace}>
              {copy.t('data.replace')}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="status" className="field-error">
          {copy.t('data.failure')}
        </p>
      )}
    </SheetDialog>
  );
}
