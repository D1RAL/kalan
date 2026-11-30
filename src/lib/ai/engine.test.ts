import { InferenceMode } from 'firebase/ai';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AI_SETTINGS } from './config';
import {
  explainTask,
  flashcardCountFor,
  flashcardsTask,
  planLanguage,
  quizQuestionCountFor,
  quizTask,
  resultSource,
  runTask,
  studyPlanTask,
  summaryTask,
  transcribeTask,
  type ModeGenerate,
  type RoutingContext,
} from './engine';
import type { CallRecord, CallSource } from './types';

const SUMMARY = JSON.stringify({ title: 'T', summary: 'S.', keyPoints: ['K1', 'K2'] });

const context = (overrides: Partial<RoutingContext> = {}): RoutingContext => ({
  online: true,
  onDevice: 'available',
  dataSaver: false,
  settings: DEFAULT_AI_SETTINGS,
  ...overrides,
});

/** Fake hybrid client: answers by output kind and reports a source per inference mode. */
function fakeClient(
  answer: (prompt: string) => string,
  sourceFor: (mode: InferenceMode) => CallSource = (mode) =>
    mode === InferenceMode.ONLY_IN_CLOUD || mode === InferenceMode.PREFER_IN_CLOUD
      ? 'cloud'
      : 'on-device',
) {
  return vi.fn<ModeGenerate>(async (prompt, output, mode) => ({
    prompt,
    output,
    text: answer(prompt),
    source: sourceFor(mode),
    durationMs: 5,
  }));
}

const paragraph = (i: number) => `Paragraph ${i}. ${'Lorem ipsum dolor sit amet. '.repeat(40)}`;
const longText = Array.from({ length: 8 }, (_, i) => paragraph(i)).join('\n\n');

describe('runTask', () => {
  it('runs short notes on-device with PREFER_ON_DEVICE and logs the outcome', async () => {
    const generate = fakeClient(() => SUMMARY);
    const finish = vi.fn();
    const log = vi.fn(() => finish);
    const run = await runTask(summaryTask, 'Short notes.', context(), { generate, log });

    expect(run.status).toBe('done');
    if (run.status !== 'done') return;
    expect(run.source).toBe('on-device');
    expect(generate).toHaveBeenCalledWith(
      expect.any(String),
      'summary',
      InferenceMode.PREFER_ON_DEVICE,
      undefined, // no image
    );
    expect(log).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'done', source: 'on-device' }),
    );
  });

  it('queues without calling any model when nothing can run', async () => {
    const generate = fakeClient(() => SUMMARY);
    const run = await runTask(
      summaryTask,
      'Notes',
      context({ online: false, onDevice: 'unsupported' }),
      {
        generate,
      },
    );
    expect(run).toMatchObject({
      status: 'queued',
      decision: { reason: { code: 'queue-offline' } },
    });
    expect(generate).not.toHaveBeenCalled();
  });

  it('map-reduces long notes on-device when offline: one call per chunk plus a merge', async () => {
    const generate = fakeClient(() => SUMMARY);
    const run = await runTask(summaryTask, longText, context({ online: false }), { generate });

    expect(run.status).toBe('done');
    if (run.status !== 'done') return;
    expect(run.decision.strategy).toBe('chunked');
    const chunkCalls = generate.mock.calls.filter(([p]) => p.includes('These notes are part'));
    expect(chunkCalls.length).toBeGreaterThan(1);
    expect(generate).toHaveBeenCalledTimes(chunkCalls.length + 1);
    expect(generate.mock.calls.every(([, , mode]) => mode === InferenceMode.ONLY_ON_DEVICE)).toBe(
      true,
    );
  });

  it('escalates to the cloud when the on-device output stays invalid', async () => {
    const generate = vi.fn<ModeGenerate>(async (prompt, output, mode) => ({
      prompt,
      output,
      text: mode === InferenceMode.ONLY_IN_CLOUD ? SUMMARY : 'not json',
      source: mode === InferenceMode.ONLY_IN_CLOUD ? 'cloud' : 'on-device',
      durationMs: 5,
    }));
    const finish = vi.fn();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const run = await runTask(summaryTask, 'Notes', context(), {
      generate,
      log: () => finish,
    });

    expect(run).toMatchObject({ status: 'done', escalated: true, source: 'cloud' });
    // The on-device cause stays visible, with an excerpt of the invalid answer.
    expect(finish).toHaveBeenCalledWith(
      expect.objectContaining({
        localErrorCode: 'invalid-output',
        localErrorMessage: expect.stringContaining('Output: "not json"'),
      }),
    );
    // Two on-device attempts (first answer + correction retry), then one cloud call.
    expect(generate.mock.calls.map(([, , mode]) => mode)).toEqual([
      InferenceMode.PREFER_ON_DEVICE,
      InferenceMode.PREFER_ON_DEVICE,
      InferenceMode.ONLY_IN_CLOUD,
    ]);
  });

  it('never escalates to the cloud with Data Saver on', async () => {
    const generate = fakeClient(() => 'not json');
    await expect(
      runTask(summaryTask, 'Notes', context({ dataSaver: true }), { generate }),
    ).rejects.toMatchObject({ code: 'invalid-output' });
    expect(generate.mock.calls.every(([, , mode]) => mode === InferenceMode.ONLY_ON_DEVICE)).toBe(
      true,
    );
  });

  it('queues a cloud task when the network drops mid-request', async () => {
    const generate = vi.fn<ModeGenerate>(async () => {
      throw new TypeError('Failed to fetch');
    });
    const run = await runTask(summaryTask, longText, context(), { generate });
    expect(run).toMatchObject({
      status: 'queued',
      decision: { reason: { code: 'queue-offline' } },
    });
  });

  it('builds a deduped, capped flashcard deck from chunked runs', async () => {
    let n = 0;
    const generate = fakeClient(() =>
      JSON.stringify({
        cards: [
          { front: `Question ${n++}?`, back: 'Answer' },
          { front: 'Same question?', back: 'Answer' },
        ],
      }),
    );
    const run = await runTask(flashcardsTask, longText, context({ online: false }), { generate });
    expect(run.status).toBe('done');
    if (run.status !== 'done') return;
    const fronts = run.data.cards.map((c) => c.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(fronts.filter((f) => f === 'Same question?')).toHaveLength(1);
    expect(run.data.cards.length).toBeLessThanOrEqual(flashcardCountFor(longText.length));
  });
});

