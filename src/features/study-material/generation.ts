import {
  aiSettingsStore,
  connectivityStore,
  onDeviceStore,
  preferencesStore,
  setTaskState,
  taskKey,
  taskStateStore,
} from '../../app/state';
import { probeImageInput } from '../../lib/ai/capabilities';
import {
  explainTask,
  flashcardsTask,
  planLanguage,
  quizTask,
  resultSource,
  runTask,
  studyPlanTask,
  summaryTask,
  transcribeTask,
  type EngineDeps,
  type RoutingContext,
  type TaskRun,
} from '../../lib/ai/engine';
import { classifyAIError } from '../../lib/ai/errors';
import { generate } from '../../lib/ai/hybridClient';
import { courseDigest, type PlanCourse } from '../../lib/ai/prompts';
import { RESPONSE_SCHEMAS, toPlainJsonSchema } from '../../lib/ai/responseSchemas';
import { decideRoute, type RouteReasonCode } from '../../lib/ai/router';
import type { ExplainOutput, TranscribeOutput } from '../../lib/ai/schemas';
import { logRouteDecision } from '../../lib/ai/routerLog';
import { tallyCalls } from '../../lib/ai/savings';
import type { CallRecord, ResultSource } from '../../lib/ai/types';
import { prepareImage } from '../../lib/image/prepareImage';
import {
  addStats,
  enqueueJob,
  getMaterial,
  getPlan,
  listFlashcards,
  listJobs,
  removeJob,
  replaceFlashcards,
  savePlan,
  updateMaterial,
} from '../../lib/storage/repositories';
import type {
  GenerationMeta,
  MaterialTask,
  PlanRequest,
  StudyMaterial,
} from '../../lib/storage/types';
import { planDays } from '../plan/planDates';

/** Snapshot of the live conditions the Smart Router decides on. */
export function currentRoutingContext(overrides: Partial<RoutingContext> = {}): RoutingContext {
  return {
    online: connectivityStore.get(),
    onDevice: onDeviceStore.get().status,
    dataSaver: preferencesStore.get().dataSaver,
    settings: aiSettingsStore.get(),
    ...overrides,
  };
}

/** Wires the engine to the real Firebase AI Logic client and the router log. */
const engineDeps: EngineDeps = {
  generate: (prompt, output, mode, images) =>
    generate(
      prompt,
      {
        mode,
        output,
        languages: onDeviceStore.get().languages,
        cloudModel: aiSettingsStore.get().cloudModel,
      },
      images,
    ),
  log: logRouteDecision,
};

type DoneRun = Extract<TaskRun<unknown>, { status: 'done' }>;

function metaOf(run: DoneRun): GenerationMeta {
  return {
    source: run.source,
    reasonCode: run.decision.reason.code,
    reasonParams: run.decision.reason.params,
    generatedAt: Date.now(),
    durationMs: run.durationMs,
    escalated: run.escalated,
  };
}

async function recordUsage(run: DoneRun): Promise<void> {
  await addStats(tallyCalls(run.calls, (call) => toPlainJsonSchema(RESPONSE_SCHEMAS[call.output])));
}

/**
 * Routes and runs one task for a study material, then persists the outcome:
 * results and generation metadata, a queued job, or an error for the UI.
 *
 * @param options.allowCloud lets the user override Data Saver once ("Run in the cloud now").
 */
