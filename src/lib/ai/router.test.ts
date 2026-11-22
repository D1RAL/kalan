import { InferenceMode } from 'firebase/ai';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTER_THRESHOLDS } from './config';
import { decideRoute, estimateChunkCount, type RouteInput } from './router';

const thresholds = { maxLocalInputChars: 8000, localChunkChars: 6000, maxLocalChunks: 6 };

function input(overrides: Partial<RouteInput> = {}): RouteInput {
  return {
    task: 'summary',
    inputChars: 2000,
    online: true,
    onDevice: 'available',
    dataSaver: false,
    thresholds,
    ...overrides,
  };
}

describe('decideRoute — on-device-preferred tasks', () => {
  it('runs short input locally and lets the SDK fall back when the cloud is allowed', () => {
    const d = decideRoute(input());
    expect(d.target).toBe('on-device');
    expect(d.mode).toBe(InferenceMode.PREFER_ON_DEVICE);
    expect(d.strategy).toBe('single');
    expect(d.cloudFallbackAllowed).toBe(true);
    expect(d.reason.code).toBe('local-ready');
  });

  it('forbids any cloud fallback when offline', () => {
    const d = decideRoute(input({ online: false }));
    expect(d.target).toBe('on-device');
    expect(d.mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(d.cloudFallbackAllowed).toBe(false);
  });

  it('forbids any cloud fallback with Data Saver on', () => {
    const d = decideRoute(input({ dataSaver: true }));
    expect(d.mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(d.cloudFallbackAllowed).toBe(false);
  });

  it('treats input exactly at the limit as fitting on-device', () => {
    const d = decideRoute(input({ inputChars: 8000 }));
    expect(d.target).toBe('on-device');
  });

  it('sends long input to the cloud in one pass when online', () => {
    const d = decideRoute(input({ inputChars: 8001 }));
    expect(d.target).toBe('cloud');
    expect(d.mode).toBe(InferenceMode.ONLY_IN_CLOUD);
    expect(d.reason).toEqual({ code: 'cloud-long-input', params: { chars: 8001, limit: 8000 } });
  });

  it('chunks long input on-device when offline', () => {
    const d = decideRoute(input({ inputChars: 20000, online: false }));
    expect(d.target).toBe('on-device');
    expect(d.mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(d.strategy).toBe('chunked');
    expect(d.chunks).toBe(4);
    expect(d.reason.code).toBe('local-chunked-offline');
  });

  it('chunks long input on-device with Data Saver instead of using the cloud', () => {
    const d = decideRoute(input({ inputChars: 20000, dataSaver: true }));
    expect(d.strategy).toBe('chunked');
    expect(d.reason.code).toBe('local-chunked-data-saver');
  });

  it('queues input too long even for chunking when the cloud is not allowed', () => {
    const d = decideRoute(input({ inputChars: 6000 * 6 + 1, online: false }));
    expect(d.target).toBe('queue');
    expect(d.mode).toBeNull();
    expect(d.reason.code).toBe('queue-offline');
  });

  it('never chunks a non-chunkable task', () => {
    const d = decideRoute(input({ task: 'explain', inputChars: 9000, online: false }));
    expect(d.target).toBe('queue');
  });

  it('uses the cloud when the local model is unavailable', () => {
    const d = decideRoute(input({ onDevice: 'unsupported' }));
    expect(d.target).toBe('cloud');
    expect(d.mode).toBe(InferenceMode.ONLY_IN_CLOUD);
    expect(d.reason).toEqual({
      code: 'cloud-local-unavailable',
      params: { status: 'unsupported' },
    });
  });

  it('keeps PREFER_ON_DEVICE while the model downloads so the SDK can switch when ready', () => {
    const d = decideRoute(input({ onDevice: 'downloading' }));
    expect(d.target).toBe('cloud');
    expect(d.mode).toBe(InferenceMode.PREFER_ON_DEVICE);
    expect(d.reason.code).toBe('cloud-local-downloading');
  });

  it('explains that the local model is not installed yet', () => {
    const d = decideRoute(input({ onDevice: 'downloadable' }));
    expect(d.mode).toBe(InferenceMode.PREFER_ON_DEVICE);
    expect(d.reason.code).toBe('cloud-local-not-installed');
  });

  it('waits for the download with Data Saver on', () => {
    const d = decideRoute(input({ onDevice: 'downloading', dataSaver: true }));
    expect(d.target).toBe('on-device');
    expect(d.mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(d.reason.code).toBe('local-waiting-download');
  });

  it('queues when offline and the local model is not ready', () => {
    for (const onDevice of ['downloading', 'downloadable', 'unavailable', 'unsupported'] as const) {
      const d = decideRoute(input({ onDevice, online: false }));
      expect(d.target).toBe('queue');
      expect(d.reason.code).toBe('queue-offline');
    }
  });

  it('defers to the queue with Data Saver when there is no local model', () => {
    const d = decideRoute(input({ onDevice: 'unsupported', dataSaver: true }));
    expect(d.target).toBe('queue');
    expect(d.reason.code).toBe('queue-data-saver');
  });

  it('never returns ONLY_ON_DEVICE unless the model is available or downloading', () => {
    const statuses = ['unknown', 'unsupported', 'unavailable', 'downloadable'] as const;
    for (const onDevice of statuses) {
      for (const online of [true, false]) {
        for (const dataSaver of [true, false]) {
          const d = decideRoute(input({ onDevice, online, dataSaver }));
          expect(d.mode).not.toBe(InferenceMode.ONLY_ON_DEVICE);
        }
      }
    }
  });
});

describe('decideRoute — cloud-preferred tasks', () => {
  it('runs in the cloud with an on-device safety net when the input fits locally', () => {
    const d = decideRoute(input({ task: 'study-plan' }));
    expect(d.target).toBe('cloud');
    expect(d.mode).toBe(InferenceMode.PREFER_IN_CLOUD);
    expect(d.reason.code).toBe('cloud-complex-task');
  });

  it('uses ONLY_IN_CLOUD when the local model could not take over', () => {
    expect(decideRoute(input({ task: 'study-plan', inputChars: 50000 })).mode).toBe(
      InferenceMode.ONLY_IN_CLOUD,
    );
    expect(decideRoute(input({ task: 'study-plan', onDevice: 'unsupported' })).mode).toBe(
      InferenceMode.ONLY_IN_CLOUD,
    );
  });

  it('is queued offline and deferred with Data Saver', () => {
    expect(decideRoute(input({ task: 'study-plan', online: false })).reason.code).toBe(
      'queue-offline',
    );
    expect(decideRoute(input({ task: 'study-plan', dataSaver: true })).reason.code).toBe(
      'queue-data-saver',
    );
  });
});

describe('estimateChunkCount', () => {
  it('rounds up and never returns less than one chunk', () => {
    expect(estimateChunkCount(0, 6000)).toBe(1);
    expect(estimateChunkCount(6000, 6000)).toBe(1);
    expect(estimateChunkCount(6001, 6000)).toBe(2);
  });

  it('works with the production defaults', () => {
    expect(estimateChunkCount(20000, DEFAULT_ROUTER_THRESHOLDS.localChunkChars)).toBe(4);
  });
});
