import type { SummaryOutput } from './schemas';

/**
 * Prompts are written for the smallest model in the loop (Gemini Nano, ~9K-token context):
 * one task per prompt, short numbered rules, the expected JSON fields spelled out, and the
 * student's notes fenced in tags so instructions and content cannot be confused.
 * The same prompt is sent to the cloud model, so results stay consistent across backends.
 */

export interface ChunkPosition {
  index: number;
  total: number;
}

/** Prevents notes from closing the <notes> fence and injecting instructions. */
function fence(notes: string): string {
  return `<notes>\n${notes.replace(/<\/?notes>/gi, '')}\n</notes>`;
}

function partLine(part?: ChunkPosition): string {
  return part && part.total > 1
    ? `These notes are part ${part.index + 1} of ${part.total} of a longer document.\n`
    : '';
}

export function summaryPrompt(notes: string, part?: ChunkPosition): string {
  return `You are a study assistant. Summarize the course notes for a student revising for an exam.
${partLine(part)}Rules:
1. Write in the same language as the notes.
2. "title": a short title, at most 8 words.
3. "summary": 3 to 5 clear sentences.
4. "keyPoints": 3 to 7 short points (definitions, facts, formulas, dates).
5. Use only information from the notes. Do not invent anything.
6. Reply with JSON only.

${fence(notes)}`;
}

/** Reduce step of the on-device map-reduce: merges per-chunk summaries into one. */
export function mergeSummariesPrompt(partials: readonly SummaryOutput[]): string {
  const parts = partials
    .map(
      (p, i) =>
        `Part ${i + 1}: ${p.summary}\nKey points:\n${p.keyPoints.map((k) => `- ${k}`).join('\n')}`,
    )
    .join('\n\n');
  return `You are a study assistant. Combine these partial summaries of one course into a single summary.
Rules:
1. Write in the same language as the partial summaries.
2. "title": a short title for the whole course, at most 8 words.
3. "summary": 4 to 6 clear sentences covering all parts.
4. "keyPoints": the 5 to 8 most important points, without duplicates.
5. Use only the information below. Reply with JSON only.

${fence(parts)}`;
}

export function flashcardsPrompt(notes: string, count: number, part?: ChunkPosition): string {
  return `You are a study assistant. Create ${count} flashcards from the course notes to help a student memorize them.
${partLine(part)}Rules:
1. Write in the same language as the notes.
2. Each card has a "front" (a precise question or term, at most 20 words) and a "back" (a short correct answer, at most 40 words).
3. One idea per card. No duplicate questions.
4. Use only information from the notes. Do not invent anything.
5. Reply with JSON only: {"cards": [{"front": "...", "back": "..."}]}

${fence(notes)}`;
}

/**
 * Single-turn correction for the retry: the on-device model has no chat history, so the full
 * original prompt is resent with the validation problems appended.
 */
export function withCorrection(originalPrompt: string, issues: readonly string[]): string {
  return `${originalPrompt}

IMPORTANT: a previous answer was rejected because: ${issues.join('; ')}.
Reply again with valid JSON only, using exactly the fields described above, with no empty values.`;
}
