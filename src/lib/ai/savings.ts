import type { CallRecord } from './types';

/**
 * Fixed per-request cost of a cloud call that the JSON body does not show: HTTP/2 headers in
 * both directions, the Firebase App Check token (a ~1 KB JWT) and the response's usage metadata.
 * TLS handshakes are ignored, so the estimate stays conservative.
 */
export const CLOUD_REQUEST_OVERHEAD_BYTES = 2048;

const encoder = new TextEncoder();
const byteLength = (value: unknown) => encoder.encode(JSON.stringify(value)).length;

/**
 * Estimates the mobile data a call would have used had it run in the cloud: the
 * `generateContent` request body (prompt + response schema) plus the response body.
 * Used to show users what on-device inference saved them; labelled as an estimate in the UI.
 */
export function estimateCloudBytes(
  prompt: string,
  outputText: string,
  responseSchema: unknown,
  /** Base64 length of the images sent inline with the prompt (a photo of notes: hundreds of KB). */
  imageBytes = 0,
): number {
  const request = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema },
  };
  const response = {
    candidates: [
      { content: { role: 'model', parts: [{ text: outputText }] }, finishReason: 'STOP' },
    ],
  };
  return byteLength(request) + byteLength(response) + imageBytes + CLOUD_REQUEST_OVERHEAD_BYTES;
}

export interface UsageDelta {
  onDeviceRequests: number;
  cloudRequests: number;
  bytesSaved: number;
}

/** Tallies a task's calls into counters for the "kept on your device" indicator. */
export function tallyCalls(
  calls: readonly CallRecord[],
  schemaFor: (call: CallRecord) => unknown,
): UsageDelta {
  return calls.reduce<UsageDelta>(
    (acc, call) =>
      call.source === 'on-device'
        ? {
            ...acc,
            onDeviceRequests: acc.onDeviceRequests + 1,
            bytesSaved:
              acc.bytesSaved +
              estimateCloudBytes(call.prompt, call.text, schemaFor(call), call.imageBytes),
          }
        : { ...acc, cloudRequests: acc.cloudRequests + 1 },
    { onDeviceRequests: 0, cloudRequests: 0, bytesSaved: 0 },
  );
}
