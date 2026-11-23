import { createStore } from '../store';
import type { KalanAIErrorCode } from './errors';
import type { RouteDecision } from './router';
import type { OnDeviceStatus, ResultSource, TaskKind } from './types';

export interface RouterLogOutcome {
  status: 'done' | 'queued' | 'error';
  /** Where the result actually came from (from the SDK's `inferenceSource`). */
  source?: ResultSource;
  calls?: number;
  durationMs?: number;
  /** True when the engine re-ran the task in the cloud after an on-device failure. */
  escalated?: boolean;
  errorCode?: KalanAIErrorCode;
  errorMessage?: string;
  /** Why the on-device attempt failed, when the cloud took over or failed afterwards. */
  localErrorCode?: KalanAIErrorCode;
  localErrorMessage?: string;
}

export interface RouterLogEntry {
  id: string;
  at: number;
  task: TaskKind;
  inputChars: number;
  context: { online: boolean; onDevice: OnDeviceStatus; dataSaver: boolean };
  decision: RouteDecision;
  outcome?: RouterLogOutcome;
}

export type RouterLogStart = Omit<RouterLogEntry, 'id' | 'at' | 'outcome'>;

/** Records a decision and returns a callback that attaches its outcome. */
export type RouterLogger = (entry: RouterLogStart) => (outcome: RouterLogOutcome) => void;

const MAX_ENTRIES = 100;

/** In-memory journal of every routing decision, shown in the "Router log" panel. */
export const routerLogStore = createStore<readonly RouterLogEntry[]>([]);

let sequence = 0;

/**
 * Default logger: keeps the last 100 decisions for the UI and mirrors them to the console,
 * so the routing can also be followed from DevTools during a demo.
 */
export const logRouteDecision: RouterLogger = (start) => {
  const id = `${Date.now().toString(36)}-${(sequence++).toString(36)}`;
  const entry: RouterLogEntry = { ...start, id, at: Date.now() };
  routerLogStore.set((entries) => [entry, ...entries].slice(0, MAX_ENTRIES));
  console.info(
    `[Kalan router] ${start.task} (${start.inputChars} chars) → ${start.decision.target}`,
    { mode: start.decision.mode, reason: start.decision.reason.code, ...start.context },
  );
  return (outcome) => {
    routerLogStore.set((entries) => entries.map((e) => (e.id === id ? { ...e, outcome } : e)));
    console.info(`[Kalan router] ${start.task} ${outcome.status}`, outcome);
  };
};
