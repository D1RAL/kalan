import type { RouteReasonCode } from '../ai/router';
import type { FlashcardOutput, QuizOutput, StudyPlanOutput, SummaryOutput } from '../ai/schemas';
import type { ResultSource } from '../ai/types';

/** The tasks Kalan can run on a study material and persist. */
export type MaterialTask = 'summary' | 'flashcards' | 'quiz';

/** How and where a result was generated — shown next to every result. */
export interface GenerationMeta {
  source: ResultSource;
  reasonCode: RouteReasonCode;
  reasonParams: Record<string, string | number>;
  generatedAt: number;
  durationMs: number;
  /** Recovered in the cloud after an on-device failure. */
  escalated: boolean;
}

export interface StudyMaterial {
  id: string;
  title: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  summary?: { data: SummaryOutput; meta: GenerationMeta };
  flashcardsMeta?: GenerationMeta;
  /** Stored on the material (no extra store): a quiz is small and always read with it. */
  quiz?: { data: QuizOutput; meta: GenerationMeta; best?: QuizScore };
}

/** What the student asked the planner for. */
export interface PlanRequest {
  materialIds: string[];
  /** Exam day as a local date, `YYYY-MM-DD`. */
  examDate: string;
  minutesPerDay: number;
}

/** The study plan, kept until replaced. A plan that cannot run now is stored as `queued`. */
export interface StudyPlan {
  id: 'current';
  status: 'done' | 'queued';
  request: PlanRequest;
  createdAt: number;
  /** Local midnight of day 1 (ms epoch). */
  startsAt: number;
  days: number;
  /** Characters of course digest sent to the cloud (summaries, not the notes). */
  digestChars: number;
  reasonCode?: RouteReasonCode;
  data?: StudyPlanOutput;
  meta?: GenerationMeta;
}

/** Best result on a material's current quiz (reset when the quiz is regenerated). */
export interface QuizScore {
  correct: number;
  total: number;
  at: number;
}

/** A flashcard with its Leitner-box review state. */
export interface Flashcard extends FlashcardOutput {
  id: string;
  materialId: string;
  createdAt: number;
  /** Leitner box, 1 (new / forgotten) to 5 (well known). */
  box: number;
  /** Next review time (ms epoch). A card is due when `dueAt <= now`. */
  dueAt: number;
  reviews: number;
  lastReviewedAt?: number;
}

/** A task that could not run (offline, Data Saver…) and waits for conditions to change. */
export interface QueuedJob {
  id: string;
  materialId: string;
  task: MaterialTask;
  createdAt: number;
  reasonCode: RouteReasonCode;
}

/** Counters behind the "kept on your device" indicator. */
export interface UsageStats {
  onDeviceRequests: number;
  cloudRequests: number;
  /** Estimated bytes that on-device inference kept off the network. */
  bytesSaved: number;
}