describe('quizTask', () => {
  const question = (q: string, distractors: string[] = ['B', 'C', 'D']) => ({
    question: q,
    answer: 'A',
    distractors,
    explanation: 'Because the notes say so.',
  });

  it('runs on-device and keeps only usable questions', async () => {
    const generate = fakeClient(() =>
      JSON.stringify({ questions: [question('Q1?'), question('Q1?'), question('Q2?', ['a'])] }),
    );
    const run = await runTask(quizTask, 'Short notes about cells.', context(), { generate });

    expect(run).toMatchObject({ status: 'done', source: 'on-device' });
    if (run.status !== 'done') return;
    expect(generate).toHaveBeenCalledWith(
      expect.stringContaining('multiple-choice'),
      'quiz',
      InferenceMode.PREFER_ON_DEVICE,
      undefined, // no image
    );
    expect(run.data.questions.map((q) => q.question)).toEqual(['Q1?']);
  });

  it('recovers in the cloud when the on-device quiz has no usable question', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // On-device, the only wrong answer repeats the right one ("a" vs "A"); the cloud's is usable.
    const generate = vi.fn<ModeGenerate>(async (prompt, output, mode) => ({
      prompt,
      output,
      text: JSON.stringify({
        questions: [question('Q?', mode === InferenceMode.ONLY_IN_CLOUD ? ['B'] : ['a'])],
      }),
      source: mode === InferenceMode.ONLY_IN_CLOUD ? 'cloud' : 'on-device',
      durationMs: 5,
    }));
    const run = await runTask(quizTask, 'Notes', context(), { generate });
    expect(run).toMatchObject({ status: 'done', source: 'cloud', escalated: true });
  });

  it('writes questions per chunk offline and caps the quiz', async () => {
    let n = 0;
    const generate = fakeClient(() =>
      JSON.stringify({ questions: [question(`Q${n++}?`), question(`Q${n++}?`)] }),
    );
    const run = await runTask(quizTask, longText, context({ online: false }), { generate });

    expect(run.status).toBe('done');
    if (run.status !== 'done') return;
    expect(run.decision.strategy).toBe('chunked');
    expect(generate.mock.calls.every(([, , mode]) => mode === InferenceMode.ONLY_ON_DEVICE)).toBe(
      true,
    );
    expect(run.data.questions.length).toBeLessThanOrEqual(quizQuestionCountFor(longText.length));
  });
});

