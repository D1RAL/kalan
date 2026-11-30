import { useEffect } from 'react';
import { SourceBadge, TargetPill } from '../../components/ai';
import { CloseIcon, ListIcon } from '../../components/icons';
import { Button, Pill, Spinner } from '../../components/ui';
import { formatNumber, formatSeconds, formatTime, plural, reasonText, t } from '../../i18n';
import { routerLogStore, type RouterLogEntry } from '../../lib/ai/routerLog';
import { useStore } from '../../lib/useStore';

function Outcome({ entry }: { entry: RouterLogEntry }) {
  const { outcome, decision } = entry;
  if (!outcome) {
    return (
      <span className="text-muted inline-flex items-center gap-2">
        <Spinner className="size-3" /> {t('log.pending')}
      </span>
    );
  }
  if (outcome.status === 'queued') return <TargetPill target="queue" />;
  if (outcome.status === 'error') {
    return <Pill tone="danger">{t('log.failed', { code: outcome.errorCode ?? 'unknown' })}</Pill>;
  }
  const sdkFellBack =
    decision.target === 'on-device' && outcome.source === 'cloud' && !outcome.escalated;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {outcome.source && <SourceBadge source={outcome.source} />}
      <span className="text-muted">
        {plural(outcome.calls ?? 0, 'log.call', 'log.calls')} ·{' '}
        {formatSeconds(outcome.durationMs ?? 0)}
      </span>
      {outcome.escalated && <Pill tone="hybrid">{t('log.escalated')}</Pill>}
      {sdkFellBack && <Pill tone="hybrid">{t('log.sdkFallback')}</Pill>}
    </span>
  );
}

/** Technical detail of a failure (error message, excerpt of an invalid model answer). */
function Diagnostic({ title, detail }: { title?: string; detail?: string }) {
  return (
    <div className="bg-raised space-y-1 rounded-lg px-3 py-2 text-xs">
      {title && <p className="text-hybrid font-medium">{title}</p>}
      {detail && <p className="text-muted line-clamp-4 font-mono break-words">{detail}</p>}
    </div>
  );
}

function LogEntry({ entry }: { entry: RouterLogEntry }) {
  const { decision, context } = entry;
  return (
    <li className="border-line space-y-2 border-b px-5 py-4 text-sm last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{t(`task.${entry.task}`)}</span>
        <span className="text-muted text-xs tabular-nums">
          {formatTime(entry.at)}
          {/* A photo has no text input: its size is not a character count. */}
          {entry.inputChars > 0 &&
            ` · ${t('log.chars', { count: formatNumber(entry.inputChars) })}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted w-14 text-xs">{t('log.planned')}</span>
        <TargetPill target={decision.target} />
        {decision.mode && (
          <code className="bg-raised text-ink rounded px-1.5 py-0.5 font-mono text-xs">
            {decision.mode.toUpperCase()}
          </code>
        )}
      </div>
      <p className="text-muted">{reasonText(decision.reason)}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted w-14 text-xs">{t('log.ran')}</span>
        <Outcome entry={entry} />
      </div>
      {entry.outcome?.localErrorCode && (
        <Diagnostic
          title={t('log.localFailed', { code: entry.outcome.localErrorCode })}
          detail={entry.outcome.localErrorMessage}
        />
      )}
      {entry.outcome?.status === 'error' && entry.outcome.errorMessage && (
        <Diagnostic detail={entry.outcome.errorMessage} />
      )}
      <div className="text-muted flex flex-wrap gap-1.5 text-xs">
        <span>{context.online ? t('log.ctx.online') : t('log.ctx.offline')}</span>
        <span aria-hidden="true">·</span>
        <span>Nano: {context.onDevice}</span>
        {context.dataSaver && (
          <>
            <span aria-hidden="true">·</span>
            <span>{t('log.ctx.dataSaver')}</span>
          </>
        )}
      </div>
    </li>
  );
}

/** Slide-over journal of every Smart Router decision, with planned vs actual inference. */
export function RouterLogPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const entries = useStore(routerLogStore);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="router-log-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-black/30"
        aria-label={t('log.close')}
        onClick={onClose}
        tabIndex={-1}
      />
      <aside className="bg-surface relative flex h-full w-full max-w-md flex-col shadow-2xl">
        <header className="border-line flex items-start justify-between gap-4 border-b px-5 py-4">
          <div>
            <h2 id="router-log-title" className="flex items-center gap-2 text-base font-semibold">
              <ListIcon /> {t('log.title')}
            </h2>
            <p className="text-muted text-sm">{t('log.subtitle')}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} autoFocus aria-label={t('log.close')}>
            <CloseIcon />
          </Button>
        </header>
        {entries.length === 0 ? (
          <p className="text-muted p-5 text-sm">{t('log.empty')}</p>
        ) : (
          <ol className="flex-1 overflow-y-auto">
            {entries.map((entry) => (
              <LogEntry key={entry.id} entry={entry} />
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
