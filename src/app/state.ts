import { DEFAULT_AI_SETTINGS, type AiSettings } from '../lib/ai/config';
import type { KalanAIErrorCode } from '../lib/ai/errors';
import type { OnDeviceStatus } from '../lib/ai/types';
import { createStore } from '../lib/store';
import type { MaterialTask } from '../lib/storage/types';

/** Live app state shared by the AI orchestration and the UI. */

export const connectivityStore = createStore<boolean>(navigator.onLine);

export interface OnDeviceState {
  status: OnDeviceStatus;
  /** Languages the on-device session is configured for. */
  languages: string[];
  /** Download progress 0..1 while Kalan tracks a download, otherwise null. */
  progress: number | null;
  /** True while Gemini Nano is being loaded into memory (warm-up). */
  warmingUp: boolean;
  error: string | null;
}

export const onDeviceStore = createStore<OnDeviceState>({
  status: 'unknown',
  languages: ['en'],
  progress: null,
  warmingUp: false,
  error: null,
});

/** Remote Config-backed AI settings (router thresholds, cloud model). */
export const aiSettingsStore = createStore<AiSettings>(DEFAULT_AI_SETTINGS);

// ---- User preferences (per device, so localStorage is the right place) --------------------

export interface Preferences {
  dataSaver: boolean;
}

const PREFS_KEY = 'kalan:preferences';

function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Preferences>) : {};
    return { dataSaver: parsed.dataSaver === true };
  } catch {
    return { dataSaver: false };
  }
}

export const preferencesStore = createStore<Preferences>(loadPreferences());

preferencesStore.subscribe(() => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(preferencesStore.get()));
  } catch {
    // Storage blocked (private mode, policy): the preference just won't persist.
  }
});

// ---- Per-task UI state --------------------------------------------------------------------

export type TaskState = { status: 'running' } | { status: 'error'; code: KalanAIErrorCode };

export const taskKey = (materialId: string, task: MaterialTask) => `${materialId}:${task}`;

/** Running tasks and last errors, keyed by `taskKey`. Queued tasks live in IndexedDB. */
export const taskStateStore = createStore<Readonly<Record<string, TaskState>>>({});

export function setTaskState(key: string, state: TaskState | null): void {
  taskStateStore.set((current) => {
    const next = { ...current };
    if (state) next[key] = state;
    else delete next[key];
    return next;
  });
}
