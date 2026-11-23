import type { TaskState } from '../../app/state';
import { CardsIcon, CheckIcon, RefreshIcon } from '../../components/icons';
import { Button, Panel, Pill } from '../../components/ui';
import { plural, t } from '../../i18n';
import type { Flashcard, QueuedJob, StudyMaterial } from '../../lib/storage/types';
import { runMaterialTask } from '../study-material/generation';
import { GenerationMetaLine, TaskStatus } from '../study-material/TaskStatus';

interface FlashcardsSectionProps {
  material: StudyMaterial;
  cards: readonly Flashcard[];
  dueCount: number;
  state: TaskState | undefined;
  job: QueuedJob | undefined;
  onReview: () => void;
}

export function FlashcardsSection({
  material,
  cards,
  dueCount,
  state,
  job,
  onReview,
}: FlashcardsSectionProps) {
  const running = state?.status === 'running';

  return (
    <Panel aria-labelledby="flashcards-heading">
      <header className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <h2 id="flashcards-heading" className="flex items-center gap-2 font-semibold">
          <CardsIcon className="text-brand" /> {t('task.flashcards')}
          {cards.length > 0 && (
            <span className="text-muted text-sm font-normal">
              {plural(cards.length, 'flashcards.count.one', 'flashcards.count')}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          {cards.length > 0 &&
            (dueCount > 0 ? (
              <Button size="sm" variant="primary" onClick={onReview}>
                {t('flashcards.review', { count: dueCount })}
              </Button>
            ) : (
              <Pill tone="local" icon={<CheckIcon />}>
                {t('flashcards.upToDate')}
              </Pill>
            ))}
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshIcon />}
            disabled={running}
            onClick={() => void runMaterialTask(material.id, 'flashcards')}
          >
            {cards.length > 0 ? t('task.regenerate') : t('task.generate')}
          </Button>
        </div>
      </header>
      <div className="space-y-4 p-5">
        <TaskStatus materialId={material.id} task="flashcards" state={state} job={job} />
        {cards.length > 0 ? (
          <>
            <ol className="grid gap-3 sm:grid-cols-2">
              {cards.map((card) => (
                <li key={card.id} className="border-line bg-raised/50 rounded-xl border p-3">
                  <p className="leading-snug font-medium">{card.front}</p>
                  <p className="text-muted mt-1.5 text-sm leading-relaxed">{card.back}</p>
                  <p className="text-muted/80 mt-2 text-[11px] font-medium tracking-wide uppercase">
                    {t('flashcards.box', { box: card.box })}
                  </p>
                </li>
              ))}
            </ol>
            {material.flashcardsMeta && <GenerationMetaLine meta={material.flashcardsMeta} />}
          </>
        ) : (
          !running &&
          !job &&
          !state && <p className="text-muted text-sm">{t('flashcards.empty')}</p>
        )}
      </div>
    </Panel>
  );
}
