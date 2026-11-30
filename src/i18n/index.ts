import type { RouteReason } from '../lib/ai/router';
import { en, type MessageKey } from './en';

export type { MessageKey };

export type MessageParams = Record<string, string | number>;

const catalog: Record<MessageKey, string> = en;

/** Translates a key, filling `{placeholders}` from `params`. */
export function t(key: MessageKey, params?: MessageParams): string {
  const template = catalog[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Picks the singular or plural message for a count and fills `{count}`. */
export function plural(
  count: number,
  one: MessageKey,
  other: MessageKey,
  params: MessageParams = {},
): string {
  return t(count === 1 ? one : other, { ...params, count });
}

/** Human-readable explanation of a Smart Router decision. */
export function reasonText(reason: RouteReason): string {
  return t(`reason.${reason.code}`, reason.params);
}

const numberFormat = new Intl.NumberFormat('en');

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Human-readable byte size (decimal units, as phone data plans count them). */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function formatSeconds(ms: number): string {
  return t('task.duration', { seconds: (ms / 1000).toFixed(ms < 10_000 ? 1 : 0) });
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(timestamp);
}

/** "Mon, Dec 1": a day of a study plan. */
export function formatDay(timestamp: number): string {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(timestamp);
}

export function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('en', { timeStyle: 'medium' }).format(timestamp);
}
