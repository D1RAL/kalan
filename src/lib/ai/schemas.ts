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

const dedupeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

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
