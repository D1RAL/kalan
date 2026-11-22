import { InferenceMode } from 'firebase/ai';
import type { RouterThresholds } from './config';
import { TASK_PROFILES } from './tasks';
import type { OnDeviceStatus, TaskKind } from './types';

/** Everything the Smart Router looks at. All fields are plain data: the router is a pure function. */
export interface RouteInput {
  task: TaskKind;
  /** Length of the text the task works on, in characters. */
  inputChars: number;
  online: boolean;
  onDevice: OnDeviceStatus;
  /** User preference: keep AI on the device and defer anything that needs the cloud. */
  dataSaver: boolean;
  thresholds: RouterThresholds;
}

/** Machine-readable reason for a decision. Rendered to text by the UI (see `i18n`). */
export type RouteReasonCode =
  | 'local-ready'
  | 'local-chunked-offline'
  | 'local-chunked-data-saver'
  | 'local-waiting-download'
  | 'cloud-long-input'
  | 'cloud-local-unavailable'
  | 'cloud-local-not-installed'
  | 'cloud-local-downloading'
  | 'cloud-complex-task'
  | 'queue-offline'
  | 'queue-data-saver';

export interface RouteReason {
  code: RouteReasonCode;
  params: Record<string, string | number>;
}

export interface RouteDecision {
  /** Where the router expects the task to run. `queue` = deferred until conditions change. */
  target: 'on-device' | 'cloud' | 'queue';
  /**
   * The Firebase AI Logic inference mode to run with (`null` when queued).
   * `ONLY_*` is used whenever the other side is not acceptable (offline, Data Saver, input too
   * long for the device); `PREFER_*` when the SDK may legitimately fall back.
   */
  mode: InferenceMode | null;
  /** `chunked` = split the input and map-reduce it on-device. */
  strategy: 'single' | 'chunked';
  /** Number of on-device chunks the plan expects (1 for a single pass). */
  chunks: number;
  /** Whether the engine may re-run the task in the cloud if the on-device attempt fails. */
  cloudFallbackAllowed: boolean;
  reason: RouteReason;
}

/** Estimated number of chunks a text of `chars` characters splits into. */
export function estimateChunkCount(chars: number, chunkChars: number): number {
  return Math.max(1, Math.ceil(chars / Math.max(1, chunkChars)));
}

/**
 * The Smart Router: decides, for one task, where it should run and with which inference mode.
 *
 * Rules, in priority order:
 * 1. Cloud-preferred tasks (multi-chapter reasoning) run in the cloud when it is allowed,
 *    otherwise they are queued (offline) or deferred (Data Saver).
 * 2. On-device-preferred tasks run locally when the model is ready and the input fits.
 * 3. Long input goes to the cloud for a single high-quality pass, unless the cloud is not
 *    allowed: then it is chunked and map-reduced on-device (within `maxLocalChunks`).
 * 4. If the local model is not ready, the cloud is used when allowed. With Data Saver on and a
 *    download in progress, the task waits for the local model instead.
 * 5. Anything that cannot run now is queued and re-routed when connectivity, Data Saver or the
 *    on-device model changes.
 *
 * "Cloud allowed" means online AND Data Saver off. The router never returns `ONLY_ON_DEVICE`
 * unless the on-device model exists: the SDK silently uses the cloud when the Prompt API is
 * missing, which would break the offline / Data Saver promise.
 *
 * @returns a decision with a reason code the UI turns into a human-readable explanation.
 */
export function decideRoute(input: RouteInput): RouteDecision {
  const { task, inputChars, online, onDevice, dataSaver, thresholds } = input;
  const profile = TASK_PROFILES[task];
  const cloudAllowed = online && !dataSaver;
  const fitsLocal = inputChars <= thresholds.maxLocalInputChars;
  const chunks = estimateChunkCount(inputChars, thresholds.localChunkChars);
  const canChunk = profile.chunkable && chunks <= thresholds.maxLocalChunks;
  const localReady = onDevice === 'available';
  const sizeParams = { chars: inputChars, limit: thresholds.maxLocalInputChars };

  const decision = (
    target: RouteDecision['target'],
    mode: InferenceMode | null,
    code: RouteReasonCode,
    params: Record<string, string | number> = {},
    strategy: RouteDecision['strategy'] = 'single',
  ): RouteDecision => ({
    target,
    mode,
    strategy,
    chunks: strategy === 'chunked' ? chunks : 1,
    cloudFallbackAllowed: target === 'on-device' && cloudAllowed,
    reason: { code, params },
  });

  const queue = (extra: Record<string, string | number> = {}): RouteDecision =>
    decision('queue', null, online ? 'queue-data-saver' : 'queue-offline', extra);

  // Rule 1 — tasks that need the cloud model.
  if (profile.preference === 'cloud') {
    if (!cloudAllowed) return queue();
    // The local model can rescue a failed cloud call only if the input fits it.
    const mode =
      localReady && fitsLocal ? InferenceMode.PREFER_IN_CLOUD : InferenceMode.ONLY_IN_CLOUD;
    return decision('cloud', mode, 'cloud-complex-task');
  }

  // Rules 2 & 3 — the on-device model is ready.
  if (localReady) {
    if (fitsLocal) {
      // Offline or Data Saver: the cloud is off-limits, so forbid the SDK from falling back.
      const mode = cloudAllowed ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_ON_DEVICE;
      return decision('on-device', mode, 'local-ready', sizeParams);
    }
    if (cloudAllowed) {
      return decision('cloud', InferenceMode.ONLY_IN_CLOUD, 'cloud-long-input', sizeParams);
    }
    if (canChunk) {
      return decision(
        'on-device',
        InferenceMode.ONLY_ON_DEVICE,
        online ? 'local-chunked-data-saver' : 'local-chunked-offline',
        { chunks, chars: inputChars },
        'chunked',
      );
    }
    return queue({
      chars: inputChars,
      limit: thresholds.maxLocalInputChars * thresholds.maxLocalChunks,
    });
  }

  // Rule 4 — the on-device model is not ready.
  if (cloudAllowed) {
    if (!fitsLocal) {
      return decision('cloud', InferenceMode.ONLY_IN_CLOUD, 'cloud-long-input', sizeParams);
    }
    if (onDevice === 'downloading' || onDevice === 'downloadable') {
      // PREFER_ON_DEVICE: the SDK uses the cloud now and switches to local as soon as it is ready.
      const code =
        onDevice === 'downloading' ? 'cloud-local-downloading' : 'cloud-local-not-installed';
      return decision('cloud', InferenceMode.PREFER_ON_DEVICE, code);
    }
    return decision('cloud', InferenceMode.ONLY_IN_CLOUD, 'cloud-local-unavailable', {
      status: onDevice,
    });
  }

  // Data Saver while Chrome is downloading the model: ONLY_ON_DEVICE waits for the download.
  if (online && onDevice === 'downloading' && (fitsLocal || canChunk)) {
    return decision(
      'on-device',
      InferenceMode.ONLY_ON_DEVICE,
      'local-waiting-download',
      fitsLocal ? {} : { chunks },
      fitsLocal ? 'single' : 'chunked',
    );
  }

  // Rule 5 — nothing can run right now.
  return queue({ status: onDevice });
}
