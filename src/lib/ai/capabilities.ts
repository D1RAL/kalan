import type { LanguageModelCreateOptions } from 'firebase/ai';
import type { OnDeviceStatus } from './types';

/** Minimal typing of Chrome's Prompt API entry point (not part of TypeScript's DOM lib). */
interface PromptApi {
  availability(options?: LanguageModelCreateOptions): Promise<string>;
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
