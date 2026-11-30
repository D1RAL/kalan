import { useRef, useState } from 'react';
import { connectivityStore } from '../../app/state';
import { CameraIcon } from '../../components/icons';
import { Button, Spinner } from '../../components/ui';
import { t } from '../../i18n';
import { classifyAIError, type KalanAIErrorCode } from '../../lib/ai/errors';
import type { ResultSource } from '../../lib/ai/types';
import { ImageImportError, MAX_PHOTOS } from '../../lib/image/prepareImage';
import { useStore } from '../../lib/useStore';
import { readPhotos } from './generation';

type PhotoState =
  | { status: 'idle' }
  | { status: 'reading'; index: number; total: number }
  | { status: 'done'; source: ResultSource }
  | { status: 'no-text' }
  | { status: 'invalid' }
  | { status: 'unavailable'; dataSaver: boolean; files: File[] }
  | { status: 'error'; code: KalanAIErrorCode };

/**
 * "Photo of notes": reads photos of handwritten or printed notes into editable text. Gemini Nano
 * reads them on the device when Chrome supports image input; otherwise Gemini in the cloud does.
 */
export function PhotoImport({ onText }: { onText: (text: string, title: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<PhotoState>({ status: 'idle' });
  const online = useStore(connectivityStore);

  const read = async (files: File[], allowCloud = false) => {
    setState({ status: 'reading', index: 1, total: files.length });
    try {
      const result = await readPhotos(
        files,
        (index, total) => setState({ status: 'reading', index, total }),
        { allowCloud },
      );
      if (result.status === 'unavailable') {
        setState({
          status: 'unavailable',
          dataSaver: result.reasonCode === 'queue-data-saver',
          files,
        });
      } else if (!result.text) {
        setState({ status: 'no-text' });
      } else {
        onText(result.text, result.title);
        setState({ status: 'done', source: result.source });
      }
    } catch (error) {
      console.warn('[Kalan] Photo import failed', error);
      setState(
        error instanceof ImageImportError
          ? { status: 'invalid' }
          : { status: 'error', code: classifyAIError(error, connectivityStore.get()).code },
      );
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])].slice(0, MAX_PHOTOS);
          event.target.value = '';
          if (files.length > 0) void read(files);
        }}
      />
      <Button
        size="sm"
        icon={state.status === 'reading' ? <Spinner className="size-3" /> : <CameraIcon />}
        disabled={state.status === 'reading'}
        onClick={() => inputRef.current?.click()}
      >
        {t('new.importPhoto')}
      </Button>
      <span className="text-xs" aria-live="polite">
        {state.status === 'reading' && (
          <span className="text-muted">
            {t('new.readingPhoto', { index: state.index, total: state.total })}
          </span>
        )}
        {state.status === 'done' && (
          <span className={state.source === 'on-device' ? 'text-local' : 'text-cloud'}>
            {t(`new.photoRead.${state.source}`)}
          </span>
        )}
        {state.status === 'no-text' && (
          <span className="text-warn">{t('photo.error.no-text')}</span>
        )}
        {state.status === 'invalid' && (
          <span className="text-danger">{t('photo.error.invalid')}</span>
        )}
        {state.status === 'error' && (
          <span className="text-danger">{t(`error.${state.code}`)}</span>
        )}
        {state.status === 'unavailable' && (
          <span className="text-warn inline-flex flex-wrap items-center gap-2">
            {state.dataSaver ? t('photo.unavailable.dataSaver') : t('photo.unavailable.offline')}
            {state.dataSaver && online && (
              <Button size="sm" onClick={() => void read(state.files, true)}>
                {t('photo.readInCloud')}
              </Button>
            )}
          </span>
        )}
      </span>
    </div>
  );
}
