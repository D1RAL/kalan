import {
  aiSettingsStore,
  connectivityStore,
  onDeviceStore,
  preferencesStore,
  setTaskState,
  taskKey,
  taskStateStore,
} from '../../app/state';
import {
  flashcardsTask,
  runTask,
  summaryTask,
  type EngineDeps,
  type RoutingContext,
  type TaskRun,
} from '../../lib/ai/engine';
import { classifyAIError } from '../../lib/ai/errors';
import { generate } from '../../lib/ai/hybridClient';
import { RESPONSE_SCHEMAS, toPlainJsonSchema } from '../../lib/ai/responseSchemas';
import { decideRoute } from '../../lib/ai/router';
import { logRouteDecision } from '../../lib/ai/routerLog';
import { tallyCalls } from '../../lib/ai/savings';
import {
  addStats,
  enqueueJob,
  getMaterial,
  listJobs,
  removeJob,
  replaceFlashcards,
  updateMaterial,
} from '../../lib/storage/repositories';
import type { GenerationMeta, MaterialTask } from '../../lib/storage/types';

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
  generate: (prompt, output, mode) =>
    generate(prompt, {
      mode,
      output,
      languages: onDeviceStore.get().languages,
      cloudModel: aiSettingsStore.get().cloudModel,
    }),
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
    } while (drainAgain);
  } finally {
    draining = false;
  }
}
