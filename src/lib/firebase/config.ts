import type { FirebaseOptions } from 'firebase/app';
import { z } from 'zod';

/** Empty `.env` entries (`KEY=`) mean "not set". */
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());
const required = z.string().trim().min(1);

const envSchema = z.object({
  VITE_FIREBASE_API_KEY: required,
  VITE_FIREBASE_AUTH_DOMAIN: required,
  VITE_FIREBASE_PROJECT_ID: required,
  VITE_FIREBASE_STORAGE_BUCKET: optional,
  VITE_FIREBASE_MESSAGING_SENDER_ID: optional,
  VITE_FIREBASE_APP_ID: required,
  VITE_APPCHECK_PROVIDER: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['recaptcha-enterprise', 'recaptcha-v3']).default('recaptcha-enterprise'),
  ),
  VITE_APPCHECK_SITE_KEY: optional,
  VITE_APPCHECK_DEBUG_TOKEN: optional,
});

export interface AppCheckEnv {
  provider: 'recaptcha-enterprise' | 'recaptcha-v3';
  siteKey: string | undefined;
  debugToken: string | undefined;
}

export interface KalanFirebaseEnv {
  options: FirebaseOptions;
  appCheck: AppCheckEnv;
}

export type EnvResult = { ok: true; env: KalanFirebaseEnv } | { ok: false; missing: string[] };

/**
 * Reads and validates the Firebase configuration from Vite env variables (`.env.local`).
 * Returns the list of missing keys instead of throwing so the app can show a setup screen.
 */
export function loadFirebaseEnv(source: Record<string, unknown> = import.meta.env): EnvResult {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const missing = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    return { ok: false, missing };
  }
  const e = parsed.data;
  return {
    ok: true,
    env: {
      options: {
        apiKey: e.VITE_FIREBASE_API_KEY,
        authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: e.VITE_FIREBASE_PROJECT_ID,
        storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: e.VITE_FIREBASE_APP_ID,
      },
      appCheck: {
        provider: e.VITE_APPCHECK_PROVIDER,
        siteKey: e.VITE_APPCHECK_SITE_KEY,
        debugToken: e.VITE_APPCHECK_DEBUG_TOKEN,
      },
    },
  };
}
