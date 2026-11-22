import type { RouteReasonCode } from '../ai/router';
import type { FlashcardOutput, SummaryOutput } from '../ai/schemas';
import type { ResultSource } from '../ai/types';

/** The tasks Kalan can run on a study material and persist. */
export type MaterialTask = 'summary' | 'flashcards';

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