describe('explainTask', () => {
  const EXPLAIN = JSON.stringify({ explanation: 'Plants make food.', example: 'Like cooking.' });

  it('runs one on-device pass, in the language of the whole material', async () => {
    const generate = fakeClient(() => EXPLAIN);
    const task = explainTask({
      topic: 'La photosynthèse',
      materialText:
        'La photosynthèse est le processus par lequel les plantes fabriquent leur nourriture.',
    });
    const run = await runTask(task, 'chlorophylle', context(), { generate });

    expect(run).toMatchObject({ status: 'done', source: 'on-device' });
    expect(generate).toHaveBeenCalledOnce();
    const [prompt, output, mode] = generate.mock.calls[0] ?? [];
    expect(output).toBe('explain');
    expect(mode).toBe(InferenceMode.PREFER_ON_DEVICE);
    expect(prompt).toContain('Write everything in French');
    expect(prompt).toContain('La photosynthèse');
  });

  it('is reported as not runnable offline without the on-device model', async () => {
    const generate = fakeClient(() => EXPLAIN);
    const run = await runTask(
      explainTask({}),
      'passage',
      context({ online: false, onDevice: 'unsupported' }),
      { generate },
    );
    expect(run).toMatchObject({ status: 'queued' });
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('transcribeTask', () => {
  const image = { mimeType: 'image/jpeg' as const, data: 'BASE64' };

  it('sends the photo with the prompt, on-device first', async () => {
    const generate = fakeClient(() => JSON.stringify({ title: 'Cells', text: 'Mitosis...' }));
    const run = await runTask(transcribeTask(image), '', context(), { generate });

    expect(run).toMatchObject({ status: 'done', source: 'on-device' });
    expect(generate).toHaveBeenCalledWith(
      expect.stringContaining('photo'),
      'transcribe',
      InferenceMode.PREFER_ON_DEVICE,
      [image],
    );
  });

  it('keeps the photo on the correction retry and accepts "no readable notes"', async () => {
    const answers = ['not json', JSON.stringify({ title: '', text: '' })];
    const generate = fakeClient(() => answers.shift() ?? '');
    const run = await runTask(transcribeTask(image, { index: 1, total: 3 }), '', context(), {
      generate,
    });

    expect(run).toMatchObject({ status: 'done', data: { text: '' } });
    expect(generate.mock.calls.every(([, , , images]) => images?.[0] === image)).toBe(true);
    expect(generate.mock.calls[0]?.[0]).toContain('photo 2 of 3');
  });
});

describe('studyPlanTask', () => {
  const PLAN = JSON.stringify({
    title: 'Plan',
    overview: 'Weak courses first.',
    days: [1, 2, 3, 4].map((i) => ({ focus: `Day ${i}`, tasks: ['a', 'b', 'c', 'd', 'e'] })),
    tips: ['Sleep well.'],
  });

  it('runs in the cloud on purpose, and caps the plan to the requested days', async () => {
    const generate = fakeClient(() => PLAN);
    const run = await runTask(studyPlanTask({ days: 3, minutesPerDay: 60 }), 'digest', context(), {
      generate,
    });

    expect(run).toMatchObject({ status: 'done', source: 'cloud' });
    if (run.status !== 'done') return;
    expect(run.decision.reason.code).toBe('cloud-complex-task');
    // Nano is ready and the digest fits it, so the device may rescue a failed cloud call.
    expect(generate.mock.calls[0]?.[2]).toBe(InferenceMode.PREFER_IN_CLOUD);
    expect(run.data.days).toHaveLength(3);
    expect(run.data.days[0]?.tasks).toHaveLength(4);
    expect(generate.mock.calls[0]?.[0]).toContain('exactly 3 entries');
  });

  it('writes the plan in the courses’ shared language, English when they differ', () => {
    const fr = 'La photosynthèse est le processus par lequel les plantes fabriquent leur sucre.';
    const en = 'Photosynthesis is the process by which plants make their own food.';
    expect(planLanguage([fr, fr])).toBe('fr');
    expect(planLanguage([fr, en])).toBe('en');
    expect(planLanguage(['?'])).toBe('en');
  });

  it('waits for the network offline, without calling any model', async () => {
    const generate = fakeClient(() => PLAN);
    const run = await runTask(
      studyPlanTask({ days: 3, minutesPerDay: 60 }),
      'digest',
      context({ online: false }),
      { generate },
    );
    expect(run).toMatchObject({
      status: 'queued',
      decision: { reason: { code: 'queue-offline' } },
    });
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('helpers', () => {
  const call = (source: CallSource): CallRecord => ({
    prompt: '',
    output: 'summary',
    text: '',
    source,
    durationMs: 0,
  });

  it('reports hybrid only when both sources were used', () => {
    expect(resultSource([call('on-device'), call('on-device')])).toBe('on-device');
    expect(resultSource([call('cloud')])).toBe('cloud');
    expect(resultSource([call('on-device'), call('cloud')])).toBe('hybrid');
  });

  it('scales flashcards with the material length within bounds', () => {
    // Short notes get few cards, so a small model is not pushed to invent filler cards.
    expect(flashcardCountFor(115)).toBe(2);
    expect(flashcardCountFor(1341)).toBe(5);
    expect(flashcardCountFor(100000)).toBe(15);
  });
});
