import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  aiSettingsStore,
  connectivityStore,
  onDeviceStore,
  preferencesStore,
} from '../../app/state';
import { TargetPill } from '../../components/ai';
import { SparkIcon } from '../../components/icons';
import { Button, Panel } from '../../components/ui';
import { formatNumber, reasonText, t } from '../../i18n';
import { decideRoute } from '../../lib/ai/router';
import { createMaterial } from '../../lib/storage/repositories';
import { useStore } from '../../lib/useStore';
import { generateStudySet } from './generation';
import { PdfImport } from './PdfImport';
import { PhotoImport } from './PhotoImport';
import { SAMPLE_EN, SAMPLE_FR, type SampleNotes } from './sampleNotes';

const MIN_CHARS = 80;

function titleFrom(text: string): string {
  const firstLine = text.trim().split('\n')[0]?.trim() ?? '';
  if (!firstLine) return t('new.untitled');
  return firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine;
}

/** Shows, as the student types, where the Smart Router would run the tasks right now. */
function RoutingPreview({ chars }: { chars: number }) {
  const online = useStore(connectivityStore);
  const { status } = useStore(onDeviceStore);
  const { dataSaver } = useStore(preferencesStore);
  const { thresholds } = useStore(aiSettingsStore);
  const decision = useMemo(
    () =>
      decideRoute({
        task: 'summary',
        inputChars: chars,
        online,
        onDevice: status,
        dataSaver,
        thresholds,
      }),
    [chars, online, status, dataSaver, thresholds],
  );
  return (
    <div className="border-line bg-raised/60 space-y-1.5 rounded-xl border p-3" aria-live="polite">
      <div className="text-muted flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
        {t('new.preview')}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <TargetPill target={decision.target} />
        <span className="text-muted">{reasonText(decision.reason)}</span>
      </div>
    </div>
  );
}

export function NewMaterialForm({
  onCreated,
  onCancel,
}: {
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);
  const titleId = useId();
  const textId = useId();
  const chars = text.trim().length;
  const tooShort = chars < MIN_CHARS;

  const applySample = (sample: SampleNotes) => {
    setTitle(sample.title);
    setText(sample.text);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (tooShort || submitting) return;
    setSubmitting(true);
    setError(false);
    try {
      const material = await createMaterial(title.trim() || titleFrom(text), text.trim());
      onCreated(material.id);
      void generateStudySet(material.id);
    } catch (e) {
      console.error('[Kalan] Could not save notes', e);
      setError(true);
      setSubmitting(false);
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <form className="space-y-5" onSubmit={(e) => void submit(e)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{t('new.title')}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">{t('new.sample')}:</span>
            <Button size="sm" onClick={() => applySample(SAMPLE_EN)}>
              {t('new.sampleEn')}
            </Button>
            <Button size="sm" onClick={() => applySample(SAMPLE_FR)}>
              {t('new.sampleFr')}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={titleId} className="text-sm font-medium">
            {t('new.titleLabel')}
          </label>
          <input
            id={titleId}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('new.titlePlaceholder')}
            maxLength={120}
            className="border-line bg-surface text-ink placeholder:text-muted/70 focus:border-brand focus:ring-brand/20 h-11 w-full rounded-xl border px-3 focus:ring-2 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor={textId} className="text-sm font-medium">
              {t('new.textLabel')}
            </label>
            <span className="text-muted text-xs tabular-nums">
              {t('new.chars', { count: formatNumber(chars) })}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <PdfImport
              onText={(pdfText, fileName) => {
                setText(pdfText);
                setTitle((current) => current || fileName);
              }}
            />
            <PhotoImport
              onText={(photoText, photoTitle) => {
                // Appended, so several photo imports build up one set of notes.
                setText((current) =>
                  current.trim() ? `${current.trim()}\n\n${photoText}` : photoText,
                );
                setTitle((current) => current || photoTitle);
              }}
            />
          </div>
          <textarea
            id={textId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('new.textPlaceholder')}
            rows={14}
            className="border-line bg-surface text-ink placeholder:text-muted/70 focus:border-brand focus:ring-brand/20 w-full resize-y rounded-xl border p-3 leading-relaxed focus:ring-2 focus:outline-none"
          />
          {chars > 0 && tooShort && (
            <p className="text-warn text-xs">{t('new.tooShort', { min: MIN_CHARS })}</p>
          )}
        </div>

        {!tooShort && <RoutingPreview chars={chars} />}
        {error && <p className="text-danger text-sm">{t('error.storage')}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onCancel}>
            {t('new.cancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            icon={<SparkIcon />}
            disabled={tooShort || submitting}
          >
            {t('new.submit')}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
