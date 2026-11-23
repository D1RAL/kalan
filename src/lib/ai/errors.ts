import { AIError, AIErrorCode } from 'firebase/ai';

/** Error categories the UI knows how to explain and the engine knows how to recover from. */
export type KalanAIErrorCode =
  | 'offline'
  | 'on-device-unavailable'
  | 'input-too-large'
  | 'invalid-output'
  | 'quota-exceeded'
  | 'app-check'
  | 'api-not-enabled'
  | 'access-denied'
  | 'unknown';

export class KalanAIError extends Error {
  readonly code: KalanAIErrorCode;

  constructor(code: KalanAIErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'KalanAIError';
    this.code = code;
  }
}

/** Errors that come from the on-device side and can be retried in the cloud when allowed. */
export function isRecoverableInCloud(error: KalanAIError): boolean {
  return (
    error.code === 'on-device-unavailable' ||
    error.code === 'input-too-large' ||
    error.code === 'invalid-output' ||
    error.code === 'unknown'
  );
}

/** Errors that mean "try again once connected" (the task is queued instead of failing). */
export function isConnectivityError(error: KalanAIError): boolean {
  return error.code === 'offline';
}

function httpStatus(error: AIError): number | undefined {
  return error.customErrorData?.status;
}

/**
 * Maps anything thrown by Firebase AI Logic or Chrome's Prompt API to a `KalanAIError`.
 *
 * Sources handled:
 * - `AIError` from firebase/ai (`fetch-error` with HTTP status, `api-not-enabled`, `unsupported`…)
 * - `DOMException` from the Prompt API (`QuotaExceededError` = input larger than the on-device
 *   context, `NotSupportedError` / `NotAllowedError` = model unusable here)
 * - `TypeError: Failed to fetch` when the network drops.
 */
export function classifyAIError(error: unknown, online: boolean): KalanAIError {
  if (error instanceof KalanAIError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const make = (code: KalanAIErrorCode) => new KalanAIError(code, message, { cause: error });

  if (error instanceof AIError) {
    const status = httpStatus(error);
    if (status === 429 || /quota|resource.?exhausted/i.test(message)) return make('quota-exceeded');
    if (status === 401 || /app.?check/i.test(message)) return make('app-check');
    // Invalid API key, or AI Logic onboarding not finished ("genai config not found").
    if (status === 400 && /api key|genai config/i.test(message)) return make('api-not-enabled');
    if (error.code === AIErrorCode.API_NOT_ENABLED) {
      // The Chrome adapter reuses this code when the local Prompt API is missing.
      return make(
        /local languagemodel/i.test(message) ? 'on-device-unavailable' : 'api-not-enabled',
      );
    }
    if (error.code === AIErrorCode.UNSUPPORTED) return make('on-device-unavailable');
    // Generic 403 (e.g. "Permission denied on the service"): since App Check is enforced for
    // AI Logic in every project, this usually means AI Logic setup or App Check attestation.
    if (status === 403) return make('access-denied');
    if (!online || /failed to fetch|network/i.test(message)) return make('offline');
    return make('unknown');
  }

  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') return make('input-too-large');
    if (error.name === 'NotSupportedError' || error.name === 'NotAllowedError') {
      return make('on-device-unavailable');
    }
    if (error.name === 'NetworkError') return make('offline');
    return make('unknown');
  }

  if (error instanceof TypeError && /failed to fetch|network/i.test(message))
    return make('offline');
  return make(online ? 'unknown' : 'offline');
}
