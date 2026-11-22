import type { z } from 'zod';

export type ParseResult<T> = { ok: true; data: T } | { ok: false; issues: string[] };

const MAX_ISSUES = 5;

/**
 * Extracts a JSON value from raw model text. Tolerates what small models commonly add around
 * JSON: Markdown code fences, a leading sentence, trailing remarks.
 *
 * @throws SyntaxError if no parsable JSON object or array is found.
 */
export function extractJson(raw: string): unknown {
  const text = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced?.[1]?.trim() ?? text;
  try {
    return JSON.parse(candidate);
  } catch {
    // Fall back to the outermost {...} or [...] span.
    const start = candidate.search(/[[{]/);
    const end = Math.max(candidate.lastIndexOf('}'), candidate.lastIndexOf(']'));
    if (start === -1 || end <= start) throw new SyntaxError('No JSON found in model output');
    return JSON.parse(candidate.slice(start, end + 1));
  }
}

/**
 * Parses model text and validates it against a zod schema.
 * Never throws: returns human-readable issues that are fed back to the model on retry.
 */
export function parseStructured<T>(raw: string, schema: z.ZodType<T>): ParseResult<T> {
  let value: unknown;
  try {
    value = extractJson(raw);
  } catch {
    return { ok: false, issues: ['The answer was not valid JSON.'] };
  }
  const result = schema.safeParse(value);
  if (result.success) return { ok: true, data: result.data };
  const issues = result.error.issues.slice(0, MAX_ISSUES).map((issue) => {
    const path = issue.path.map(String).join('.');
    return path ? `"${path}": ${issue.message}` : issue.message;
  });
  return { ok: false, issues };
}
