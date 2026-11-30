import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  type AI,
  type GenerativeModel,
  type Part,
} from 'firebase/ai';
import { getFirebaseServices } from '../firebase';
import { hasPromptApi, imageSessionOptions, textSessionOptions } from './capabilities';
import { KalanAIError } from './errors';
import { RESPONSE_SCHEMAS, toPlainJsonSchema } from './responseSchemas';
import type { CallRecord, InlineImage, OutputKind } from './types';

/**
 * Firebase AI Logic hybrid client: the only module that talks to `firebase/ai`.
 *
 * A `GenerativeModel`'s configuration (inference mode, schemas, session options) is fixed for
 * its lifetime, so one instance is created and cached per combination the Smart Router can ask
 * for: inference mode × output schema × on-device languages × cloud model.
 */

export interface ModelSpec {
  mode: InferenceMode;
  output: OutputKind;
  /** On-device session languages (from `probeOnDevice`). */
  languages: readonly string[];
  /** Cloud model name (from Remote Config). */
  cloudModel: string;
  /** The prompt carries images: the on-device session must accept image input. */
  images?: boolean;
}

let ai: AI | null = null;
const models = new Map<string, GenerativeModel>();

function getAIService(): AI {
  if (!ai) {
    // getFirebaseServices() throws unless initFirebase() ran, i.e. App Check is initialized:
    // the AI service binds to App Check when it is created.
    const { app } = getFirebaseServices();
    ai = getAI(app, { backend: new GoogleAIBackend() });
  }
  return ai;
}

/**
 * Returns the cached hybrid model for a spec. Structured output is configured on both sides:
 * `responseSchema` for Gemini in the cloud and `responseConstraint` for Gemini Nano on-device.
 */
export function getHybridModel(spec: ModelSpec): GenerativeModel {
  const key = [
    spec.mode,
    spec.output,
    spec.languages.join('+'),
    spec.cloudModel,
    spec.images ? 'images' : 'text',
  ].join('|');
  const cached = models.get(key);
  if (cached) return cached;

  const responseSchema = RESPONSE_SCHEMAS[spec.output];
  const model = getGenerativeModel(getAIService(), {
    mode: spec.mode,
    inCloudParams: {
      model: spec.cloudModel,
      generationConfig: { responseMimeType: 'application/json', responseSchema },
    },
    onDeviceParams: {
      createOptions: spec.images
        ? imageSessionOptions(spec.languages)
        : textSessionOptions(spec.languages),
      promptOptions: { responseConstraint: toPlainJsonSchema(responseSchema) },
    },
  });
  models.set(key, model);
  return model;
}

/**
 * Sends one single-turn prompt through Firebase AI Logic and reports where it actually ran,
 * using the SDK's `response.inferenceSource` (not the router's expectation).
 *
 * @throws KalanAIError('on-device-unavailable') for `ONLY_ON_DEVICE` without the Prompt API:
 * the SDK would otherwise silently send the request to the cloud.
 */
export async function generate(
  prompt: string,
  spec: ModelSpec,
  images: readonly InlineImage[] = [],
): Promise<CallRecord> {
  if (spec.mode === InferenceMode.ONLY_ON_DEVICE && !hasPromptApi()) {
    throw new KalanAIError(
      'on-device-unavailable',
      'ONLY_ON_DEVICE requested without the Prompt API',
    );
  }
  const started = performance.now();
  // Images first, then the instructions: the model reads the rules last, as in text prompts.
  const request: string | (string | Part)[] =
    images.length > 0
      ? [...images.map((image): Part => ({ type: 'inlineData', inlineData: { ...image } })), prompt]
      : prompt;
  const result = await getHybridModel({ ...spec, images: images.length > 0 }).generateContent(
    request,
  );
  return {
    prompt,
    output: spec.output,
    text: result.response.text(),
    source: result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on-device' : 'cloud',
    durationMs: Math.round(performance.now() - started),
    ...(images.length > 0 && { imageBytes: images.reduce((n, i) => n + i.data.length, 0) }),
  };
}

/**
 * Starts (or attaches to) the Gemini Nano download through the SDK.
 * Must be called from a user gesture (Chrome's user-activation requirement).
 *
 * @param onProgress receives a value between 0 and 1.
 */
export async function initializeOnDeviceModel(
  languages: readonly string[],
  onProgress: (progress: number) => void,
): Promise<void> {
  const model = getGenerativeModel(getAIService(), {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: { createOptions: textSessionOptions(languages) },
  });
  await model.initializeDeviceModel(onProgress);
}
