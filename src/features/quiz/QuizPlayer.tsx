import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckIcon, WifiOffIcon, XIcon } from '../../components/icons';
import { cx } from '../../components/cx';
import { Button, Pill } from '../../components/ui';
import { t } from '../../i18n';
import type { QuizQuestion } from '../../lib/ai/schemas';
import { updateMaterial } from '../../lib/storage/repositories';
import type { QuizScore } from '../../lib/storage/types';
import { arrangeRound, isNewBest, scoreBand } from './quizLogic';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Circular score gauge with the percentage in the middle. */
function ScoreRing({ ratio, low }: { ratio: number; low: boolean }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative size-20">
      <svg viewBox="0 0 64 64" className="size-20 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="6" className="stroke-raised" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className={cx(
            'transition-[stroke-dashoffset] duration-700',
            low ? 'stroke-warn' : 'stroke-local',
          )}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
        />
      </svg>
      <span
        className={cx(
          'absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums',
          low ? 'text-warn' : 'text-local',
        )}
      >
        {Math.round(ratio * 100)}%
      </span>
    </div>
  );
}

interface QuizPlayerProps {
  materialId: string;
  questions: readonly QuizQuestion[];
  best: QuizScore | undefined;
  onClose: () => void;
}

/**
 * Plays a stored quiz. Everything after generation is local (no AI call), so it works offline.
 * Keyboard: 1-4 or A-D pick an answer, Enter goes to the next question.
 */
export function QuizPlayer({ materialId, questions, best, onClose }: QuizPlayerProps) {
  const [attempt, setAttempt] = useState(0);
  // Choices are reshuffled on every attempt, so a retry is not answered by position.
  const rounds = useMemo(
    () => questions.map((q) => arrangeRound(q)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` triggers the reshuffle
    [questions, attempt],
  );
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [result, setResult] = useState<{ score: QuizScore; newBest: boolean } | null>(null);

  const round = rounds[index];
  const total = rounds.length;
  const isLast = index === total - 1;

  const pick = useCallback(
    (choice: number) => {
      if (!round || picked !== null || choice >= round.choices.length) return;
      setPicked(choice);
      if (choice === round.correctIndex) setCorrect((n) => n + 1);
    },
    [round, picked],
  );

  const next = useCallback(() => {
    if (picked === null) return;
    if (!isLast) {
      setIndex((i) => i + 1);
      setPicked(null);
      return;
    }
    const score: QuizScore = { correct, total, at: Date.now() };
    const newBest = isNewBest(best, score);
    setResult({ score, newBest });
    if (newBest) {
      updateMaterial(materialId, (m) =>
        m.quiz ? { ...m, quiz: { ...m.quiz, best: score } } : m,
      ).catch((error: unknown) => console.error('[Kalan] Could not save quiz score', error));
    }
  }, [picked, isLast, correct, total, best, materialId]);

  const restart = () => {
    setAttempt((n) => n + 1);
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setResult(null);
  };

  useEffect(() => {
    if (result) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = event.key.toUpperCase();
      const byNumber = ['1', '2', '3', '4'].indexOf(key);
      const byLetter = (LETTERS as readonly string[]).indexOf(key);
      const choice = byNumber >= 0 ? byNumber : byLetter;
      if (choice >= 0) pick(choice);
      else if (event.key === 'Enter' && picked !== null) {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick, next, picked, result]);

  if (result) {
    const band = scoreBand(result.score.correct, result.score.total);
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center" aria-live="polite">
        <ScoreRing ratio={result.score.correct / result.score.total} low={band === 'low'} />
        <p className="text-2xl font-semibold tabular-nums">
          {t('quiz.result.title', { correct: result.score.correct, total: result.score.total })}
        </p>
        {result.newBest && <Pill tone="brand">{t('quiz.result.newBest')}</Pill>}
        <p className="text-muted max-w-sm text-sm">{t(`quiz.result.${band}`)}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button variant="primary" onClick={restart}>
            {t('quiz.retry')}
          </Button>
          <Button onClick={onClose}>{t('quiz.close')}</Button>
        </div>
      </div>
    );
  }

  if (!round) return null;
  const answered = picked !== null;
  const gotIt = picked === round.correctIndex;

  return (
    <div className="space-y-4">
      <div className="text-muted flex items-center gap-3 text-sm">
        <span className="tabular-nums">{t('quiz.progress', { index: index + 1, total })}</span>
        <div className="bg-raised h-1.5 flex-1 overflow-hidden rounded-full">
          <div
            className="bg-brand h-full rounded-full transition-[width]"
            style={{ width: `${Math.round(((index + (answered ? 1 : 0)) / total) * 100)}%` }}
          />
        </div>
        <Pill icon={<WifiOffIcon />} className="hidden sm:inline-flex">
          {t('review.offline')}
        </Pill>
      </div>

      <p className="text-lg leading-snug font-semibold text-balance">{round.question}</p>

      <ul className="grid gap-2">
        {round.choices.map((choice, i) => {
          const isCorrect = i === round.correctIndex;
          const isPicked = i === picked;
          return (
            <li key={`${attempt}-${index}-${choice}`}>
              <button
                type="button"
                disabled={answered}
                onClick={() => pick(i)}
                aria-label={t('quiz.choice', { letter: LETTERS[i] ?? '', text: choice })}
                className={cx(
                  'flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm leading-relaxed transition-colors',
                  'focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-2',
                  !answered && 'border-line bg-surface hover:border-brand hover:bg-brand-soft',
                  answered && isCorrect && 'border-local bg-local-soft text-ink',
                  answered && isPicked && !isCorrect && 'border-danger bg-danger-soft text-ink',
                  answered && !isCorrect && !isPicked && 'border-line opacity-60',
                )}
              >
                <span
                  className={cx(
                    'flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold',
                    answered && isCorrect
                      ? 'bg-local text-white'
                      : answered && isPicked
                        ? 'bg-danger text-white'
                        : 'bg-raised text-muted',
                  )}
                >
                  {answered && isCorrect ? (
                    <CheckIcon />
                  ) : answered && isPicked ? (
                    <XIcon />
                  ) : (
                    LETTERS[i]
                  )}
                </span>
                <span className="pt-0.5">{choice}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {answered && (
        <div
          aria-live="polite"
          className={cx(
            'space-y-1 rounded-xl border p-3 text-sm',
            gotIt ? 'border-local/30 bg-local-soft' : 'border-warn/30 bg-warn-soft',
          )}
        >
          <p className={cx('font-semibold', gotIt ? 'text-local' : 'text-warn')}>
            {gotIt ? t('quiz.correct') : t('quiz.wrong')}
          </p>
          <p className="text-ink/90 leading-relaxed">{round.explanation}</p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('quiz.close')}
        </Button>
        <Button variant="primary" disabled={!answered} onClick={next}>
          {isLast ? t('quiz.finish') : t('quiz.next')}
        </Button>
      </div>
    </div>
  );
}
