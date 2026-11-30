import { useRef, useState } from 'react';
import { UploadIcon } from '../../components/icons';
import { Button, Spinner } from '../../components/ui';
import { plural, t } from '../../i18n';
import { extractPdfText, PdfImportError, type PdfErrorCode } from '../../lib/pdf/extractText';

type ImportState =
  | { status: 'idle' }
  | { status: 'reading'; page: number; total: number }
  | { status: 'done'; pagesRead: number; totalPages: number }
  | { status: 'error'; code: PdfErrorCode };

/**
 * "Import PDF" button. The PDF is read on the device with pdf.js; only the extracted text is
 * handed to the form, so course files never leave the student's computer.
 */
export function PdfImport({ onText }: { onText: (text: string, fileName: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ImportState>({ status: 'idle' });

  const importFile = async (file: File) => {
    setState({ status: 'reading', page: 0, total: 0 });
    try {
      const result = await extractPdfText(file, (page, total) =>
        setState({ status: 'reading', page, total }),
      );
      onText(result.text, file.name.replace(/\.pdf$/i, ''));
      setState({ status: 'done', pagesRead: result.pagesRead, totalPages: result.totalPages });
    } catch (error) {
      console.warn('[Kalan] PDF import failed', error);
      setState({ status: 'error', code: error instanceof PdfImportError ? error.code : 'unknown' });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFile(file);
        }}
      />
      <Button
        size="sm"
        icon={state.status === 'reading' ? <Spinner className="size-3" /> : <UploadIcon />}
        disabled={state.status === 'reading'}
        onClick={() => inputRef.current?.click()}
      >
        {t('new.importPdf')}
      </Button>
      <span className="text-xs" aria-live="polite">
        {state.status === 'reading' && state.total > 0 && (
          <span className="text-muted">
            {t('new.importing', { page: state.page, total: state.total })}
          </span>
        )}
        {state.status === 'done' && (
          <span className="text-local">
            {state.pagesRead < state.totalPages
              ? t('new.importedPartial', { pages: state.pagesRead, total: state.totalPages })
              : plural(state.totalPages, 'new.imported.one', 'new.imported')}
          </span>
        )}
        {state.status === 'error' && (
          <span className="text-danger">{t(`pdf.error.${state.code}`)}</span>
        )}
      </span>
    </div>
  );
}
