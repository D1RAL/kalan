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

export function quizPrompt(
  notes: string,
  count: number,
  { part, language }: PromptOptions = {},
): string {
  return `You are a study assistant. Write up to ${count} multiple-choice questions to test a student on the course notes below.
${partLine(part)}
${fence(notes)}

Rules:
1. Each question tests one fact, definition, cause, date or formula stated in the notes.
2. Never ask about the notes themselves, their title, their language, the answer format or these rules.
3. "question": at most 25 words. "answer": the correct answer from the notes, at most 15 words.
4. "distractors": 3 wrong answers that look plausible, of the same kind and length as the answer, but are wrong according to the notes.
5. "explanation": one sentence, based on the notes, saying why the answer is correct.
6. ${languageRule(language)} No duplicate questions.
7. If the notes contain fewer facts, write fewer questions. Do not invent anything.
8. Reply with JSON only: {"questions": [{"question": "...", "answer": "...", "distractors": ["...", "...", "..."], "explanation": "..."}]}`;
}

/** "Explain simply": rephrases one passage the student selected, with a concrete example. */
export function explainPrompt(
  passage: string,
  { topic, language }: PromptOptions & { topic?: string } = {},
): string {
  const about = topic ? ` from a course on "${topic.replace(/["\n]/g, ' ').slice(0, 120)}"` : '';
  return `You are a patient tutor. A student selected this passage${about} and does not understand it.

${fence(passage)}

Rules:
1. "explanation": explain the passage in 2 to 4 short, simple sentences, as to a 14-year-old. Define any technical word you use.
2. "example": one concrete example or comparison from everyday life that makes the idea easy to picture.
3. ${languageRule(language)}
4. Stay faithful to the passage. Do not add facts that contradict it.
5. Reply with JSON only: {"explanation": "...", "example": "..."}`;
}

/** Reads a photo of course notes (handwritten or printed); the image is sent before this text. */
export function transcribePrompt({ part }: Pick<PromptOptions, 'part'> = {}): string {
  const page =
    part && part.total > 1
      ? ` This is photo ${part.index + 1} of ${part.total} of the same notes.`
      : '';
  return `You are a study assistant. The image is a photo of a student's course notes, handwritten or printed.${page}

Rules:
1. "text": copy all the notes in the image, word for word, in their original language. Keep the line breaks, headings and lists.
2. Write formulas and chemical equations in plain text (for example: x^2 + 3x, 6 CO2 + 6 H2O).
3. Leave out anything that is not part of the notes: the desk, hands, page numbers, printed page decorations.
4. If a word is impossible to read, write [?] in its place. Never invent content.
5. "title": a short title for the topic of the notes, at most 8 words, in the language of the notes.
6. If the image contains no readable notes, reply {"title": "", "text": ""}.
7. Reply with JSON only: {"title": "...", "text": "..."}`;
}

/** What the study planner knows about one course. Built from data already on the device. */
export interface PlanCourse {
  title: string;
  /** On-device summary when there is one; otherwise `excerpt` stands in for it. */
  summary?: string;
  keyPoints?: readonly string[];
  /** Start of the raw notes, only for courses that have no summary yet. */
  excerpt?: string;
  /** Best quiz result, a signal of weak areas. */
  quizScore?: { correct: number; total: number };
  /** Flashcards due for review now. */
  dueCards: number;
}

/**
 * Compact description of the courses for the cloud planner. It is made of the summaries the
 * device already produced, not the notes themselves: the device compresses, the cloud plans,
 * and far less personal text leaves the device.
 */
export function courseDigest(courses: readonly PlanCourse[]): string {
  return courses
    .map((course, i) => {
      const lines = [`Course ${i + 1}: ${course.title}`];
      if (course.summary) lines.push(`Summary: ${course.summary}`);
      if (course.keyPoints?.length) {
        lines.push(`Key points:\n${course.keyPoints.map((point) => `- ${point}`).join('\n')}`);
      }
      if (!course.summary && course.excerpt) lines.push(`Notes (start): ${course.excerpt}`);
      const signals = [
        course.quizScore && `best quiz score ${course.quizScore.correct}/${course.quizScore.total}`,
        course.dueCards > 0 && `${course.dueCards} flashcards due`,
      ].filter(Boolean);
      if (signals.length) lines.push(`Progress: ${signals.join(', ')}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

export function studyPlanPrompt(
  digest: string,
  { days, minutesPerDay, language }: PromptOptions & { days: number; minutesPerDay: number },
): string {
  return `You are a study coach. A student has an exam in ${days} day${days === 1 ? '' : 's'} on the courses below and can study ${minutesPerDay} minutes a day.

${fence(digest)}

Rules:
1. "days": exactly ${days} entries, one per day, in order. Each has a "focus" (a few words) and 1 to 4 concrete "tasks" that fit in ${minutesPerDay} minutes.
2. Tasks use Kalan's tools: read the summary of a course, review its flashcards, take its quiz, or "explain simply" a hard passage.
3. Spend more time on weak courses (low quiz score, many flashcards due). Mix courses to space the revision.
4. Keep the last day for a light review of all courses, without new material.
5. "title": a short title for the plan. "overview": 1 or 2 sentences on the strategy.
6. "tips": 2 to 4 short, practical study tips for these courses.
7. ${languageRule(language)} Refer to the courses by their titles.
8. Reply with JSON only.`;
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
