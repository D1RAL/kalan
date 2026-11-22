import { describe, expect, it, vi } from 'vitest';
import { KalanAIError } from './errors';
import { summarySchema } from './schemas';
import { generateStructured, type Generate } from './structured';
import type { CallRecord } from './types';

const VALID = JSON.stringify({ title: 'T', summary: 'S.', keyPoints: ['K'] });

function fakeGenerate(responses: string[]): Generate & ReturnType<typeof vi.fn> {
  let i = 0;
  return vi.fn(async (prompt: string, output): Promise<CallRecord> => ({
    prompt,
    output,
    text: responses[i++] ?? '',
    source: 'on-device',
    durationMs: 1,
  }));
}

describe('generateStructured', () => {
  it('returns the first answer when it is valid', async () => {
    const generate = fakeGenerate([VALID]);
    const result = await generateStructured(generate, 'PROMPT', 'summary', summarySchema);
    expect(result.data.title).toBe('T');
    expect(result.calls).toHaveLength(1);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('retries once with a correction prompt that lists the problems', async () => {
    const generate = fakeGenerate(['{"title":"T"}', VALID]);
    const result = await generateStructured(generate, 'PROMPT', 'summary', summarySchema);
    expect(result.calls).toHaveLength(2);
    const retryPrompt = generate.mock.calls[1]?.[0] as string;
    expect(retryPrompt.startsWith('PROMPT')).toBe(true);
    expect(retryPrompt).toContain('"summary"');
    expect(retryPrompt).toContain('previous answer was rejected');
  });

  it('throws invalid-output after two invalid answers', async () => {
    const generate = fakeGenerate(['nope', 'still nope']);
    await expect(generateStructured(generate, 'P', 'summary', summarySchema)).rejects.toMatchObject(
      {
        code: 'invalid-output',
      },
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('does not retry on model errors (they are handled by the engine)', async () => {
    const generate = vi.fn(async () => {
      throw new KalanAIError('quota-exceeded', 'quota');
    });
    await expect(generateStructured(generate, 'P', 'summary', summarySchema)).rejects.toMatchObject(
      {
        code: 'quota-exceeded',
      },
    );
    expect(generate).toHaveBeenCalledTimes(1);
  });
});
