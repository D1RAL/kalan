/**
 * Splits text into chunks of at most `maxChars` characters, preferring natural boundaries:
 * paragraphs first, then sentences, then whitespace. A word is only cut when a single token is
 * longer than `maxChars` (e.g. a pasted URL or a formula without spaces).
 *
 * Used to fit long course notes into the on-device model's context window (map-reduce).
 */
export function chunkText(text: string, maxChars: number): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (normalized.length === 0) return [];
  if (normalized.length <= limit) return [normalized];

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pieces: { text: string; joiner: string }[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= limit) {
      pieces.push({ text: paragraph, joiner: '\n\n' });
      continue;
    }
    // Only the first piece of a paragraph is joined with a paragraph break.
    const parts = splitSentences(paragraph).flatMap((sentence) => splitHard(sentence, limit));
    parts.forEach((part, i) => pieces.push({ text: part, joiner: i === 0 ? '\n\n' : ' ' }));
  }

  const chunks: string[] = [];
  let current = '';
  for (const piece of pieces) {
    if (current === '') {
      current = piece.text;
    } else if (current.length + piece.joiner.length + piece.text.length <= limit) {
      current += piece.joiner + piece.text;
    } else {
      chunks.push(current);
      current = piece.text;
    }
  }
  if (current !== '') chunks.push(current);
  return chunks;
}

/** Sentence split that keeps the terminal punctuation with its sentence. */
function splitSentences(paragraph: string): string[] {
  return paragraph
    .split(/(?<=[.!?…;:])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Splits an over-long sentence at whitespace, cutting words only as a last resort. */
function splitHard(sentence: string, limit: number): string[] {
  if (sentence.length <= limit) return [sentence];
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > limit) {
    const window = rest.slice(0, limit + 1);
    const cut = window.lastIndexOf(' ');
    const at = cut > 0 ? cut : limit;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}
