import type { QuizQuestion } from '../../lib/ai/schemas';
import type { QuizScore } from '../../lib/storage/types';

/** One question as shown to the student: the right answer shuffled among the wrong ones. */
export interface QuizRound {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

/** Shuffles the right answer among the wrong ones (Fisher-Yates). `random` is injectable for tests. */
export function arrangeRound(
  question: QuizQuestion,
  random: () => number = Math.random,
): QuizRound {
  const choices = [question.answer, ...question.distractors];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j] as string, choices[i] as string];
  }
  return {
    question: question.question,
    choices,
    correctIndex: choices.indexOf(question.answer),
    explanation: question.explanation,
  };
}

/** True when `next` beats the stored best score (or there is none yet). */
export function isNewBest(best: QuizScore | undefined, next: QuizScore): boolean {
  if (!best || best.total === 0) return true;
  return next.correct / next.total > best.correct / best.total;
}

/** Feedback band for a final score: perfect, good (at least 60%) or low. */
export function scoreBand(correct: number, total: number): 'perfect' | 'good' | 'low' {
  if (total > 0 && correct === total) return 'perfect';
  return total > 0 && correct / total >= 0.6 ? 'good' : 'low';
}
