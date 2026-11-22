import { useCallback } from 'react';
import { taskKey, taskStateStore } from '../../app/state';
import { ArrowLeftIcon, NotesIcon, TrashIcon } from '../../components/icons';
import { Button, Panel, Spinner } from '../../components/ui';
import { formatDate, formatNumber, t } from '../../i18n';
import {
  deleteMaterial,
  getMaterial,
  listFlashcards,
  listJobs,
} from '../../lib/storage/repositories';
import { useLiveQuery } from '../../lib/storage/useLiveQuery';
import { useStore } from '../../lib/useStore';
import { FlashcardsSection } from '../flashcards/FlashcardsSection';
import { isDue } from '../flashcards/leitner';
import { SummarySection } from '../summary/SummarySection';

interface MaterialViewProps {
  materialId: string;
  onBack: () => void;
  onReview: () => void;
}

export function MaterialView({ materialId, onBack, onReview }: MaterialViewProps) {
  const material = useLiveQuery(
    useCallback(async () => (await getMaterial(materialId)) ?? null, [materialId]),
  );
  const deck = useLiveQuery(
    useCallback(async () => {
      const cards = await listFlashcards(materialId);
      const now = Date.now();
      return { cards, due: cards.filter((card) => isDue(card, now)).length };
    }, [materialId]),
  );
  const jobs = useLiveQuery(useCallback(() => listJobs(materialId), [materialId]));
  const taskStates = useStore(taskStateStore);

  if (material === undefined) {
    return (
      <div className="text-muted flex justify-center p-10">
        <Spinner />
      </div>
    );
  }
  if (material === null) {
    return (
      <Panel className="space-y-3 p-6">
        <p>{t('material.notFound')}</p>
        <Button onClick={onBack}>{t('material.back')}</Button>
      </Panel>
    );
  }

  const remove = async () => {
    if (!window.confirm(t('material.deleteConfirm'))) return;
    await deleteMaterial(material.id);
    onBack();
  };

  const jobFor = (task: 'summary' | 'flashcards') => jobs?.find((j) => j.task === task);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeftIcon />}
            onClick={onBack}
            className="-ml-3 lg:hidden"
          >
            {t('material.back')}
          </Button>
          <h1 className="text-2xl leading-tight font-semibold text-balance">{material.title}</h1>
          <p className="text-muted text-sm">
            {t('material.added', { date: formatDate(material.createdAt) })} ·{' '}
            {t('new.chars', { count: formatNumber(material.text.length) })}
          </p>
        </div>
        <Button variant="danger" size="sm" icon={<TrashIcon />} onClick={() => void remove()}>
          <span className="hidden sm:inline">{t('material.delete')}</span>
        </Button>
      </div>

      <SummarySection
        material={material}
        state={taskStates[taskKey(material.id, 'summary')]}
        job={jobFor('summary')}
      />
      <FlashcardsSection
        material={material}
        cards={deck?.cards ?? []}
        dueCount={deck?.due ?? 0}
        state={taskStates[taskKey(material.id, 'flashcards')]}
        job={jobFor('flashcards')}
        onReview={onReview}
      />

      <Panel>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            <NotesIcon className="text-brand" /> {t('material.notes')}
            <span className="text-muted ml-auto transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="border-line text-ink/90 border-t px-5 py-4 text-sm leading-relaxed whitespace-pre-wrap">
            {material.text}
          </div>
        </details>
      </Panel>
    </div>
  );
}
