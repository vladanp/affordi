import type { ComponentType } from 'react';

import type { Translator } from '../domain/i18n';
import type { WorkspaceProps } from './Workspace';

type WorkspaceComponent = ComponentType<WorkspaceProps>;
type DataDialogComponent = ComponentType<{ copy: Translator; onClose: () => void }>;

let loadedWorkspace: WorkspaceComponent | null = null;
let loadedDataDialog: DataDialogComponent | null = null;
let workspacePromise: Promise<WorkspaceComponent> | null = null;
let dataDialogPromise: Promise<DataDialogComponent> | null = null;
let loadedCount = 0;

const listeners = new Set<() => void>();

function notify() {
  loadedCount += 1;
  for (const listener of listeners) listener();
}

/** Subscribes to async view chunk load transitions. */
export function subscribeToAsyncViews(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Returns a monotonically increasing snapshot version for loaded async views. */
export function loadedAsyncViewCount(): number {
  return loadedCount;
}

/** Returns the loaded post-setup workspace component, if already loaded. */
export function getWorkspace(): WorkspaceComponent | null {
  return loadedWorkspace;
}

/** Returns the loaded on-device data dialog component, if already loaded. */
export function getDataDialog(): DataDialogComponent | null {
  return loadedDataDialog;
}

/** Loads the post-setup workspace chunk once and notifies subscribers when ready. */
export function loadWorkspace(): Promise<WorkspaceComponent> {
  if (loadedWorkspace !== null) return Promise.resolve(loadedWorkspace);
  workspacePromise ??= import('./Workspace')
    .then(({ Workspace }) => {
      if (loadedWorkspace === null) {
        loadedWorkspace = Workspace;
        notify();
      }
      return loadedWorkspace;
    })
    .catch((error: unknown) => {
      workspacePromise = null;
      throw error;
    });
  return workspacePromise;
}

/** Loads the on-device backup/privacy dialog chunk once and notifies subscribers when ready. */
export function loadDataDialog(): Promise<DataDialogComponent> {
  if (loadedDataDialog !== null) return Promise.resolve(loadedDataDialog);
  dataDialogPromise ??= import('./DataDialog')
    .then(({ DataDialog }) => {
      if (loadedDataDialog === null) {
        loadedDataDialog = DataDialog;
        notify();
      }
      return loadedDataDialog;
    })
    .catch((error: unknown) => {
      dataDialogPromise = null;
      throw error;
    });
  return dataDialogPromise;
}
