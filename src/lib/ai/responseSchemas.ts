import { Schema, type ObjectSchema } from 'firebase/ai';
import type { OutputKind } from './types';

/**
 * Response schemas sent to the models (structured output), built with the Firebase AI Logic
 * `Schema` helpers. They mirror the zod schemas in `schemas.ts`, which re-validate every answer.
 *
 * Kept deliberately minimal (objects, arrays, strings; no min/max keywords) so the same schema
 * is accepted both by Gemini in the cloud and by Chrome's on-device constrained decoding.
 */
export const RESPONSE_SCHEMAS: Readonly<Record<OutputKind, ObjectSchema>> = {
  summary: Schema.object({
    properties: {
      title: Schema.string(),
      summary: Schema.string(),
      keyPoints: Schema.array({ items: Schema.string() }),
    },
  }),
  flashcards: Schema.object({
    properties: {
      cards: Schema.array({
        items: Schema.object({
          properties: {
            front: Schema.string(),
            back: Schema.string(),
          },
        }),
      }),
    },
  }),
  quiz: Schema.object({
    properties: {
      questions: Schema.array({
        items: Schema.object({
          properties: {
            question: Schema.string(),
            answer: Schema.string(),
            distractors: Schema.array({ items: Schema.string() }),
            explanation: Schema.string(),
          },
        }),
      }),
    },
  }),
  explain: Schema.object({
    properties: {
      explanation: Schema.string(),
      example: Schema.string(),
    },
  }),
  transcribe: Schema.object({
    properties: {
      title: Schema.string(),
      text: Schema.string(),
    },
  }),
  'study-plan': Schema.object({
    properties: {
      title: Schema.string(),
      overview: Schema.string(),
      days: Schema.array({
        items: Schema.object({
          properties: {
            focus: Schema.string(),
            tasks: Schema.array({ items: Schema.string() }),
          },
        }),
      }),
      tips: Schema.array({ items: Schema.string() }),
    },
  }),
};

/**
 * Plain JSON Schema for Chrome's `responseConstraint`.
 *
 * `Schema` instances only compute `required` in their `toJSON()`; serializing them yields the
 * same plain JSON Schema the docs show as valid for both backends, without relying on how the
 * browser converts class instances.
 */
export function toPlainJsonSchema(schema: ObjectSchema): Record<string, unknown> {
  return JSON.parse(JSON.stringify(schema)) as Record<string, unknown>;
}
