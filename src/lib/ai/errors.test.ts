import { AIError, AIErrorCode } from 'firebase/ai';
import { describe, expect, it } from 'vitest';
import { classifyAIError, isRecoverableInCloud, KalanAIError } from './errors';

const fetchError = (status: number, message = 'boom') =>
  new AIError(AIErrorCode.FETCH_ERROR, message, { status, statusText: '' });

describe('classifyAIError', () => {
  it('detects quota errors', () => {
    expect(classifyAIError(fetchError(429), true).code).toBe('quota-exceeded');
  });

  it('detects App Check rejections', () => {
    expect(classifyAIError(fetchError(401), true).code).toBe('app-check');
    expect(
      classifyAIError(fetchError(403, 'Firebase App Check token is invalid.'), true).code,
    ).toBe('app-check');
  });

  it('separates a disabled cloud API from a missing local Prompt API', () => {
    const cloud = new AIError(
      AIErrorCode.API_NOT_ENABLED,
      'Enable firebasevertexai.googleapis.com',
    );
    const local = new AIError(
      AIErrorCode.API_NOT_ENABLED,
      'Local LanguageModel API not available in this environment.',
    );
    expect(classifyAIError(cloud, true).code).toBe('api-not-enabled');
    expect(classifyAIError(local, true).code).toBe('on-device-unavailable');
    expect(classifyAIError(fetchError(400, 'API key not valid.'), true).code).toBe(
      'api-not-enabled',
    );
    const unfinished = fetchError(400, 'Firebase AI Logic genai config not found.');
    expect(classifyAIError(unfinished, true).code).toBe('api-not-enabled');
  });

  it('reports a generic 403 as access denied (AI Logic setup or App Check)', () => {
    const denied = fetchError(403, 'Permission denied on the service.');
    expect(classifyAIError(denied, true).code).toBe('access-denied');
    const disabled = new AIError(AIErrorCode.API_NOT_ENABLED, 'Enable the API', {
      status: 403,
      statusText: '',
    });
    expect(classifyAIError(disabled, true).code).toBe('api-not-enabled');
  });

  it('maps Prompt API exceptions', () => {
    expect(classifyAIError(new DOMException('too big', 'QuotaExceededError'), true).code).toBe(
      'input-too-large',
    );
    expect(classifyAIError(new DOMException('no', 'NotSupportedError'), true).code).toBe(
      'on-device-unavailable',
    );
  });

  it('recognizes network failures as offline', () => {
    expect(classifyAIError(new TypeError('Failed to fetch'), true).code).toBe('offline');
    expect(classifyAIError(new AIError(AIErrorCode.ERROR, 'Error fetching: x'), false).code).toBe(
      'offline',
    );
  });

  it('keeps Kalan errors as they are', () => {
    const error = new KalanAIError('invalid-output', 'bad');
    expect(classifyAIError(error, true)).toBe(error);
  });
});

describe('isRecoverableInCloud', () => {
  it('only retries on-device-side failures in the cloud', () => {
    expect(isRecoverableInCloud(new KalanAIError('input-too-large', ''))).toBe(true);
    expect(isRecoverableInCloud(new KalanAIError('invalid-output', ''))).toBe(true);
    expect(isRecoverableInCloud(new KalanAIError('app-check', ''))).toBe(false);
    expect(isRecoverableInCloud(new KalanAIError('offline', ''))).toBe(false);
  });
});
