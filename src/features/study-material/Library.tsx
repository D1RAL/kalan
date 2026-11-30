import { useCallback } from 'react';
import { cx } from '../../components/cx';
import { CalendarIcon, ClockIcon, PlusIcon } from '../../components/icons';
import { Button } from '../../components/ui';
import { plural, t } from '../../i18n';
import { flashcardCounts, listJobs, listMaterials } from '../../lib/storage/repositories';
import { useLiveQuery } from '../../lib/storage/useLiveQuery';

interface LibraryProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onPlan: () => void;
  planSelected: boolean;
}

/** The student's saved notes, stored on this device. */
export function Library({ selectedId, onSelect, onNew, onPlan, planSelected }: LibraryProps) {
  const materials = useLiveQuery(useCallback(() => listMaterials(), []));
  const counts = useLiveQuery(useCallback(() => flashcardCounts(Date.now()), []));
  const jobs = useLiveQuery(useCallback(() => listJobs(), []));

  return (
    <nav aria-label={t('library.title')} className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-muted text-xs font-semibold tracking-wide uppercase">
          {t('library.title')}
        </h2>
        <Button size="sm" variant="primary" icon={<PlusIcon />} onClick={onNew}>
          {t('library.new')}
        </Button>
      </div>
      {materials && materials.length > 0 && (
        <button
          type="button"
          onClick={onPlan}
          aria-current={planSelected ? 'page' : undefined}
          className={cx(
            'border-line flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors',
            planSelected ? 'border-brand bg-brand-soft' : 'hover:bg-raised',
          )}
        >
          <CalendarIcon className="text-brand" /> {t('plan.title')}
        </button>
      )}
      {materials && materials.length === 0 && (
        <p className="border-line text-muted rounded-xl border border-dashed p-4 text-sm">
          {t('library.empty')}
        </p>
      )}
      <ul className="space-y-1">
        {materials?.map((material) => {
          const count = counts?.[material.id];
          const queued = jobs?.some((j) => j.materialId === material.id);
          const selected = material.id === selectedId;
          return (
            <li key={material.id}>
              <button
                type="button"
                onClick={() => onSelect(material.id)}
                aria-current={selected ? 'page' : undefined}
                className={cx(
                  'w-full rounded-xl px-3 py-2.5 text-left transition-colors',
                  selected ? 'bg-brand-soft text-ink' : 'hover:bg-raised',
                )}
              >
                <span className="line-clamp-2 text-sm leading-snug font-medium">
                  {material.title}
                </span>
                <span className="text-muted mt-1 flex items-center gap-2 text-xs">
                  {count && (
                    <span>{plural(count.total, 'library.cards.one', 'library.cards')}</span>
                  )}
                  {count && count.due > 0 && (
                    <span className="text-brand font-medium">
                      {t('library.due', { count: count.due })}
                    </span>
                  )}
                  {queued && (
                    <span className="text-warn inline-flex items-center gap-1">
                      <ClockIcon /> {t('library.queued')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
