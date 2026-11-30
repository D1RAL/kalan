import { InferenceMode } from 'firebase/ai';
import { chunkText } from './chunking';
import type { AiSettings } from './config';
import { classifyAIError, isConnectivityError, isRecoverableInCloud, KalanAIError } from './errors';
import { detectLanguage, type NoteLanguage } from './language';
import {
  explainPrompt,
  flashcardsPrompt,
  mergeSummariesPrompt,
  quizPrompt,
  studyPlanPrompt,
  summaryPrompt,
  transcribePrompt,
} from './prompts';
import { decideRoute, type RouteDecision } from './router';
import type { RouterLogger } from './routerLog';
import {
  explainSchema,
  flashcardsSchema,
  MAX_FLASHCARDS,
  MAX_QUIZ_QUESTIONS,
  normalizeFlashcards,
  normalizeQuiz,
  normalizeStudyPlan,
  normalizeSummary,
  quizSchema,
  studyPlanSchema,
  summarySchema,
  transcribeSchema,
  type ExplainOutput,
  type FlashcardsOutput,
  type QuizOutput,
  type StudyPlanOutput,
  type SummaryOutput,
  type TranscribeOutput,
} from './schemas';
import { generateStructured, type Generate, type StructuredResult } from './structured';
import type {
  CallRecord,
  InlineImage,
  OnDeviceStatus,
  OutputKind,
  ResultSource,
  TaskKind,
} from './types';

/** Live conditions the router decides on. */
export interface RoutingContext {
  online: boolean;
  onDevice: OnDeviceStatus;
  dataSaver: boolean;
  settings: AiSettings;
}

/** Runs one prompt with a given Firebase AI Logic inference mode (see `hybridClient.generate`). */
export type ModeGenerate = (
  prompt: string,
  output: OutputKind,
  mode: InferenceMode,
  images?: readonly InlineImage[],
) => Promise<CallRecord>;

export interface EngineDeps {
  generate: ModeGenerate;
  log?: RouterLogger;
  now?: () => number;
}

export interface ExecutionPlan {
  strategy: RouteDecision['strategy'];
  chunkChars: number;
}

/** A task = how to turn text into validated output, for a given plan. */
export interface TaskDefinition<T> {
  kind: TaskKind;
  run: (text: string, plan: ExecutionPlan, generate: Generate) => Promise<StructuredResult<T>>;
}

export type TaskRun<T> =
  | {
      status: 'done';
      data: T;
      source: ResultSource;
      decision: RouteDecision;
      calls: CallRecord[];
      durationMs: number;
      /** True when an on-device failure was recovered by re-running in the cloud. */
      escalated: boolean;
    }
  | { status: 'queued'; decision: RouteDecision };

/** Summarizes where a multi-call task ran. */
export function resultSource(calls: readonly CallRecord[]): ResultSource {
  const onDevice = calls.some((c) => c.source === 'on-device');
  const cloud = calls.some((c) => c.source === 'cloud');
  if (onDevice && cloud) return 'hybrid';
  return onDevice ? 'on-device' : 'cloud';
}

/** Runs prompts one after another (the on-device model handles one session at a time). */
async function sequential<I, O>(items: readonly I[], fn: (item: I, index: number) => Promise<O>) {
  const out: O[] = [];
  for (const [i, item] of items.entries()) out.push(await fn(item, i));
  return out;
}

/** Summary task. Chunked plans summarize each chunk on-device, then merge the partial summaries. */
export const summaryTask: TaskDefinition<SummaryOutput> = {
  kind: 'summary',
  async run(text, plan, generate) {
    const language = detectLanguage(text);
    const chunks = plan.strategy === 'chunked' ? chunkText(text, plan.chunkChars) : [text];
    if (chunks.length <= 1) {
      const single = await generateStructured(
        generate,
        summaryPrompt(text, { language }),
        'summary',
        summarySchema,
      );
      return { ...single, data: normalizeSummary(single.data) };
    }
    const partials = await sequential(chunks, (chunk, index) =>
      generateStructured(
        generate,
        summaryPrompt(chunk, { part: { index, total: chunks.length }, language }),
        'summary',
        summarySchema,
      ),
    );
    const merged = await generateStructured(
      generate,
      mergeSummariesPrompt(
        partials.map((p) => p.data),
        { language },
      ),
      'summary',
      summarySchema,
    );
    return {
      data: normalizeSummary(merged.data),
      calls: [...partials.flatMap((p) => p.calls), ...merged.calls],
    };
  },
};

/**
 * Flashcard count scaled to the amount of material: ~1 card per 250 characters, 2 to 15.
 * Asking a small model for more cards than the notes support makes it invent filler cards.
 */
