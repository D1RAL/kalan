import type { FirebaseApp } from 'firebase/app';
import {
  ensureInitialized,
  fetchAndActivate,
  getNumber,
  getRemoteConfig,
  getString,
  type RemoteConfig,
} from 'firebase/remote-config';

/**
 * Creates the Remote Config instance with in-app defaults. Values are cached by the SDK in
 * IndexedDB, so the last activated config (or the defaults) is still available offline.
 */
export function initRemoteConfig(
  app: FirebaseApp,
  defaults: Record<string, string | number | boolean>,
): RemoteConfig {
  const remoteConfig = getRemoteConfig(app);
  remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 60 * 60_000;
  remoteConfig.settings.fetchTimeoutMillis = 10_000;
  remoteConfig.defaultConfig = defaults;
  return remoteConfig;
}

/** Loads the last activated config from the SDK's local cache (works offline). */
export async function loadCachedRemoteConfig(remoteConfig: RemoteConfig): Promise<void> {
  try {
    await ensureInitialized(remoteConfig);
  } catch (error) {
    console.warn('[Kalan] Remote Config cache unavailable; using defaults.', error);
  }
}

/**
 * Fetches and activates the latest config. Never throws: offline or on error the app keeps
 * running on cached values or defaults.
 *
 * @returns true if new values were activated.
 */
export async function refreshRemoteConfig(remoteConfig: RemoteConfig): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    return await fetchAndActivate(remoteConfig);
  } catch (error) {
    console.warn('[Kalan] Remote Config fetch failed; using cached or default values.', error);
    return false;
  }
}

/** Typed accessors for the active Remote Config values. */
export function remoteConfigReader(remoteConfig: RemoteConfig) {
  return {
    number: (key: string) => getNumber(remoteConfig, key),
    string: (key: string) => getString(remoteConfig, key),
  };
}
