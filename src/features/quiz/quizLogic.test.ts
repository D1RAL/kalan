import { describe, expect, it } from 'vitest';
import { arrangeRound, isNewBest, scoreBand } from './quizLogic';

const question = {
  question: 'What powers the cell?',
  answer: 'Mitochondria',
  distractors: ['Ribosomes', 'Nucleus', 'Golgi apparatus'],
  explanation: 'Mitochondria produce ATP.',
};

describe('arrangeRound', () => {
  it('keeps every choice and points at the right answer, whatever the shuffle', () => {
    for (const value of [0, 0.3, 0.6, 0.99]) {
      const round = arrangeRound(question, () => value);
      expect([...round.choices].sort()).toEqual([question.answer, ...question.distractors].sort());
      expect(round.choices[round.correctIndex]).toBe('Mitochondria');
    }
  });

  it('does not always put the right answer first', () => {
    expect(arrangeRound(question, () => 0).correctIndex).not.toBe(0);
  });
});

describe('isNewBest', () => {
  it('compares ratios, so scores on quizzes of different lengths stay comparable', () => {
    expect(isNewBest(undefined, { correct: 0, total: 5, at: 1 })).toBe(true);
    expect(isNewBest({ correct: 3, total: 5, at: 1 }, { correct: 4, total: 5, at: 2 })).toBe(true);
    expect(isNewBest({ correct: 3, total: 5, at: 1 }, { correct: 3, total: 5, at: 2 })).toBe(false);
  });
});

describe('scoreBand', () => {
  it('splits results into perfect, good and low', () => {
    expect(scoreBand(5, 5)).toBe('perfect');
    expect(scoreBand(3, 5)).toBe('good');
    expect(scoreBand(2, 5)).toBe('low');
    expect(scoreBand(0, 0)).toBe('low');
  });
});
