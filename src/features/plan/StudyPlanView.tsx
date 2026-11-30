import { useCallback, useId, useMemo, useState, type FormEvent } from 'react';
import {
  aiSettingsStore,
  connectivityStore,
  onDeviceStore,
  preferencesStore,
  taskStateStore,
} from '../../app/state';
import { TargetPill } from '../../components/ai';
import { cx } from '../../components/cx';
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckIcon,
  CloudIcon,
  TrashIcon,
} from '../../components/icons';
import { Alert, Button, Panel, Spinner } from '../../components/ui';
import { formatDay, formatNumber, reasonText, t } from '../../i18n';
import { decideRoute } from '../../lib/ai/router';
import { deletePlan, getPlan, listMaterials } from '../../lib/storage/repositories';
import type { StudyPlan } from '../../lib/storage/types';
import { useLiveQuery } from '../../lib/storage/useLiveQuery';
import { useStore } from '../../lib/useStore';
import { createStudyPlan, PLAN_TASK_KEY } from '../study-material/generation';
import { GenerationMetaLine } from '../study-material/TaskStatus';
import { localDateString, planDayStart, startOfDay } from './planDates';

const MINUTES = [30, 45, 60, 90, 120] as const;

/** Where the planner would run right now: the cloud, or the queue (offline, Data Saver). */
function PlanRoutePreview() {
  const online = useStore(connectivityStore);
  const { status } = useStore(onDeviceStore);
  const { dataSaver } = useStore(preferencesStore);
  const { thresholds } = useStore(aiSettingsStore);
  const decision = useMemo(
    () =>
      decideRoute({
        task: 'study-plan',
        inputChars: 0,
        online,
        onDevice: status,
        dataSaver,
        thresholds,
      }),
    [online, status, dataSaver, thresholds],
  );
  return (
    <div className="border-line bg-raised/60 space-y-1.5 rounded-xl border p-3" aria-live="polite">
      <div className="text-muted text-xs font-semibold tracking-wide uppercase">
        {t('new.preview')}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <TargetPill target={decision.target} />
        <span className="text-muted">{reasonText(decision.reason)}</span>
      </div>
    </div>
  );
}