export async function runMaterialTask(
  materialId: string,
  task: MaterialTask,
  options: { allowCloud?: boolean } = {},
): Promise<void> {
  const key = taskKey(materialId, task);
  if (taskStateStore.get()[key]?.status === 'running') return;
  setTaskState(key, { status: 'running' });
  try {
    const material = await getMaterial(materialId);
    if (!material) return;
    const context = currentRoutingContext(options.allowCloud ? { dataSaver: false } : {});

    const finish = async (run: TaskRun<unknown>, save: () => Promise<void>) => {
      if (run.status === 'queued') {
        await enqueueJob({ materialId, task, reasonCode: run.decision.reason.code });
        return;
      }
      await save();
      await removeJob(materialId, task);
      await recordUsage(run);
    };

    if (task === 'summary') {
      const run = await runTask(summaryTask, material.text, context, engineDeps);
      await finish(run, async () => {
        if (run.status !== 'done') return;
        const summary = { data: run.data, meta: metaOf(run) };
        await updateMaterial(materialId, (m) => ({ ...m, summary }));
      });
    } else if (task === 'quiz') {
      const run = await runTask(quizTask, material.text, context, engineDeps);
      await finish(run, async () => {
        if (run.status !== 'done') return;
        // A new quiz has new questions: the previous best score no longer applies.
        const quiz = { data: run.data, meta: metaOf(run) };
        await updateMaterial(materialId, (m) => ({ ...m, quiz }));
      });
    } else {
      const run = await runTask(flashcardsTask, material.text, context, engineDeps);
      await finish(run, async () => {
        if (run.status !== 'done') return;
        await replaceFlashcards(materialId, run.data.cards);
        await updateMaterial(materialId, (m) => ({ ...m, flashcardsMeta: metaOf(run) }));
      });
    }
    setTaskState(key, null);
  } catch (error) {
    setTaskState(key, {
      status: 'error',
      code: classifyAIError(error, connectivityStore.get()).code,
    });
    // A failed task is no longer waiting: the error (with "Try again") replaces the queue entry.
    await removeJob(materialId, task).catch(() => undefined);
  } finally {
    if (taskStateStore.get()[key]?.status === 'running') setTaskState(key, null);
  }
}

export type ExplainResult =
  | { status: 'done'; data: ExplainOutput; meta: GenerationMeta }
  | { status: 'queued'; reasonCode: RouteReasonCode };

/**
 * "Explain simply" on a passage of a material. The answer is shown, not stored, so a task that
 * cannot run now is reported to the UI instead of being queued.
 *
 * @throws KalanAIError when the task fails.
 */
export async function explainPassage(
  material: StudyMaterial,
  passage: string,
  options: { allowCloud?: boolean } = {},
): Promise<ExplainResult> {
  const context = currentRoutingContext(options.allowCloud ? { dataSaver: false } : {});
  const task = explainTask({ topic: material.title, materialText: material.text });
  const run = await runTask(task, passage, context, engineDeps);
  if (run.status === 'queued') return { status: 'queued', reasonCode: run.decision.reason.code };
  await recordUsage(run);
  return { status: 'done', data: run.data, meta: metaOf(run) };
}

export type PhotoReadResult =
  | { status: 'done'; title: string; text: string; source: ResultSource }
  | { status: 'unavailable'; reasonCode: RouteReasonCode };

/**
 * Reads photos of notes into text, one photo per model call. Image input is its own Chrome
 * capability, so the router decides on the image probe rather than the text model's status:
 * without on-device image support, photos go to the cloud (or wait for a connection).
 *
 * @throws ImageImportError for an unreadable file, KalanAIError when the model fails.
 */
export async function readPhotos(
  files: readonly Blob[],
  onProgress: (index: number, total: number) => void,
  options: { allowCloud?: boolean } = {},
): Promise<PhotoReadResult> {
  const imageStatus = await probeImageInput(onDeviceStore.get().languages);
  const context = currentRoutingContext({
    onDevice: imageStatus,
    ...(options.allowCloud ? { dataSaver: false } : {}),
  });
  const pages: TranscribeOutput[] = [];
  const calls: CallRecord[] = [];
  for (const [index, file] of files.entries()) {
    onProgress(index + 1, files.length);
    const image = await prepareImage(file);
    const part = files.length > 1 ? { index, total: files.length } : undefined;
    const run = await runTask(transcribeTask(image, part), '', context, engineDeps);
    if (run.status === 'queued') {
      return { status: 'unavailable', reasonCode: run.decision.reason.code };
    }
    await recordUsage(run);
    pages.push(run.data);
    calls.push(...run.calls);
  }
  return {
    status: 'done',
    title: pages.find((page) => page.title)?.title ?? '',
    text: pages
      .map((page) => page.text)
      .filter(Boolean)
      .join('\n\n'),
    source: resultSource(calls),
  };
}

/** UI state key of the study plan in `taskStateStore` (the plan is not tied to one material). */
export const PLAN_TASK_KEY = 'plan:study-plan';

