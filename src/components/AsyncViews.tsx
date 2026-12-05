import { createElement, useEffect, useSyncExternalStore } from 'react';

import type { Translator } from '../domain/i18n';
import {
  getDataDialog,
  getWorkspace,
  loadDataDialog,
  loadedAsyncViewCount,
  loadWorkspace,
  subscribeToAsyncViews,
} from './asyncViewLoaders';
import { Brand } from './Brand';
import type { WorkspaceProps } from './Workspace';

/** Renders the post-setup workspace once its chunk has loaded, keeping the branded shell until then. */
export function AsyncWorkspace(props: WorkspaceProps) {
  useSyncExternalStore(subscribeToAsyncViews, loadedAsyncViewCount, loadedAsyncViewCount);
  useEffect(() => {
    loadWorkspace().catch(() => undefined);
  }, []);
  const Workspace = getWorkspace();
  if (Workspace === null) {
    return (
      <div className="app-shell setup-shell" role="status" aria-label="Affordi">
        <Brand />
        <div className="loading-indicator" aria-hidden="true" />
      </div>
    );
  }
  return createElement(Workspace, props);
}

/** Renders the on-device backup dialog once its chunk has loaded. */
export function AsyncDataDialog(props: { copy: Translator; onClose: () => void }) {
  useSyncExternalStore(subscribeToAsyncViews, loadedAsyncViewCount, loadedAsyncViewCount);
  useEffect(() => {
    loadDataDialog().catch(() => undefined);
  }, []);
  const DataDialog = getDataDialog();
  return DataDialog === null ? null : createElement(DataDialog, props);
}
