import { describe, expect, it } from 'vitest';
import { cleanPdfText } from './cleanText';

describe('cleanPdfText', () => {
  it('re-joins words hyphenated at the end of a line', () => {
    expect(cleanPdfText(['Plants use photo-\nsynthesis.'])).toBe('Plants use photosynthesis.');
  });

  it('merges lines broken in the middle of a sentence', () => {
    expect(cleanPdfText(['The cell membrane\ncontrols what enters.\nIt is selective.'])).toBe(
      'The cell membrane controls what enters.\nIt is selective.',
    );
  });

  it('keeps hyphens in compound words that are not at a line end', () => {
    expect(cleanPdfText(['Light-dependent reactions'])).toBe('Light-dependent reactions');
  });

  it('collapses spacing and separates pages with a blank line', () => {
    expect(cleanPdfText(['  Page   one.  ', '\n\n', 'Page two.\n\n\n\nEnd.'])).toBe(
      'Page one.\n\nPage two.\n\nEnd.',
    );
  });

  it('handles accented French text', () => {
    expect(cleanPdfText(['La Côte d’Ivoire devient\nindépendante en 1960.'])).toBe(
      'La Côte d’Ivoire devient indépendante en 1960.',
    );
  });

  it('returns an empty string for image-only pages', () => {
    expect(cleanPdfText(['', '   ', '\n'])).toBe('');
  });
});
