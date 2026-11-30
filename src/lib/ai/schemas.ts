import { z } from 'zod';

/**
 * Runtime validation of model output. Even with a response schema, a small on-device model can
 * return truncated JSON, empty strings or too many items, so every response goes through zod.
 * Validation is strict on shape and lenient on size: oversized lists are trimmed, not rejected.
 */

const text = z.string().trim().min(1);

export const MAX_KEY_POINTS = 8;
export const MAX_FLASHCARDS = 20;

export const summarySchema = z.object({
  title: text.max(160),
  summary: text,
  keyPoints: z.array(text).min(1),
});
export type SummaryOutput = z.infer<typeof summarySchema>;

export const flashcardSchema = z.object({
  front: text,
  back: text,
});
export type FlashcardOutput = z.infer<typeof flashcardSchema>;

export const flashcardsSchema = z.object({
  cards: z.array(flashcardSchema).min(1),
});
export type FlashcardsOutput = z.infer<typeof flashcardsSchema>;

export const MAX_QUIZ_QUESTIONS = 10;
/** Wrong answers kept per question: with the right answer, at most 4 choices. */
export const MAX_DISTRACTORS = 3;

/**
 * The model writes the right answer and the wrong ones separately; the UI shuffles them.
 * Asking a small model for a list of choices plus the index of the right one is error-prone
 * (0- vs 1-based, index pointing at the wrong choice); this shape cannot be inconsistent.
 */
export const quizQuestionSchema = z.object({
  question: text,
  answer: text,
  distractors: z.array(text).min(1),
  explanation: text,
});
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const quizSchema = z.object({
  questions: z.array(quizQuestionSchema).min(1),
});
export type QuizOutput = z.infer<typeof quizSchema>;

/** Longest passage "Explain simply" accepts: it must fit one on-device pass with room to answer. */
export const MAX_EXPLAIN_CHARS = 1500;

export const explainSchema = z.object({
  explanation: text,
  example: text,
});
export type ExplainOutput = z.infer<typeof explainSchema>;

/**
 * A photo of notes read by the model. `text` may be empty: that is how the model says the photo
 * holds no readable notes, which the UI reports instead of retrying.
 */
export const transcribeSchema = z.object({
  title: z.string().trim().max(160),
  text: z.string().trim(),
});
export type TranscribeOutput = z.infer<typeof transcribeSchema>;

/** Longest plan Kalan asks for: beyond two weeks, a day-by-day plan is too coarse to be useful. */
export const MAX_PLAN_DAYS = 14;
const MAX_TASKS_PER_DAY = 4;
const MAX_PLAN_TIPS = 4;

export const studyPlanSchema = z.object({
  title: text.max(160),
  overview: text,
  days: z.array(z.object({ focus: text, tasks: z.array(text).min(1) })).min(1),
  tips: z.array(text),
});
export type StudyPlanOutput = z.infer<typeof studyPlanSchema>;

/** Caps the plan at the requested number of days, and the tasks and tips at readable sizes. */
export function normalizeStudyPlan(output: StudyPlanOutput, days: number): StudyPlanOutput {
  return {
    ...output,
    days: output.days
      .slice(0, Math.min(days, MAX_PLAN_DAYS))
      .map((day) => ({ ...day, tasks: day.tasks.slice(0, MAX_TASKS_PER_DAY) })),
    tips: output.tips.slice(0, MAX_PLAN_TIPS),
  };
}

const dedupeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Key for short answers: the same words in any order are the same answer ("Glucose and oxygen"
 * = "Oxygen and glucose"), so a reworded right answer is never offered as a wrong one.
 */
const answerKey = (s: string) => dedupeKey(s).split(' ').sort().join(' ');

/** Removes duplicate key points (case/punctuation-insensitive) and caps the list. */
export function normalizeSummary(output: SummaryOutput): SummaryOutput {
  const seen = new Set<string>();
  const keyPoints = output.keyPoints.filter((point) => {
    const key = dedupeKey(point);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...output, keyPoints: keyPoints.slice(0, MAX_KEY_POINTS) };
}

/** Removes duplicate cards (same question) and caps the deck at `max`. */
export function normalizeFlashcards(
  output: FlashcardsOutput,
  max = MAX_FLASHCARDS,
): FlashcardsOutput {
  const seen = new Set<string>();
  const cards = output.cards.filter((card) => {
    const key = dedupeKey(card.front);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { cards: cards.slice(0, max) };
}

/**
 * Removes duplicate questions and, per question, wrong answers that repeat each other or the
 * right answer. A question left with no wrong answer is dropped, and the quiz is capped at `max`.
 */
export function normalizeQuiz(output: QuizOutput, max = MAX_QUIZ_QUESTIONS): QuizOutput {
  const seen = new Set<string>();
  const questions: QuizQuestion[] = [];
  for (const q of output.questions) {
    const key = dedupeKey(q.question);
    if (!key || seen.has(key)) continue;
    const used = new Set([answerKey(q.answer)]);
    const distractors = q.distractors.filter((d) => {
      const dKey = answerKey(d);
      if (!dKey || used.has(dKey)) return false;
      used.add(dKey);
      return true;
    });
    if (distractors.length === 0) continue;
    seen.add(key);
    questions.push({ ...q, distractors: distractors.slice(0, MAX_DISTRACTORS) });
  }
  return { questions: questions.slice(0, max) };
}
