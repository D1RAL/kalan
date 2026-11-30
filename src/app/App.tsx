import { useCallback, useState } from 'react';
import { ListIcon, LogoMark } from '../components/icons';
import { Button } from '../components/ui';
import { cx } from '../components/cx';
import { ReviewSession } from '../features/flashcards/ReviewSession';
import { RouterLogPanel } from '../features/router-log/RouterLogPanel';
import { SavingsCounter, StatusBar } from '../features/status/StatusBar';
import { HomeView } from '../features/study-material/HomeView';
import { Library } from '../features/study-material/Library';
import { MaterialView } from '../features/study-material/MaterialView';
import { NewMaterialForm } from '../features/study-material/NewMaterialForm';
import { StudyPlanView } from '../features/plan/StudyPlanView';
import { t } from '../i18n';
import type { BootResult } from './boot';
import { SetupScreen } from './SetupScreen';

type View =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'material'; id: string }
  | { name: 'review'; materialId?: string }
  | { name: 'plan' };

function Shell() {
  const [view, setView] = useState<View>({ name: 'home' });
  const [logOpen, setLogOpen] = useState(false);
  const closeLog = useCallback(() => setLogOpen(false), []);
  const goHome = () => setView({ name: 'home' });
  const selectedId = view.name === 'material' ? view.id : null;

  return (
    <div className="min-h-dvh">
      <header className="border-line bg-surface/90 z-20 border-b backdrop-blur md:sticky md:top-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <button
            type="button"
            onClick={goHome}
            className="focus-visible:outline-brand flex items-center gap-2.5 rounded-lg focus-visible:outline-2"
          >
            <LogoMark className="size-8" />
            <span className="text-left leading-tight">
              <span className="block font-semibold">{t('app.name')}</span>
              <span className="text-muted hidden text-xs sm:block">{t('app.tagline')}</span>
            </span>
          </button>
          <div className="order-last w-full md:order-none md:w-auto">
            <StatusBar />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline-flex">
              <SavingsCounter />
            </span>
            <Button size="sm" icon={<ListIcon />} onClick={() => setLogOpen(true)}>
              <span className="hidden sm:inline">{t('status.routerLog')}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside
          className={cx(
            'order-2 lg:sticky lg:top-24 lg:order-1 lg:block lg:self-start',
            view.name === 'home' ? 'block' : 'hidden',
          )}
        >
          <Library
            selectedId={selectedId}
            onSelect={(id) => setView({ name: 'material', id })}
            onNew={() => setView({ name: 'new' })}
            onPlan={() => setView({ name: 'plan' })}
            planSelected={view.name === 'plan'}
          />
        </aside>
        <section className="order-1 min-w-0 lg:order-2">
          {view.name === 'home' && (
            <HomeView
              onNew={() => setView({ name: 'new' })}
              onReview={() => setView({ name: 'review' })}
              onPlan={() => setView({ name: 'plan' })}
            />
          )}
          {view.name === 'plan' && <StudyPlanView onBack={goHome} />}
          {view.name === 'new' && (
            <NewMaterialForm
              onCreated={(id) => setView({ name: 'material', id })}
              onCancel={goHome}
            />
          )}
          {view.name === 'material' && (
            <MaterialView
              key={view.id}
              materialId={view.id}
              onBack={goHome}
              onReview={() => setView({ name: 'review', materialId: view.id })}
            />
          )}
          {view.name === 'review' && (
            <ReviewSession
              materialId={view.materialId}
              onClose={() =>
                setView(
                  view.materialId ? { name: 'material', id: view.materialId } : { name: 'home' },
                )
              }
            />
          )}
        </section>
      </main>

      <RouterLogPanel open={logOpen} onClose={closeLog} />
    </div>
  );
}

export function App({ boot }: { boot: BootResult }) {
  return boot.ok ? <Shell /> : <SetupScreen missing={boot.missing} />;
}
