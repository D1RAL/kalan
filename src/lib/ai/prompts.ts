import { LANGUAGE_NAMES, type NoteLanguage } from './language';
import type { SummaryOutput } from './schemas';

/**
 * Prompts are written for the smallest model in the loop (Gemini Nano, ~9K-token context):
 * one task per prompt, the student's notes first (fenced in tags so instructions and content
 * cannot be confused), then short numbered rules, so the rules are the last thing the model
 * reads. Rules forbid questions about the notes themselves: on very short input, a small model
 * otherwise fills the quota with cards about the language, the format or the instructions.
 * The same prompt is sent to the cloud model, so results stay consistent across backends.
 */

export interface ChunkPosition {
  index: number;
  total: number;
}

export interface PromptOptions {
  /** Position of this chunk in a map-reduce run. */
  part?: ChunkPosition;
  /** Detected language of the notes; the answer must use it. */
  language?: NoteLanguage | null;
}

/** Prevents notes from closing the <notes> fence and injecting instructions. */
function fence(notes: string): string {
  return `<notes>\n${notes.replace(/<\/?notes>/gi, '')}\n</notes>`;
}

/** Explicit output language: small models follow it far better than "same language as the notes". */
function languageRule(language?: NoteLanguage | null): string {
  return language
    ? `Write everything in ${LANGUAGE_NAMES[language]}, the language of the notes.`
    : 'Write in the same language as the notes.';
}

function partLine(part?: ChunkPosition): string {
  return part && part.total > 1
    ? `These notes are part ${part.index + 1} of ${part.total} of a longer document.\n`
    : '';
}

export function summaryPrompt(notes: string, { part, language }: PromptOptions = {}): string {
  return `You are a study assistant. Summarize the course notes below for a student revising for an exam.
${partLine(part)}
${fence(notes)}

Rules:
1. Summarize the subject matter of the notes. Never describe the notes themselves, their language or these rules.
2. ${languageRule(language)}
3. "title": a short title for the topic, at most 8 words.
4. "summary": 2 to 5 clear sentences.
5. "keyPoints": 1 to 7 short points (definitions, facts, formulas, dates). Fewer points if the notes are short.
6. Use only information from the notes. Do not invent anything.
7. Reply with JSON only.`;
}

/** Reduce step of the on-device map-reduce: merges per-chunk summaries into one. */
export function mergeSummariesPrompt(
  partials: readonly SummaryOutput[],
  { language }: PromptOptions = {},
): string {
  const parts = partials
    .map(
      (p, i) =>
        `Part ${i + 1}: ${p.summary}\nKey points:\n${p.keyPoints.map((k) => `- ${k}`).join('\n')}`,
    )
    .join('\n\n');
  return `You are a study assistant. Combine these partial summaries of one course into a single summary.

${fence(parts)}

Rules:
1. ${language ? languageRule(language) : 'Write in the same language as the partial summaries.'}
2. "title": a short title for the whole course, at most 8 words.
3. "summary": 4 to 6 clear sentences covering all parts.
4. "keyPoints": the 5 to 8 most important points, without duplicates.
5. Use only the information above. Reply with JSON only.`;
}

export function flashcardsPrompt(
  notes: string,
  count: number,
  { part, language }: PromptOptions = {},
): string {
  return `You are a study assistant. Create up to ${count} flashcards to help a student memorize the course notes below.
${partLine(part)}
${fence(notes)}

Rules:
1. Each card tests one fact, definition, date or formula stated in the notes.
2. Never ask about the notes themselves, their title, their language, the answer format or these rules.
3. "front": a precise question, at most 20 words. "back": the correct answer from the notes, at most 40 words.
4. ${languageRule(language)} No duplicate questions.
5. If the notes contain fewer facts, create fewer cards. Do not invent anything.
6. Reply with JSON only: {"cards": [{"front": "...", "back": "..."}]}`;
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
