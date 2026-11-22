import { describe, expect, it } from 'vitest';
import { chunkText } from './chunking';

describe('chunkText', () => {
  it('returns nothing for blank input', () => {
    expect(chunkText('   \n\n ', 100)).toEqual([]);
  });

  it('returns short text as a single trimmed chunk', () => {
    expect(chunkText('  Photosynthesis converts light.  ', 100)).toEqual([
      'Photosynthesis converts light.',
    ]);
  });

  it('packs whole paragraphs together while they fit', () => {
    const text = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40)].join('\n\n');
    const chunks = chunkText(text, 90);
    expect(chunks).toEqual([`${'a'.repeat(40)}\n\n${'b'.repeat(40)}`, 'c'.repeat(40)]);
  });

  it('splits an over-long paragraph on sentence boundaries', () => {
    const sentence = 'The cell membrane controls what enters the cell.';
    const paragraph = Array.from({ length: 6 }, () => sentence).join(' ');
    const chunks = chunkText(paragraph, 120);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(120);
      expect(chunk.endsWith('.')).toBe(true);
    }
  });

  it('never produces a chunk longer than the limit, even without punctuation', () => {
    const words = Array.from({ length: 500 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkText(words, 200);
    expect(chunks.every((c) => c.length <= 200)).toBe(true);
    expect(chunks.join(' ')).toBe(words);
  });

  it('cuts a single token longer than the limit', () => {
    const chunks = chunkText('x'.repeat(250), 100);
    expect(chunks).toEqual(['x'.repeat(100), 'x'.repeat(100), 'x'.repeat(50)]);
  });

  it('normalizes Windows line endings', () => {
    expect(chunkText('one\r\n\r\ntwo', 4)).toEqual(['one', 'two']);
  });

  it('keeps every word of the original text', () => {
    const text = 'Alpha beta. Gamma delta!\n\nEpsilon zeta? Eta theta.\n\nIota kappa lambda mu.';
    const words = (s: string) => s.split(/\s+/).filter(Boolean);
    expect(chunkText(text, 25).flatMap(words)).toEqual(words(text));
  });
});
