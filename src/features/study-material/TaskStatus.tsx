import { connectivityStore, type TaskState } from '../../app/state';
import { SourceBadge } from '../../components/ai';
import { Alert, Button, Spinner } from '../../components/ui';
import { formatSeconds, reasonText, t } from '../../i18n';
import type { GenerationMeta, MaterialTask, QueuedJob } from '../../lib/storage/types';
import { useStore } from '../../lib/useStore';
import { runMaterialTask } from './generation';

interface TaskStatusProps {
  materialId: string;
  task: MaterialTask;
  state: TaskState | undefined;
  job: QueuedJob | undefined;
}

/** Running / queued / failed state of one task, with the actions that make sense for it. */
export function TaskStatus({ materialId, task, state, job }: TaskStatusProps) {
  const online = useStore(connectivityStore);

  if (state?.status === 'running') {
    return (
      <p className="text-muted flex items-center gap-2 text-sm" aria-live="polite">
        <Spinner /> {t('task.running')}
      </p>
    );
  }
  if (state?.status === 'error') {
    return (
      <Alert
        tone="danger"
        title={t(`error.${state.code}`)}
        action={
          <Button size="sm" onClick={() => void runMaterialTask(materialId, task)}>
            {t('error.retry')}
          </Button>
        }
      />
    );
  }
  if (job) {
    return (
      <Alert
        tone="warn"
        title={t('task.queued')}
        action={
          job.reasonCode === 'queue-data-saver' &&
          online && (
            <Button
              size="sm"
              onClick={() => void runMaterialTask(materialId, task, { allowCloud: true })}
            >
              {t('task.runInCloud')}
            </Button>
          )
        }
      >
        {reasonText({ code: job.reasonCode, params: {} })}
      </Alert>
    );
  }
  return null;
}

/** "⚡ On-device · why · 3.2 s" line shown under every generated result. */
export function GenerationMetaLine({ meta }: { meta: GenerationMeta }) {
  return (
    <div className="border-line text-muted space-y-1.5 border-t pt-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <SourceBadge source={meta.source} />
        <span className="tabular-nums">{formatSeconds(meta.durationMs)}</span>
      </div>
      <p>{reasonText({ code: meta.reasonCode, params: meta.reasonParams })}</p>
      {meta.escalated && <p className="text-hybrid">{t('task.escalated')}</p>}
    </div>
  );
}
