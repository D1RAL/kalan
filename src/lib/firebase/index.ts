import { initializeApp, type FirebaseApp } from 'firebase/app';
import type { AppCheck } from 'firebase/app-check';
import type { RemoteConfig } from 'firebase/remote-config';
import { initAppCheck } from './appCheck';
import type { KalanFirebaseEnv } from './config';
import { initRemoteConfig } from './remoteConfig';

export interface FirebaseServices {
  app: FirebaseApp;
  appCheck: AppCheck | null;
  remoteConfig: RemoteConfig;
}

let services: FirebaseServices | null = null;

/**
 * Boots Firebase in the required order: app → App Check → Remote Config.
 * Idempotent. The AI layer only obtains the app through `getFirebaseServices()`, which
 * guarantees App Check was initialized before `getAI()` is ever called.
 */
export function initFirebase(
  env: KalanFirebaseEnv,
  remoteConfigDefaults: Record<string, string | number | boolean>,
): FirebaseServices {
  if (services) return services;
  const app = initializeApp(env.options);
  const appCheck = initAppCheck(app, env.appCheck);
  const remoteConfig = initRemoteConfig(app, remoteConfigDefaults);
  services = { app, appCheck, remoteConfig };
  return services;
}

/** @throws Error if `initFirebase()` has not run yet. */
export function getFirebaseServices(): FirebaseServices {
  if (!services) throw new Error('initFirebase() must be called before using Firebase services.');
  return services;
}