function PlanResult({ plan }: { plan: StudyPlan & { status: 'done' } }) {
  const data = plan.data;
  const [today] = useState(() => startOfDay(Date.now()));
  if (!data) return null;
  return (
    <Panel aria-labelledby="plan-result-heading">
      <header className="border-line flex items-start justify-between gap-3 border-b px-5 py-4">
        <div className="space-y-1">
          <h2 id="plan-result-heading" className="text-lg leading-snug font-semibold text-balance">
            {data.title}
          </h2>
          <p className="text-muted text-sm leading-relaxed text-pretty">{data.overview}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<TrashIcon />}
          aria-label={t('plan.dismiss')}
          onClick={() => void deletePlan()}
        />
      </header>
      <div className="space-y-5 p-5">
        <ol className="space-y-2">
          {data.days.map((day, index) => {
            const start = planDayStart(plan.startsAt, index);
            const isToday = start === today;
            return (
              <li
                key={index}
                className={cx(
                  'grid gap-x-4 gap-y-1 rounded-xl border p-3 sm:grid-cols-[8.5rem_1fr]',
                  isToday ? 'border-brand bg-brand-soft/40' : 'border-line',
                )}
              >
                <div className="text-sm">
                  <p className="font-semibold">{t('plan.day', { index: index + 1 })}</p>
                  <p className="text-muted text-xs">{formatDay(start)}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="leading-snug font-medium">{day.focus}</p>
                  <ul className="space-y-1">
                    {day.tasks.map((task) => (
                      <li key={task} className="text-ink/90 flex gap-2 text-sm leading-relaxed">
                        <CheckIcon className="text-brand mt-1 shrink-0" />
                        <span>{task}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
          <li className="border-line text-muted flex items-center gap-2 rounded-xl border border-dashed p-3 text-sm">
            <CalendarIcon /> {t('plan.examDay')} ·{' '}
            {formatDay(planDayStart(plan.startsAt, plan.days))}
          </li>
        </ol>
        {data.tips.length > 0 && (
          <div>
            <h3 className="text-muted text-xs font-semibold tracking-wide uppercase">
              {t('plan.tips')}
            </h3>
            <ul className="mt-2 space-y-1.5">
              {data.tips.map((tip) => (
                <li key={tip} className="flex gap-2 text-sm leading-relaxed">
                  <span className="text-brand">•</span> {tip}
                </li>
              ))}
            </ul>
          </div>
        )}
        {plan.meta && <GenerationMetaLine meta={plan.meta} />}
        <p className="text-muted -mt-3 text-xs">
          {t('plan.sent', { chars: formatNumber(plan.digestChars) })}
        </p>
      </div>
    </Panel>
  );
}

/**
 * Study plan across courses: the one task Kalan sends to the cloud by choice, because planning
 * several courses is multi-step reasoning. Only on-device summaries and progress are sent.
 */
export function StudyPlanView({ onBack }: { onBack: () => void }) {
  const materials = useLiveQuery(useCallback(() => listMaterials(), []));
  const plan = useLiveQuery(useCallback(async () => (await getPlan()) ?? null, []));
  const taskState = useStore(taskStateStore)[PLAN_TASK_KEY];
  const online = useStore(connectivityStore);
  const [now] = useState(() => Date.now());
  // Courses the student unticked: every course, including new ones, is selected by default.
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const [examDate, setExamDate] = useState(() => localDateString(now, 7));
  const [minutes, setMinutes] = useState<number>(60);
  const dateId = useId();
  const minutesId = useId();

  const running = taskState?.status === 'running';
  const chosen = materials?.filter((m) => !excluded.has(m.id)) ?? [];
  const request = { materialIds: chosen.map((m) => m.id), examDate, minutesPerDay: minutes };

  const toggle = (id: string) =>
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chosen.length > 0) void createStudyPlan(request);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowLeftIcon />}
          onClick={onBack}
          className="-ml-3 lg:hidden"
        >
          {t('material.back')}
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <CalendarIcon className="text-brand" /> {t('plan.title')}
        </h1>
        <p className="text-muted max-w-2xl text-sm leading-relaxed">{t('plan.subtitle')}</p>
      </div>

      {running && (
        <p className="text-muted flex items-center gap-2 text-sm" aria-live="polite">
          <Spinner /> {t('plan.running')}
        </p>
      )}
      {taskState?.status === 'error' && (
        <Alert
          tone="danger"
          title={t(`error.${taskState.code}`)}
          action={
            plan && (
              <Button size="sm" onClick={() => void createStudyPlan(plan.request)}>
                {t('error.retry')}
              </Button>
            )
          }
        />
      )}
      {plan?.status === 'queued' && !running && (
        <Alert
          tone="warn"
          title={t('plan.queued')}
          action={
            plan.reasonCode === 'queue-data-saver' &&
            online && (
              <Button
                size="sm"
                onClick={() => void createStudyPlan(plan.request, { allowCloud: true })}
              >
                {t('task.runInCloud')}
              </Button>
            )
          }
        >
          {plan.reasonCode && reasonText({ code: plan.reasonCode, params: {} })}
        </Alert>
      )}
      {plan?.status === 'done' && <PlanResult plan={{ ...plan, status: 'done' }} />}

      <Panel className="p-5 sm:p-6">
        {materials && materials.length === 0 ? (
          <p className="text-muted text-sm">{t('plan.empty')}</p>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('plan.courses')}</legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {materials?.map((material) => (
                  <li key={material.id}>
                    <label className="border-line hover:bg-raised has-[:checked]:border-brand has-[:checked]:bg-brand-soft/40 flex cursor-pointer gap-3 rounded-xl border p-3 text-sm">
                      <input
                        type="checkbox"
                        className="accent-brand mt-0.5 size-4 shrink-0"
                        checked={!excluded.has(material.id)}
                        onChange={() => toggle(material.id)}
                      />
                      <span className="min-w-0">
                        <span className="line-clamp-2 leading-snug font-medium">
                          {material.title}
                        </span>
                        {!material.summary && (
                          <span className="text-muted block text-xs">{t('plan.noSummary')}</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor={dateId} className="text-sm font-medium">
                  {t('plan.examDate')}
                </label>
                <input
                  id={dateId}
                  type="date"
                  required
                  value={examDate}
                  min={localDateString(now, 1)}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="border-line bg-surface text-ink focus:border-brand focus:ring-brand/20 h-11 w-full rounded-xl border px-3 focus:ring-2 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={minutesId} className="text-sm font-medium">
                  {t('plan.minutes')}
                </label>
                <select
                  id={minutesId}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="border-line bg-surface text-ink focus:border-brand focus:ring-brand/20 h-11 w-full rounded-xl border px-3 focus:ring-2 focus:outline-none"
                >
                  {MINUTES.map((value) => (
                    <option key={value} value={value}>
                      {t('plan.minutesValue', { count: value })}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <PlanRoutePreview />
            <div className="flex flex-wrap items-center justify-end gap-3">
              {chosen.length === 0 && (
                <span className="text-warn text-xs">{t('plan.pickOne')}</span>
              )}
              <Button
                type="submit"
                variant="primary"
                icon={running ? <Spinner className="size-3" /> : <CloudIcon />}
                disabled={running || chosen.length === 0}
              >
                {plan?.status === 'done' ? t('plan.recreate') : t('plan.create')}
              </Button>
            </div>
          </form>
        )}
      </Panel>
    </div>
  );
}
