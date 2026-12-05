import type { TranslationKey, Translator } from '../domain/i18n';

interface StorageNoticeProps {
  copy: Translator;
  message: TranslationKey;
  visible: boolean;
}

/** Says when something could not be saved on this device. */
export function StorageNotice({ copy, message, visible }: StorageNoticeProps) {
  if (!visible) return null;
  return (
    <p className="storage-notice" role="status">
      {copy.t(message)}
    </p>
  );
}
