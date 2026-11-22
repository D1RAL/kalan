/**
 * Shared vocabulary of the AI layer. Kept free of Firebase imports so that the router,
 * prompts and parsers stay pure and unit-testable.
 */

/** Every AI task Kalan knows how to route. See `TASK_PROFILES` for the routing policy of each. */
export type TaskKind = 'summary' | 'flashcards' | 'quiz' | 'explain' | 'study-plan';

/**
 * State of Chrome's on-device model (Gemini Nano via the Prompt API).
 *
 * - `available` / `downloadable` / `downloading` / `unavailable` mirror `LanguageModel.availability()`.
 * - `unsupported`: this browser has no Prompt API at all (not Chrome desktop 139+, or flag disabled).
 * - `unknown`: not probed yet.
 */
export type OnDeviceStatus =
  'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported' | 'unknown';

/** Where a single model call actually ran, as reported by the SDK's `inferenceSource`. */
export type CallSource = 'on-device' | 'cloud';

/** Where a task's result came from. `hybrid` = a multi-call task that used both. */
export type ResultSource = CallSource | 'hybrid';

/** The structured outputs Kalan asks models for. Each maps to a response schema. */
export type OutputKind = 'summary' | 'flashcards';

/** One model call, kept for the router log and for data-savings estimates. */
export interface CallRecord {
  prompt: string;
  output: OutputKind;
  text: string;
  source: CallSource;
  durationMs: number;
}
