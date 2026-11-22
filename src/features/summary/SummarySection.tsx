import type { TaskState } from '../../app/state';
import { CheckIcon, RefreshIcon, SparkIcon } from '../../components/icons';
import { Button, Panel } from '../../components/ui';
import { t } from '../../i18n';
import type { QueuedJob, StudyMaterial } from '../../lib/storage/types';
import { runMaterialTask } from '../study-material/generation';
import { GenerationMetaLine, TaskStatus } from '../study-material/TaskStatus';

interface SummarySectionProps {
  material: StudyMaterial;
  state: TaskState | undefined;
  job: QueuedJob | undefined;
}

export function SummarySection({ material, state, job }: SummarySectionProps) {
  const summary = material.summary;
  const running = state?.status === 'running';

  return (
    <Panel aria-labelledby="summary-heading">
      <header className="border-line flex items-center justify-between gap-3 border-b px-5 py-3">
        <h2 id="summary-heading" className="flex items-center gap-2 font-semibold">
          <SparkIcon className="text-brand" /> {t('task.summary')}
        </h2>
        <Button
          size="sm"
          variant="ghost"
          icon={<RefreshIcon />}
          disabled={running}
          onClick={() => void runMaterialTask(material.id, 'summary')}
        >
          {summary ? t('task.regenerate') : t('task.generate')}
        </Button>
      </header>
      <div className="space-y-4 p-5">
        <TaskStatus materialId={material.id} task="summary" state={state} job={job} />
        {summary ? (
          <article className="space-y-4">
            <h3 className="text-lg leading-snug font-semibold text-balance">
              {summary.data.title}
            </h3>
            <p className="leading-relaxed text-pretty">{summary.data.summary}</p>
            <div>
              <h4 className="text-muted text-xs font-semibold tracking-wide uppercase">
                {t('summary.keyPoints')}
              </h4>
              <ul className="mt-2 space-y-2">
                {summary.data.keyPoints.map((point) => (
                  <li key={point} className="flex gap-2.5 leading-relaxed">
                    <CheckIcon className="text-brand mt-1 shrink-0" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <GenerationMetaLine meta={summary.meta} />
          </article>
        ) : (
          !running && !job && !state && <p className="text-muted text-sm">{t('summary.empty')}</p>
        )}
      </div>
    </Panel>
  );
}
