import type { Flashcard } from '../../lib/storage/types';

export type ReviewGrade = 'again' | 'good' | 'easy';

const DAY = 24 * 60 * 60 * 1000;

/** Days until the next review once a card reaches a box (index = box number). */
export const BOX_INTERVAL_DAYS = [0, 0, 1, 3, 7, 16] as const;
export const MAX_BOX = 5;

/**
 * Leitner-box scheduling, fully offline:
 * - `again` sends the card back to box 1, due immediately (it comes back in this session);
 * - `good` moves it up one box; `easy` moves it up two.
 * Higher boxes are reviewed less often (1, 3, 7, then 16 days).
 */
export function scheduleReview(card: Flashcard, grade: ReviewGrade, now: number): Flashcard {
  const box = grade === 'again' ? 1 : Math.min(MAX_BOX, card.box + (grade === 'easy' ? 2 : 1));
  return {
    ...card,
    box,
    dueAt: now + BOX_INTERVAL_DAYS[box as 1 | 2 | 3 | 4 | 5] * DAY,
    reviews: card.reviews + 1,
    lastReviewedAt: now,
  };
}

export function isDue(card: Flashcard, now: number): boolean {
  return card.dueAt <= now;
}