/** What the planner is told about the chosen courses: on-device summaries and progress signals. */
async function planCourses(materialIds: readonly string[], now: number): Promise<PlanCourse[]> {
  const courses: PlanCourse[] = [];
  for (const id of materialIds) {
    const material = await getMaterial(id);
    if (!material) continue;
    const cards = await listFlashcards(id);
    const summary = material.summary?.data;
    courses.push({
      title: material.title,
      summary: summary?.summary,
      keyPoints: summary?.keyPoints,
      // Only for notes without a summary yet: a short excerpt instead of the whole text.
      excerpt: summary ? undefined : material.text.slice(0, 1200),
      quizScore: material.quiz?.best && {
        correct: material.quiz.best.correct,
        total: material.quiz.best.total,
      },
      dueCards: cards.filter((card) => card.dueAt <= now).length,
    });
  }
  return courses;
}

/**
 * Builds a study plan across courses: the cloud-preferred task. The cloud receives the digest of
 * on-device summaries, not the notes. Offline or with Data Saver on, the request is stored as
 * queued and `processQueue` runs it when the cloud becomes allowed.
 */
export async function createStudyPlan(
  request: PlanRequest,
  options: { allowCloud?: boolean } = {},
): Promise<void> {
  if (taskStateStore.get()[PLAN_TASK_KEY]?.status === 'running') return;
  setTaskState(PLAN_TASK_KEY, { status: 'running' });
  try {
    const now = Date.now();
    const courses = await planCourses(request.materialIds, now);
    const digest = courseDigest(courses);
    const { days, startsAt } = planDays(request.examDate, now);
    const base = { id: 'current' as const, request, createdAt: now, startsAt, days };
    const context = currentRoutingContext(options.allowCloud ? { dataSaver: false } : {});
    const task = studyPlanTask({
      days,
      minutesPerDay: request.minutesPerDay,
      language: planLanguage(courses.map((c) => c.summary ?? c.excerpt ?? c.title)),
    });
    const run = await runTask(task, digest, context, engineDeps);
    if (run.status === 'queued') {
      await savePlan({
        ...base,
        status: 'queued',
        digestChars: digest.length,
        reasonCode: run.decision.reason.code,
      });
    } else {
      await savePlan({
        ...base,
        status: 'done',
        digestChars: digest.length,
        data: run.data,
        meta: metaOf(run),
      });
      await recordUsage(run);
    }
    setTaskState(PLAN_TASK_KEY, null);
  } catch (error) {
    setTaskState(PLAN_TASK_KEY, {
      status: 'error',
      code: classifyAIError(error, connectivityStore.get()).code,
    });
  }
}

/** Runs both tasks for new notes, one after the other (one on-device session at a time). */
export async function generateStudySet(materialId: string): Promise<void> {
  await runMaterialTask(materialId, 'summary');
  await runMaterialTask(materialId, 'flashcards');
}

let draining = false;
let drainAgain = false;

/**
 * Re-routes every queued job and runs those that can now run. Called when the connection
 * comes back, Data Saver is turned off or the on-device model becomes available.
 */
export async function processQueue(): Promise<void> {
  if (draining) {
    drainAgain = true;
    return;
  }
  draining = true;
  try {
    do {
      drainAgain = false;
      for (const job of await listJobs()) {
        const material = await getMaterial(job.materialId);
        if (!material) {
          await removeJob(job.materialId, job.task);
          continue;
        }
        const context = currentRoutingContext();
        const decision = decideRoute({
          task: job.task,
          inputChars: material.text.length,
          online: context.online,
          onDevice: context.onDevice,
          dataSaver: context.dataSaver,
          thresholds: context.settings.thresholds,
        });
        if (decision.target !== 'queue') await runMaterialTask(job.materialId, job.task);
      }
      const plan = await getPlan();
      if (plan?.status === 'queued') {
        const context = currentRoutingContext();
        const decision = decideRoute({
          task: 'study-plan',
          inputChars: plan.digestChars,
          online: context.online,
          onDevice: context.onDevice,
          dataSaver: context.dataSaver,
          thresholds: context.settings.thresholds,
        });
        if (decision.target !== 'queue') await createStudyPlan(plan.request);
      }
    } while (drainAgain);
  } finally {
    draining = false;
  }
}