export function flashcardCountFor(chars: number): number {
  return Math.min(15, Math.max(2, Math.round(chars / 250)));
}

/** Flashcards task. Chunked plans generate cards per chunk, then dedupe and cap the deck. */
export const flashcardsTask: TaskDefinition<FlashcardsOutput> = {
  kind: 'flashcards',
  async run(text, plan, generate) {
    const language = detectLanguage(text);
    const total = flashcardCountFor(text.length);
    const chunks = plan.strategy === 'chunked' ? chunkText(text, plan.chunkChars) : [text];
    if (chunks.length <= 1) {
      const single = await generateStructured(
        generate,
        flashcardsPrompt(text, total, { language }),
        'flashcards',
        flashcardsSchema,
      );
      return { ...single, data: normalizeFlashcards(single.data, total) };
    }
    const perChunk = Math.max(3, Math.ceil(total / chunks.length));
    const parts = await sequential(chunks, (chunk, index) =>
      generateStructured(
        generate,
        flashcardsPrompt(chunk, perChunk, { part: { index, total: chunks.length }, language }),
        'flashcards',
        flashcardsSchema,
      ),
    );
    return {
      data: normalizeFlashcards(
        { cards: parts.flatMap((p) => p.data.cards) },
        Math.min(MAX_FLASHCARDS, total),
      ),
      calls: parts.flatMap((p) => p.calls),
    };
  },
};

/**
 * Quiz length scaled to the material: ~1 question per 400 characters, 2 to 10. A question needs
 * more material than a flashcard (one right answer and three plausible wrong ones).
 */
export function quizQuestionCountFor(chars: number): number {
  return Math.min(MAX_QUIZ_QUESTIONS, Math.max(2, Math.round(chars / 400)));
}

/** Keeps only usable questions; an answer with none left counts as unusable output. */
function usableQuiz(output: QuizOutput, max: number): QuizOutput {
  const quiz = normalizeQuiz(output, max);
  if (quiz.questions.length === 0) {
    throw new KalanAIError('invalid-output', 'No usable quiz question (no distinct wrong answer)');
  }
  return quiz;
}

/** Quiz task (multiple choice with explanations). Chunked plans write questions per chunk. */
export const quizTask: TaskDefinition<QuizOutput> = {
  kind: 'quiz',
  async run(text, plan, generate) {
    const language = detectLanguage(text);
    const total = quizQuestionCountFor(text.length);
    const chunks = plan.strategy === 'chunked' ? chunkText(text, plan.chunkChars) : [text];
    if (chunks.length <= 1) {
      const single = await generateStructured(
        generate,
        quizPrompt(text, total, { language }),
        'quiz',
        quizSchema,
      );
      return { ...single, data: usableQuiz(single.data, total) };
    }
    const perChunk = Math.max(2, Math.ceil(total / chunks.length));
    const parts = await sequential(chunks, (chunk, index) =>
      generateStructured(
        generate,
        quizPrompt(chunk, perChunk, { part: { index, total: chunks.length }, language }),
        'quiz',
        quizSchema,
      ),
    );
    return {
      data: usableQuiz({ questions: parts.flatMap((p) => p.data.questions) }, total),
      calls: parts.flatMap((p) => p.calls),
    };
  },
};

/**
 * "Explain simply" for one selected passage. Never chunked (the router does not split `explain`
 * and callers cap the passage at `MAX_EXPLAIN_CHARS`). The language is detected on the whole
 * material: a short selection is often too short to detect reliably.
 */
export function explainTask(context: {
  topic?: string;
  materialText?: string;
}): TaskDefinition<ExplainOutput> {
  return {
    kind: 'explain',
    run(text, _plan, generate) {
      const language = detectLanguage(context.materialText ?? text) ?? detectLanguage(text);
      return generateStructured(
        generate,
        explainPrompt(text, { topic: context.topic, language }),
        'explain',
        explainSchema,
      );
    },
  };
}

/**
 * Reads one photo of notes. The task input is the image, not text: `runTask` receives an empty
 * string, so the router sees an input that fits the on-device model.
 */
export function transcribeTask(
  image: InlineImage,
  part?: { index: number; total: number },
): TaskDefinition<TranscribeOutput> {
  return {
    kind: 'transcribe',
    run: (_text, _plan, generate) =>
      generateStructured(generate, transcribePrompt({ part }), 'transcribe', transcribeSchema, [
        image,
      ]),
  };
}

/**
 * Language of a plan across courses: theirs when they all share one, otherwise English (the UI
 * language), rather than whichever language happens to dominate the digest.
 */
export function planLanguage(courseTexts: readonly string[]): NoteLanguage {
  const languages = new Set(courseTexts.map((text) => detectLanguage(text)));
  const [only] = languages;
  return languages.size === 1 && only ? only : 'en';
}

