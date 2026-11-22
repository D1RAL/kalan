import type { FirebaseApp } from 'firebase/app';
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import type { AppCheckEnv } from './config';

declare global {
  // Read by the App Check SDK; `true` = generate a debug token and print it in the console.
  var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined;
}

/**
 * Initializes Firebase App Check. Firebase AI Logic enforces App Check, so this MUST run
 * before the first `getAI()` call: the AI service captures the App Check instance when it is
 * created, and requests made without it are rejected.
 *
 * - Production builds attest with reCAPTCHA Enterprise (or v3) using `VITE_APPCHECK_SITE_KEY`.
 * - Development builds (`npm run dev`) use the debug provider. `import.meta.env.DEV` is
 *   statically `false` in production, so the debug branch is removed from the shipped bundle.
 *
 * @returns the App Check instance, or `null` if a production build has no site key
 * (cloud requests will then be rejected; on-device inference keeps working).
 */
export function initAppCheck(app: FirebaseApp, env: AppCheckEnv): AppCheck | null {
  if (import.meta.env.DEV) {
    // Never commit a real token: it only comes from the git-ignored .env.local.
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = env.debugToken ?? true;
    if (!env.siteKey) {
      // In debug mode the provider is never asked for a token; this avoids loading reCAPTCHA
      // with a placeholder key when no site key is configured yet.
      return initializeAppCheck(app, {
        provider: new CustomProvider({
          getToken: () =>
            Promise.reject(new Error('Debug mode: token comes from the debug provider')),
        }),
        isTokenAutoRefreshEnabled: true,
      });
    }
  }

  if (!env.siteKey) {
    console.error(
      '[Kalan] VITE_APPCHECK_SITE_KEY is not set: App Check cannot attest this app, so cloud AI ' +
        'requests will be rejected. On-device inference is unaffected.',
    );
    return null;
  }

  const provider =
    env.provider === 'recaptcha-v3'
      ? new ReCaptchaV3Provider(env.siteKey)
      : new ReCaptchaEnterpriseProvider(env.siteKey);
  return initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
}
