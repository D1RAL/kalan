import { describe, expect, it } from 'vitest';
import {
  readAiSettings,
  sanitizeThresholds,
  DEFAULT_CLOUD_MODEL,
  REMOTE_CONFIG_KEYS,
} from './config';
import { CLOUD_REQUEST_OVERHEAD_BYTES, estimateCloudBytes, tallyCalls } from './savings';
import type { CallRecord } from './types';

describe('estimateCloudBytes', () => {
  it('counts prompt, output and fixed overhead', () => {
    const bytes = estimateCloudBytes('a'.repeat(1000), 'b'.repeat(500), { type: 'object' });
    expect(bytes).toBeGreaterThan(1500 + CLOUD_REQUEST_OVERHEAD_BYTES);
    expect(bytes).toBeLessThan(1500 + CLOUD_REQUEST_OVERHEAD_BYTES + 400);
  });

  it('counts UTF-8 bytes, not characters (accented French notes cost more)', () => {
    const ascii = estimateCloudBytes('e'.repeat(100), '', {});
    const accented = estimateCloudBytes('é'.repeat(100), '', {});
    expect(accented - ascii).toBe(100);
  });
});

describe('tallyCalls', () => {
  const call = (source: CallRecord['source']): CallRecord => ({
    prompt: 'p',
    output: 'summary',
    text: 't',
    source,
    durationMs: 1,
  });

  it('only credits savings for on-device calls', () => {
    const delta = tallyCalls([call('on-device'), call('cloud'), call('on-device')], () => ({}));
    expect(delta.onDeviceRequests).toBe(2);
    expect(delta.cloudRequests).toBe(1);
    expect(delta.bytesSaved).toBe(2 * estimateCloudBytes('p', 't', {}));
  });

  it('credits the photo a cloud call would have uploaded', () => {
    const photo = { ...call('on-device'), imageBytes: 300_000 };
    const delta = tallyCalls([photo], () => ({}));
    expect(delta.bytesSaved).toBe(estimateCloudBytes('p', 't', {}) + 300_000);
  });
});

describe('Remote Config settings', () => {
  it('clamps unsafe threshold values', () => {
    expect(
      sanitizeThresholds({ maxLocalInputChars: 0, localChunkChars: 99999, maxLocalChunks: -3 }),
    ).toEqual({ maxLocalInputChars: 1000, localChunkChars: 1000, maxLocalChunks: 1 });
    expect(sanitizeThresholds({ maxLocalInputChars: Number.NaN })).toMatchObject({
      maxLocalInputChars: 8000,
    });
  });

  it('rejects a malformed cloud model name', () => {
    const values: Record<string, string | number> = {
      [REMOTE_CONFIG_KEYS.maxLocalInputChars]: 9000,
      [REMOTE_CONFIG_KEYS.localChunkChars]: 5000,
      [REMOTE_CONFIG_KEYS.maxLocalChunks]: 4,
      [REMOTE_CONFIG_KEYS.cloudModel]: 'gemini 3; drop table',
    };
    const settings = readAiSettings({
      number: (k) => Number(values[k]),
      string: (k) => String(values[k]),
    });
    expect(settings.cloudModel).toBe(DEFAULT_CLOUD_MODEL);
    expect(settings.thresholds).toEqual({
      maxLocalInputChars: 9000,
      localChunkChars: 5000,
      maxLocalChunks: 4,
    });
  });
});
