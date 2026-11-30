import { useCallback } from 'react';
import {
  BoltIcon,
  CalendarIcon,
  CardsIcon,
  ListIcon,
  PlusIcon,
  WifiOffIcon,
} from '../../components/icons';
import { Button, Panel } from '../../components/ui';
import { plural, t } from '../../i18n';
import { listDueFlashcards, listMaterials } from '../../lib/storage/repositories';
import { useLiveQuery } from '../../lib/storage/useLiveQuery';

const FEATURES = [
  { Icon: BoltIcon, title: 'home.feature.local.title', body: 'home.feature.local.body' },
  { Icon: WifiOffIcon, title: 'home.feature.offline.title', body: 'home.feature.offline.body' },
  { Icon: ListIcon, title: 'home.feature.router.title', body: 'home.feature.router.body' },
] as const;

export function HomeView({
  onNew,
  onReview,
  onPlan,
}: {
  onNew: () => void;
  onReview: () => void;
  onPlan: () => void;
}) {
  const due = useLiveQuery(useCallback(() => listDueFlashcards(Date.now()), []));
  const hasNotes = useLiveQuery(useCallback(async () => (await listMaterials()).length > 0, []));

  return (
    <div className="space-y-6">
      <Panel className="overflow-hidden">
        <div className="from-brand-soft/70 via-surface to-surface space-y-5 bg-gradient-to-br p-6 sm:p-10">
          <h1 className="max-w-xl text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {t('home.title')}
          </h1>
          <p className="text-muted max-w-2xl leading-relaxed text-pretty">{t('home.body')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={<PlusIcon />} onClick={onNew}>
              {t('home.cta')}
            </Button>
            {due && due.length > 0 && (
              <Button icon={<CardsIcon />} onClick={onReview}>
                {plural(due.length, 'home.review.one', 'home.review')}
              </Button>
            )}
            {hasNotes && (
              <Button icon={<CalendarIcon />} onClick={onPlan}>
                {t('plan.home')}
              </Button>
            )}
          </div>
        </div>
      </Panel>
      <ul className="grid gap-3 sm:grid-cols-3">
        {FEATURES.map(({ Icon, title, body }) => (
          <li key={title}>
            <Panel className="h-full space-y-2 p-4">
              <span className="bg-brand-soft text-brand flex size-9 items-center justify-center rounded-lg">
                <Icon />
              </span>
              <h2 className="font-semibold">{t(title)}</h2>
              <p className="text-muted text-sm leading-relaxed">{t(body)}</p>
            </Panel>
          </li>
        ))}
      </ul>
    </div>
  );
}
