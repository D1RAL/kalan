import type { TaskKind } from './types';

/** Routing policy for one task kind. */
export interface TaskProfile {
  /**
   * Where the task should run when everything is available.
   * `on-device` tasks are short, self-contained transformations a small model handles well.
   * `cloud` tasks need long context or multi-step reasoning across a whole course.
   */
  preference: 'on-device' | 'cloud';
  /**
   * Whether a long input can be split into chunks, processed one by one on-device,
   * then merged (map-reduce). This is what keeps long notes usable offline.
   */
  chunkable: boolean;
}

/**
 * The routing policy table. Changing a row here changes how the Smart Router treats a task;
 * the router itself contains no task-specific branches.
 */
export const TASK_PROFILES: Readonly<Record<TaskKind, TaskProfile>> = {
  summary: { preference: 'on-device', chunkable: true },
  flashcards: { preference: 'on-device', chunkable: true },
  quiz: { preference: 'on-device', chunkable: true },
  explain: { preference: 'on-device', chunkable: false },
  'study-plan': { preference: 'cloud', chunkable: false },
  // Reading a photo of notes: Gemini Nano accepts images, and the photo is the heaviest upload.
  transcribe: { preference: 'on-device', chunkable: false },
};
