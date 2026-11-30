import { cleanPdfText } from './cleanText';

/**
 * Upper bound on imported text. Beyond this, the textarea gets sluggish and even the cloud pass
 * becomes a large upload on a mobile data plan; the student is told how many pages were read.
 */
export const MAX_PDF_CHARS = 150_000;

export type PdfErrorCode = 'no-text' | 'encrypted' | 'invalid' | 'unknown';

export class PdfImportError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, options?: { cause?: unknown }) {
    super(`PDF import failed: ${code}`, options);
    this.name = 'PdfImportError';
    this.code = code;
  }
}

export interface PdfText {
  text: string;
  /** Pages read (fewer than `totalPages` when the document hit `MAX_PDF_CHARS`). */
  pagesRead: number;
  totalPages: number;
}

/**
 * Extracts the text of a PDF **on the device** with pdf.js: the file is never uploaded, only the
 * extracted text becomes notes. pdf.js and its worker are loaded on first use (and precached by
 * the service worker, so this also works offline).
 *
 * @throws PdfImportError ('no-text' for scanned/image-only PDFs, 'encrypted', 'invalid').
 */
export async function extractPdfText(
  file: Blob,
  onProgress?: (page: number, total: number) => void,
): Promise<PdfText> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    let chars = 0;
    for (let n = 1; n <= doc.numPages && chars < MAX_PDF_CHARS; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('');
      pages.push(text);
      chars += text.length;
      page.cleanup();
      onProgress?.(n, doc.numPages);
    }
    const text = cleanPdfText(pages).slice(0, MAX_PDF_CHARS);
    if (!text) throw new PdfImportError('no-text');
    return { text, pagesRead: pages.length, totalPages: doc.numPages };
  } catch (error) {
    if (error instanceof PdfImportError) throw error;
    if (error instanceof pdfjs.PasswordException)
      throw new PdfImportError('encrypted', { cause: error });
    if (error instanceof pdfjs.InvalidPDFException)
      throw new PdfImportError('invalid', { cause: error });
    throw new PdfImportError('unknown', { cause: error });
  } finally {
    await task.destroy();
  }
}
