import { readAiSettings, REMOTE_CONFIG_DEFAULTS } from '../lib/ai/config';
import { initFirebase } from '../lib/firebase';
import { loadFirebaseEnv } from '../lib/firebase/config';
import {
  loadCachedRemoteConfig,
  refreshRemoteConfig,
  remoteConfigReader,
} from '../lib/firebase/remoteConfig';
import { processQueue } from '../features/study-material/generation';
import { refreshOnDevice } from './onDevice';
import { aiSettingsStore, connectivityStore, onDeviceStore, preferencesStore } from './state';

export type BootResult = { ok: true } | { ok: false; missing: string[] };

let booted = false;

/**
 * Starts the app runtime once:
 * - initializes Firebase (app → App Check → Remote Config) from `.env.local`;
 * - applies cached Remote Config immediately, then refreshes it in the background;
 * - probes the on-device model and tracks connectivity;
 * - re-runs queued tasks whenever what blocked them changes.
 */
export function boot(): BootResult {
  const env = loadFirebaseEnv();
  if (!env.ok) return env;
  if (booted) return { ok: true };
  booted = true;

  const { remoteConfig } = initFirebase(env.env, REMOTE_CONFIG_DEFAULTS);
  const applyRemoteConfig = () =>
    aiSettingsStore.set(readAiSettings(remoteConfigReader(remoteConfig)));
  const refreshConfig = async () => {
    if (await refreshRemoteConfig(remoteConfig)) applyRemoteConfig();
  };
  void loadCachedRemoteConfig(remoteConfig).then(applyRemoteConfig).then(refreshConfig);

  window.addEventListener('online', () => {
    connectivityStore.set(true);
    void refreshConfig();
  });
  window.addEventListener('offline', () => connectivityStore.set(false));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshOnDevice();
  });

  // Queued tasks are re-routed when the connection returns, Data Saver is turned off,
  // or the on-device model becomes available.
  connectivityStore.subscribe(() => {
    if (connectivityStore.get()) void processQueue();
  });
  let dataSaver = preferencesStore.get().dataSaver;
  preferencesStore.subscribe(() => {
    const next = preferencesStore.get().dataSaver;
    if (dataSaver && !next) void processQueue();
    dataSaver = next;
  });
  let status = onDeviceStore.get().status;
  onDeviceStore.subscribe(() => {
    const next = onDeviceStore.get().status;
    if (next === 'available' && status !== 'available') void processQueue();
    status = next;
  });

  void refreshOnDevice().then(processQueue);
  return { ok: true };
}
