/**
 * Tunable parameters of the AI layer. Defaults live here; production values come from
 * Firebase Remote Config (keys in `REMOTE_CONFIG_KEYS`) so they can change without a redeploy.
 */

/** Size thresholds the Smart Router uses to decide between on-device, chunked and cloud runs. */
export interface RouterThresholds {
  /** Max characters sent to the on-device model in a single prompt. */
  maxLocalInputChars: number;
  /** Target chunk size when long input is split for the on-device model. */
  localChunkChars: number;
  /** Max chunks processed on-device; beyond that, the input needs the cloud. */
  maxLocalChunks: number;
}

/** Everything the AI layer reads from Remote Config. */
export interface AiSettings {
  thresholds: RouterThresholds;
  cloudModel: string;
}

/**
 * Default cloud model. Matches the SDK's own default for hybrid inference
 * (`DEFAULT_HYBRID_IN_CLOUD_MODEL` in firebase/ai v13); set explicitly so it is visible and
 * overridable through Remote Config.
 */
export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

/**
 * Gemini Nano's on-device context is 9,216 tokens (prompt + schema + output). 8,000 characters
 * is roughly 2,000-2,500 tokens in English or French, which leaves ample room for instructions,
 * the response schema and a full set of flashcards while keeping latency low on modest laptops.
 */
export const DEFAULT_ROUTER_THRESHOLDS: Readonly<RouterThresholds> = {
  maxLocalInputChars: 8000,
  localChunkChars: 6000,
  maxLocalChunks: 6,
};

export const DEFAULT_AI_SETTINGS: Readonly<AiSettings> = {
  thresholds: DEFAULT_ROUTER_THRESHOLDS,
  cloudModel: DEFAULT_CLOUD_MODEL,
};

/** Remote Config parameter names (create them in the console to override the defaults). */
export const REMOTE_CONFIG_KEYS = {
  maxLocalInputChars: 'router_max_local_input_chars',
  localChunkChars: 'router_local_chunk_chars',
  maxLocalChunks: 'router_max_local_chunks',
  cloudModel: 'cloud_model',
} as const;

/** In-app defaults handed to Remote Config (used until a fetch succeeds, and offline). */
export const REMOTE_CONFIG_DEFAULTS: Record<string, string | number> = {
  [REMOTE_CONFIG_KEYS.maxLocalInputChars]: DEFAULT_ROUTER_THRESHOLDS.maxLocalInputChars,
  [REMOTE_CONFIG_KEYS.localChunkChars]: DEFAULT_ROUTER_THRESHOLDS.localChunkChars,
  [REMOTE_CONFIG_KEYS.maxLocalChunks]: DEFAULT_ROUTER_THRESHOLDS.maxLocalChunks,
  [REMOTE_CONFIG_KEYS.cloudModel]: DEFAULT_CLOUD_MODEL,
};

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Guards against a bad Remote Config value (typo, zero, negative) breaking routing.
 * Values are clamped to safe ranges; the chunk size never exceeds the single-prompt limit.
 */
export function sanitizeThresholds(raw: Partial<RouterThresholds>): RouterThresholds {
  const d = DEFAULT_ROUTER_THRESHOLDS;
  const maxLocalInputChars = clampInt(
    raw.maxLocalInputChars ?? d.maxLocalInputChars,
    1000,
    30000,
    d.maxLocalInputChars,
  );
  const localChunkChars = clampInt(
    raw.localChunkChars ?? d.localChunkChars,
    500,
    maxLocalInputChars,
    Math.min(d.localChunkChars, maxLocalInputChars),
  );
  const maxLocalChunks = clampInt(raw.maxLocalChunks ?? d.maxLocalChunks, 1, 20, d.maxLocalChunks);
  return { maxLocalInputChars, localChunkChars, maxLocalChunks };
}

/** Builds settings from a key reader (Remote Config in the app, a plain map in tests). */
export function readAiSettings(read: {
  number: (key: string) => number;
  string: (key: string) => string;
}): AiSettings {
  const cloudModel = read.string(REMOTE_CONFIG_KEYS.cloudModel).trim();
  return {
    thresholds: sanitizeThresholds({
      maxLocalInputChars: read.number(REMOTE_CONFIG_KEYS.maxLocalInputChars),
      localChunkChars: read.number(REMOTE_CONFIG_KEYS.localChunkChars),
      maxLocalChunks: read.number(REMOTE_CONFIG_KEYS.maxLocalChunks),
    }),
    cloudModel: /^[a-z0-9.-]+$/i.test(cloudModel) ? cloudModel : DEFAULT_CLOUD_MODEL,
  };
}
