import type { LanguageModelCreateOptions } from 'firebase/ai';
import type { OnDeviceStatus } from './types';

/** Minimal typing of Chrome's Prompt API entry point (not part of TypeScript's DOM lib). */
interface PromptApi {
  availability(options?: LanguageModelCreateOptions): Promise<string>;
  create(options?: LanguageModelCreateOptions): Promise<unknown>;
}

export interface OnDeviceCapability {
  status: OnDeviceStatus;
  /** Languages the on-device session is configured for (passed to the SDK's `createOptions`). */
  languages: string[];
}

/**
 * Language sets tried in order. Kalan's users write notes in French as often as in English,
 * and Gemini Nano supports both; older Chrome builds only accept English, hence the fallback.
 */
const LANGUAGE_SETS: readonly (readonly string[])[] = [['en', 'fr'], ['en']];

const KNOWN_STATUSES = new Set<OnDeviceStatus>([
  'available',
  'downloadable',
  'downloading',
  'unavailable',
]);

function promptApi(): PromptApi | undefined {
  return (globalThis as { LanguageModel?: PromptApi }).LanguageModel;
}

/** True when the browser exposes Chrome's Prompt API (`LanguageModel`). */
export function hasPromptApi(): boolean {
  return promptApi() !== undefined;
}

/**
 * On-device session options: text in, text out, in the given languages.
 * Overrides the SDK defaults (English text + image input), since Kalan never sends images to
 * the on-device model; this also keeps availability checks independent of multimodal support.
 */
export function textSessionOptions(languages: readonly string[]): LanguageModelCreateOptions {
  return {
    expectedInputs: [{ type: 'text', languages: [...languages] }],
    expectedOutputs: [{ type: 'text', languages: [...languages] }],
  };
}

/**
 * On-device session options for reading photos: text and image in, text out. Image input is a
 * separate Chrome capability (the `prompt-api-multimodal-input` flag), so it is probed separately.
 */
export function imageSessionOptions(languages: readonly string[]): LanguageModelCreateOptions {
  return {
    expectedInputs: [{ type: 'text', languages: [...languages] }, { type: 'image' }],
    expectedOutputs: [{ type: 'text', languages: [...languages] }],
  };
}

/** Whether Gemini Nano can read images here (same statuses as `probeOnDevice`). */
export async function probeImageInput(languages: readonly string[]): Promise<OnDeviceStatus> {
  const api = promptApi();
  if (!api) return 'unsupported';
  try {
    const status = (await api.availability(imageSessionOptions(languages))) as OnDeviceStatus;
    return KNOWN_STATUSES.has(status) ? status : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * Probes Gemini Nano availability with the exact options the SDK will use.
 *
 * Firebase AI Logic has no public availability method: internally it calls
 * `LanguageModel.availability(createOptions)` before each request. Calling the same Chrome API
 * here, with the same options, tells the router what the SDK will see.
 */
export async function probeOnDevice(): Promise<OnDeviceCapability> {
  const api = promptApi();
  if (!api) return { status: 'unsupported', languages: ['en'] };
  for (const languages of LANGUAGE_SETS) {
    try {
      const status = (await api.availability(textSessionOptions(languages))) as OnDeviceStatus;
      if (status !== 'unavailable' && KNOWN_STATUSES.has(status)) {
        return { status, languages: [...languages] };
      }
    } catch {
      // Unsupported option combination on this Chrome version: try the next language set.
    }
  }
  return { status: 'unavailable', languages: ['en'] };
}

let warmSession: Promise<unknown> | null = null;

/**
 * Loads Gemini Nano into memory before the first request, so the student's first summary does
 * not pay the model's cold start (first on-device call observed at ~54 s, the next at ~7 s, on a
 * laptop RTX 3060).
 *
 * Chrome unloads the model when no session is alive; the SDK creates a session per request, so
 * Kalan keeps one idle session open for the lifetime of the page. Inference itself still goes
 * through Firebase AI Logic. Only call when `availability()` is `available` (no download, so no
 * user activation needed).
 *
 * @returns the time the warm-up took in ms, or null if it was already done or impossible.
 */
export async function warmUpOnDevice(languages: readonly string[]): Promise<number | null> {
  const api = promptApi();
  if (!api || warmSession) return null;
  const started = performance.now();
  warmSession = api.create(textSessionOptions(languages));
  try {
    await warmSession;
    return Math.round(performance.now() - started);
  } catch (error) {
    warmSession = null;
    throw error;
  }
}
