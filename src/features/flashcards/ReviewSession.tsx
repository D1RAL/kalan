import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, WifiOffIcon } from '../../components/icons';
import { Button, Panel, Pill, Spinner } from '../../components/ui';
import { plural, t } from '../../i18n';
import { listDueFlashcards, saveFlashcard } from '../../lib/storage/repositories';
import type { Flashcard } from '../../lib/storage/types';
import { scheduleReview, type ReviewGrade } from './leitner';

function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const GRADES: { grade: ReviewGrade; key: string; variant: 'secondary' | 'primary' }[] = [
  { grade: 'again', key: '1', variant: 'secondary' },
  { grade: 'good', key: '2', variant: 'primary' },
  { grade: 'easy', key: '3', variant: 'secondary' },
];

/**
 * Flashcard review session. Runs entirely on local data (IndexedDB + Leitner scheduling),
 * so it works with no connection at all. Keyboard: Space shows the answer, 1/2/3 grade it.
 */
export function ReviewSession({
  materialId,
  onClose,
}: {
  materialId?: string;
  onClose: () => void;
}) {
  const [queue, setQueue] = useState<Flashcard[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);

  useEffect(() => {
    let active = true;
    void listDueFlashcards(Date.now(), materialId).then((cards) => {
      if (active) setQueue(shuffle(cards));
    });
    return () => {
      active = false;
    };
  }, [materialId]);

  const current = queue?.[0];

  const grade = useCallback(
    (value: ReviewGrade) => {
      if (!current) return;
      const next = scheduleReview(current, value, Date.now());
      setReviewed((n) => n + 1);
      setRevealed(false);
      // Forgotten cards come back at the end of the session.
      setQueue((q) => (q ? [...q.slice(1), ...(value === 'again' ? [next] : [])] : q));
      saveFlashcard(next).catch((error: unknown) =>
        console.error('[Kalan] Could not save review', error),
      );
    },
    [current],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!current || event.target instanceof HTMLInputElement) return;
      if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        setRevealed(true);
        return;
      }
      const match = revealed && GRADES.find((g) => g.key === event.key);
      if (match) grade(match.grade);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, revealed, grade]);

  const remaining = queue?.length ?? 0;
  const progress = reviewed + remaining === 0 ? 0 : reviewed / (reviewed + remaining);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon />} onClick={onClose}>
          {t('review.close')}
        </Button>
        <Pill icon={<WifiOffIcon />}>{t('review.offline')}</Pill>
      </div>

      {queue === null ? (
        <div className="text-muted flex justify-center p-10">
          <Spinner />
        </div>
      ) : current ? (
        <>
          <div className="text-muted flex items-center gap-3 text-sm">
            <span className="tabular-nums">
              {t('review.progress', { done: reviewed, total: reviewed + remaining })}
            </span>
            <div className="bg-raised h-1.5 flex-1 overflow-hidden rounded-full">
              <div
                className="bg-brand h-full rounded-full transition-[width]"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
          <Panel className="p-6 sm:p-8">
            <p className="text-muted text-xs font-semibold tracking-wide uppercase">
              {t('review.question')}
            </p>
            <p className="mt-2 text-xl leading-snug font-semibold text-balance">{current.front}</p>
            {revealed && (
              <div className="border-line mt-6 border-t pt-6">
                <p className="text-muted text-xs font-semibold tracking-wide uppercase">
                  {t('review.answer')}
                </p>
                <p className="mt-2 text-lg leading-relaxed">{current.back}</p>
              </div>
            )}
          </Panel>
          {revealed ? (
            <div className="grid grid-cols-3 gap-2">
              {GRADES.map(({ grade: value, key, variant }) => (
                <Button key={value} variant={variant} onClick={() => grade(value)}>
                  {t(`review.${value}`)}
                  <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-70 sm:inline">
                    {key}
                  </kbd>
                </Button>
              ))}
            </div>
          ) : (
            <Button variant="primary" className="w-full" onClick={() => setRevealed(true)}>
              {t('review.show')}
            </Button>
          )}
        </>
      ) : (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="bg-local-soft text-local flex size-12 items-center justify-center rounded-full text-2xl">
            <CheckIcon />
          </span>
          <h2 className="text-lg font-semibold">
            {reviewed > 0 ? t('review.done.title') : t('review.nothing')}
          </h2>
          {reviewed > 0 && (
            <p className="text-muted max-w-sm text-sm">
              {plural(reviewed, 'review.done.body.one', 'review.done.body')}
            </p>
          )}
          <Button variant="primary" onClick={onClose}>
            {t('review.close')}
          </Button>
        </Panel>
      )}
    </div>
  );
}