/**
 * Multi-course study plan: the cloud-preferred task. Its input is the course digest (summaries
 * made on the device, plus progress signals), which is what the router measures and what is sent.
 */
export function studyPlanTask(options: {
  days: number;
  minutesPerDay: number;
  /** Plan language, decided by the caller from the courses (see `planLanguage`). */
  language?: NoteLanguage;
}): TaskDefinition<StudyPlanOutput> {
  return {
    kind: 'study-plan',
    async run(digest, _plan, generate) {
      const language = options.language ?? detectLanguage(digest);
      const result = await generateStructured(
        generate,
        studyPlanPrompt(digest, { ...options, language }),
        'study-plan',
        studyPlanSchema,
      );
      return { ...result, data: normalizeStudyPlan(result.data, options.days) };
    },
  };
}

/**
 * Routes and runs one task end to end:
 * 1. asks the Smart Router where to run it (and logs the decision);
 * 2. queues it if it cannot run now;
 * 3. runs it with the chosen inference mode (single pass or on-device map-reduce);
 * 4. if the on-device attempt fails and the cloud is allowed, re-runs it in the cloud
 *    (the SDK does not fall back on errors thrown by the on-device model itself);
 * 5. if the network turns out to be down, queues it instead of failing.
 *
 * @throws KalanAIError for failures that cannot be recovered or queued.
 */
export async function runTask<T>(
  task: TaskDefinition<T>,
  text: string,
  context: RoutingContext,
  deps: EngineDeps,
): Promise<TaskRun<T>> {
  const now = deps.now ?? (() => performance.now());
  const decision = decideRoute({
    task: task.kind,
    inputChars: text.length,
    online: context.online,
    onDevice: context.onDevice,
    dataSaver: context.dataSaver,
    thresholds: context.settings.thresholds,
  });
  const finish = deps.log?.({
    task: task.kind,
    inputChars: text.length,
    context: { online: context.online, onDevice: context.onDevice, dataSaver: context.dataSaver },
    decision,
  });

  if (decision.target === 'queue' || decision.mode === null) {
    finish?.({ status: 'queued' });
    return { status: 'queued', decision };
  }

  const started = now();
  const plan: ExecutionPlan = {
    strategy: decision.strategy,
    chunkChars: context.settings.thresholds.localChunkChars,
  };
  const withMode =
    (mode: InferenceMode): Generate =>
    (prompt, output, images) =>
      deps.generate(prompt, output, mode, images);

  // Keeps the on-device failure visible in the Router log when the cloud takes over (or fails too).
  const localDetails = (localError?: KalanAIError) =>
    localError ? { localErrorCode: localError.code, localErrorMessage: localError.message } : {};

  const done = (result: StructuredResult<T>, localError?: KalanAIError): TaskRun<T> => {
    const escalated = localError !== undefined;
    const run = {
      status: 'done' as const,
      data: result.data,
      source: resultSource(result.calls),
      decision,
      calls: result.calls,
      durationMs: Math.round(now() - started),
      escalated,
    };
    finish?.({
      status: 'done',
      source: run.source,
      calls: run.calls.length,
      durationMs: run.durationMs,
      escalated,
      ...localDetails(localError),
    });
    return run;
  };

  const fail = (error: KalanAIError, localError?: KalanAIError): TaskRun<T> => {
    if (isConnectivityError(error) && decision.target === 'cloud') {
      finish?.({ status: 'queued', errorCode: error.code });
      return {
        status: 'queued',
        decision: {
          ...decision,
          target: 'queue',
          mode: null,
          reason: { code: 'queue-offline', params: {} },
        },
      };
    }
    finish?.({
      status: 'error',
      errorCode: error.code,
      errorMessage: error.message,
      ...localDetails(localError),
    });
    throw error;
  };

  try {
    return done(await task.run(text, plan, withMode(decision.mode)));
  } catch (raw) {
    const error = classifyAIError(raw, context.online);
    if (decision.target === 'on-device') {
      console.warn(`[Kalan] On-device ${task.kind} failed (${error.code}): ${error.message}`);
    }
    const canEscalate =
      decision.target === 'on-device' &&
      decision.cloudFallbackAllowed &&
      isRecoverableInCloud(error);
    if (!canEscalate) return fail(error);
    try {
      const cloudPlan: ExecutionPlan = { ...plan, strategy: 'single' };
      return done(await task.run(text, cloudPlan, withMode(InferenceMode.ONLY_IN_CLOUD)), error);
    } catch (cloudRaw) {
      return fail(classifyAIError(cloudRaw, context.online), error);
    }
  }
}
