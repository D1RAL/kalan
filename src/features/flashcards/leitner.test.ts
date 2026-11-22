import { describe, expect, it } from 'vitest';
import type { Flashcard } from '../../lib/storage/types';
import { isDue, MAX_BOX, scheduleReview } from './leitner';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

const card = (box: number): Flashcard => ({
  id: 'c1',
  materialId: 'm1',
  front: 'Q',
  back: 'A',
  createdAt: 0,
  box,
  dueAt: NOW,
  reviews: 3,
});

describe('scheduleReview', () => {
  it('sends a forgotten card back to box 1, due right away', () => {
    const next = scheduleReview(card(4), 'again', NOW);
    expect(next.box).toBe(1);
    expect(isDue(next, NOW)).toBe(true);
  });

  it('moves a known card up one box and schedules it later', () => {
    const next = scheduleReview(card(1), 'good', NOW);
    expect(next.box).toBe(2);
    expect(next.dueAt).toBe(NOW + DAY);
    expect(isDue(next, NOW)).toBe(false);
  });

  it('moves an easy card up two boxes', () => {
    expect(scheduleReview(card(2), 'easy', NOW)).toMatchObject({ box: 4, dueAt: NOW + 7 * DAY });
  });

  it('never goes past the last box', () => {
    expect(scheduleReview(card(MAX_BOX), 'easy', NOW).box).toBe(MAX_BOX);
  });

  it('records the review', () => {
    expect(scheduleReview(card(1), 'good', NOW)).toMatchObject({ reviews: 4, lastReviewedAt: NOW });
  });
});
