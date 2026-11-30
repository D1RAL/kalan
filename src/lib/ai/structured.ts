import type { z } from 'zod';
import { KalanAIError } from './errors';
import { parseStructured } from './parse';
import { withCorrection } from './prompts';
import type { CallRecord, InlineImage, OutputKind } from './types';

/** Runs one prompt (with optional images) and reports where it ran. Injected so tests can fake it. */
export type Generate = (
  prompt: string,
  output: OutputKind,
  images?: readonly InlineImage[],
) => Promise<CallRecord>;

export interface StructuredResult<T> {
  data: T;
  calls: CallRecord[];
}

/**
 * Generates JSON output and validates it with zod. If the first answer is invalid, retries
 * once with a correction prompt listing what was wrong (on the same inference mode).
 *
 * @throws KalanAIError('invalid-output') if both attempts fail validation. Model/network errors
 * propagate unchanged so the engine can classify them.
 */
export async function generateStructured<T>(
  generate: Generate,
  prompt: string,
  output: OutputKind,
  schema: z.ZodType<T>,
  images?: readonly InlineImage[],
): Promise<StructuredResult<T>> {
  const first = await generate(prompt, output, images);
  const firstParse = parseStructured(first.text, schema);
  if (firstParse.ok) return { data: firstParse.data, calls: [first] };

  const second = await generate(withCorrection(prompt, firstParse.issues), output, images);
  const secondParse = parseStructured(second.text, schema);
  if (secondParse.ok) return { data: secondParse.data, calls: [first, second] };

  // A short excerpt of the raw answer makes prompt problems diagnosable from the Router log.
  const excerpt = second.text.replace(/\s+/g, ' ').trim().slice(0, 200);
  throw new KalanAIError(
    'invalid-output',
    `Model output did not match the expected format: ${secondParse.issues.join('; ')}. Output: "${excerpt}"`,
  );
}
