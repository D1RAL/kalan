import { useEffect, useRef, useState } from 'react';
import { connectivityStore } from '../../app/state';
import { CloseIcon, NotesIcon, SparkIcon } from '../../components/icons';
import { Alert, Button, Panel, Spinner } from '../../components/ui';
import { reasonText, t } from '../../i18n';
import { classifyAIError, type KalanAIErrorCode } from '../../lib/ai/errors';
import type { RouteReasonCode } from '../../lib/ai/router';
import { MAX_EXPLAIN_CHARS, type ExplainOutput } from '../../lib/ai/schemas';
import type { GenerationMeta, StudyMaterial } from '../../lib/storage/types';
import { useStore } from '../../lib/useStore';
import { explainPassage } from '../study-material/generation';
import { GenerationMetaLine } from '../study-material/TaskStatus';

type ExplainState =
  | { status: 'idle' }
  | { status: 'running'; passage: string }
  | { status: 'done'; passage: string; data: ExplainOutput; meta: GenerationMeta }
  | { status: 'queued'; passage: string; reasonCode: RouteReasonCode }
  | { status: 'error'; passage: string; code: KalanAIErrorCode };

const MIN_PASSAGE_CHARS = 3;

function excerpt(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * The original notes, with "Explain simply": select a passage and the AI rephrases it with an
 * everyday example. Routed like every task, so it runs on the device (and offline) when it can.
 */
export function NotesSection({ material }: { material: StudyMaterial }) {
  const textRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState('');
  const [state, setState] = useState<ExplainState>({ status: 'idle' });
  const online = useStore(connectivityStore);

  // Tracks the text selected inside the notes (mouse, keyboard or touch).
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = document.getSelection();
      const node = textRef.current;
      const inside =
        sel &&
        node &&
        !sel.isCollapsed &&
        node.contains(sel.anchorNode) &&
        node.contains(sel.focusNode);
      setSelection(inside ? sel.toString().trim() : '');
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  useEffect(() => {
    if (state.status !== 'idle')
      resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [state.status]);

  const explain = async (passage: string, allowCloud = false) => {
    // The passage is quoted in the result card: the floating button has done its job.
    document.getSelection()?.removeAllRanges();
    setState({ status: 'running', passage });
    try {
      const result = await explainPassage(material, passage, { allowCloud });
      setState(
        result.status === 'done'
          ? { status: 'done', passage, data: result.data, meta: result.meta }
          : { status: 'queued', passage, reasonCode: result.reasonCode },
      );
    } catch (error) {
      setState({
        status: 'error',
        passage,
        code: classifyAIError(error, connectivityStore.get()).code,
      });
    }
  };

  const tooLong = selection.length > MAX_EXPLAIN_CHARS;
  const canExplain =
    selection.length >= MIN_PASSAGE_CHARS && !tooLong && state.status !== 'running';

  return (
    <Panel>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          <NotesIcon className="text-brand" /> {t('material.notes')}
          <span className="text-muted hidden text-xs font-normal sm:inline">
            · {t('explain.hint')}
          </span>
          <span className="text-muted ml-auto transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="border-line space-y-4 border-t px-5 py-4">
          {state.status !== 'idle' && (
            <div
              ref={resultRef}
              className="border-brand/30 bg-brand-soft/40 space-y-3 rounded-xl border p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-brand flex items-center gap-2 text-sm font-semibold">
                  <SparkIcon /> {t('explain.title')}
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<CloseIcon />}
                  aria-label={t('explain.close')}
                  onClick={() => setState({ status: 'idle' })}
                  className="-mt-1 -mr-2"
                />
              </div>
              <blockquote className="border-line text-muted border-l-2 pl-3 text-sm italic">
                {excerpt(state.passage, 160)}
              </blockquote>
              {state.status === 'running' && (
                <p className="text-muted flex items-center gap-2 text-sm" aria-live="polite">
                  <Spinner /> {t('explain.running')}
                </p>
              )}
              {state.status === 'done' && (
                <div className="space-y-3" aria-live="polite">
                  <p className="leading-relaxed text-pretty">{state.data.explanation}</p>
                  <div className="bg-surface rounded-lg p-3">
                    <p className="text-muted text-xs font-semibold tracking-wide uppercase">
                      {t('explain.example')}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed">{state.data.example}</p>
                  </div>
                  <GenerationMetaLine meta={state.meta} />
                </div>
              )}
              {state.status === 'queued' && (
                <Alert
                  tone="warn"
                  title={t('explain.unavailable')}
                  action={
                    state.reasonCode === 'queue-data-saver' &&
                    online && (
                      <Button size="sm" onClick={() => void explain(state.passage, true)}>
                        {t('task.runInCloud')}
                      </Button>
                    )
                  }
                >
                  {state.reasonCode === 'queue-data-saver'
                    ? reasonText({ code: state.reasonCode, params: {} })
                    : t('explain.offline')}
                </Alert>
              )}
              {state.status === 'error' && (
                <Alert
                  tone="danger"
                  title={t(`error.${state.code}`)}
                  action={
                    <Button size="sm" onClick={() => void explain(state.passage)}>
                      {t('error.retry')}
                    </Button>
                  }
                />
              )}
            </div>
          )}

          <div
            ref={textRef}
            className="text-ink/90 selection:bg-brand/25 text-sm leading-relaxed whitespace-pre-wrap"
          >
            {material.text}
          </div>

          {selection && (
            <div className="sticky bottom-4 z-10 flex justify-center">
              <div className="border-line bg-surface flex max-w-full items-center gap-3 rounded-2xl border p-2 pl-4 shadow-lg">
                <span className="text-muted hidden min-w-0 truncate text-xs sm:block">
                  {tooLong
                    ? t('explain.tooLong', { max: MAX_EXPLAIN_CHARS })
                    : `“${excerpt(selection, 60)}”`}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<SparkIcon />}
                  disabled={!canExplain}
                  // Keeps the text selection when the button is pressed.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void explain(selection)}
                >
                  {t('explain.action')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </details>
    </Panel>
  );
}
