import { describe, expect, it } from 'vitest';
import { extractJson, parseStructured } from './parse';
import {
  flashcardsSchema,
  normalizeFlashcards,
  normalizeQuiz,
  normalizeSummary,
  quizSchema,
  summarySchema,
} from './schemas';

describe('extractJson', () => {
  it('parses plain JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('strips Markdown code fences', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('ignores chatter around the JSON', () => {
    expect(extractJson('Sure! Here it is: {"a":[1,2]} Hope this helps.')).toEqual({ a: [1, 2] });
  });

  it('throws when there is no JSON', () => {
    expect(() => extractJson('I cannot help with that.')).toThrow(SyntaxError);
  });
});

describe('parseStructured', () => {
  const validSummary = {
    title: 'Cell biology',
    summary: 'Cells are the basic unit of life.',
    keyPoints: ['Cells have membranes'],
  };

  it('accepts valid output and trims strings', () => {
    const result = parseStructured(
      JSON.stringify({ ...validSummary, title: '  Cell biology  ' }),
      summarySchema,
    );
    expect(result).toEqual({ ok: true, data: validSummary });
  });

  it('reports invalid JSON', () => {
    const result = parseStructured('{"title": "Cut off', summarySchema);
    expect(result).toEqual({ ok: false, issues: ['The answer was not valid JSON.'] });
  });

  it('reports missing fields and empty values with their path', () => {
    const result = parseStructured(JSON.stringify({ title: '', keyPoints: [] }), summarySchema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => i.startsWith('"title"'))).toBe(true);
      expect(result.issues.some((i) => i.startsWith('"summary"'))).toBe(true);
      expect(result.issues.some((i) => i.startsWith('"keyPoints"'))).toBe(true);
    }
  });

  it('rejects flashcards without an answer', () => {
    const result = parseStructured(
      '{"cards":[{"front":"What is ATP?","back":" "}]}',
      flashcardsSchema,
    );
    expect(result.ok).toBe(false);
  });
});

describe('normalizers', () => {
  it('dedupes key points ignoring case and punctuation, and caps them', () => {
    const out = normalizeSummary({
      title: 't',
      summary: 's',
      keyPoints: ['Mitosis has 4 phases.', 'mitosis has 4 phases', ...'abcdefghij'.split('')],
    });
    expect(out.keyPoints[0]).toBe('Mitosis has 4 phases.');
    expect(out.keyPoints).not.toContain('mitosis has 4 phases');
    expect(out.keyPoints).toHaveLength(8);
  });

  it('dedupes flashcards by question and caps the deck', () => {
    const cards = [
      { front: 'What is DNA?', back: 'A molecule' },
      { front: 'what is dna', back: 'Duplicate' },
      { front: 'What is RNA?', back: 'Another molecule' },
    ];
    expect(normalizeFlashcards({ cards }).cards).toHaveLength(2);
    expect(normalizeFlashcards({ cards }, 1).cards).toEqual([cards[0]]);
  });

  it('cleans quiz questions: duplicate questions, wrong answers that repeat the right one', () => {
    const q = (question: string, distractors: string[]) => ({
      question,
      answer: 'Mitochondria',
      distractors,
      explanation: 'They make ATP.',
    });
    const out = normalizeQuiz({
      questions: [
        q('What powers the cell?', [
          'mitochondria',
          'Nucleus',
          'nucleus',
          'Ribosome',
          'Golgi',
          'Vacuole',
        ]),
        q('what powers the cell', ['Nucleus']),
        q('Which organelle makes ATP?', ['Mitochondria!']),
      ],
    });
    // The duplicate question is dropped, and so is the one whose only wrong answer was the right one.
    expect(out.questions).toHaveLength(1);
    expect(out.questions[0]?.distractors).toEqual(['Nucleus', 'Ribosome', 'Golgi']);
    expect(quizSchema.safeParse({ questions: [q('Q?', [])] }).success).toBe(false);
  });

  it('treats the same words in another order as the same answer', () => {
    const out = normalizeQuiz({
      questions: [
        {
          question: 'What are the reactants of photosynthesis?',
          answer: 'Carbon dioxide and water',
          distractors: ['Water and carbon dioxide', 'Glucose and oxygen', 'Oxygen and glucose'],
          explanation: 'From the equation.',
        },
      ],
    });
    expect(out.questions[0]?.distractors).toEqual(['Glucose and oxygen']);
  });
});
