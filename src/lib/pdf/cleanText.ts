/**
 * Turns raw per-page text from pdf.js into notes the models can read: re-joins words hyphenated
 * at line ends, merges lines broken mid-sentence, collapses spacing, and separates pages with a
 * blank line (which `chunkText` treats as a paragraph boundary).
 */
export function cleanPdfText(pages: readonly string[]): string {
  return pages
    .map((page) =>
      page
        .replace(/\r\n?/g, '\n')
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ *\n */g, '\n')
        // "photo-\nsynthesis" → "photosynthesis"
        .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
        // A line that does not end a sentence, followed by a lowercase start, is the same sentence.
        .replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, '$1 ')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n');
}
