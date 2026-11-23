import { probeOnDevice, warmUpOnDevice } from '../lib/ai/capabilities';
import { initializeOnDeviceModel } from '../lib/ai/hybridClient';
import { onDeviceStore } from './state';

const POLL_WHILE_DOWNLOADING_MS = 4000;
let pollTimer: number | undefined;

/** Re-probes Gemini Nano availability; keeps polling while Chrome downloads the model. */
export async function refreshOnDevice(): Promise<void> {
  const capability = await probeOnDevice();
  onDeviceStore.set((state) => ({
    ...state,
    status: capability.status,
    languages: capability.languages,
    progress: capability.status === 'downloading' ? state.progress : null,
  }));
  window.clearTimeout(pollTimer);
  if (capability.status === 'downloading') {
    pollTimer = window.setTimeout(() => void refreshOnDevice(), POLL_WHILE_DOWNLOADING_MS);
  }
  if (capability.status === 'available') void warmUp(capability.languages);
}

/** Loads Gemini Nano into memory once it is available, so the first task starts fast. */
async function warmUp(languages: readonly string[]): Promise<void> {
  onDeviceStore.set((s) => ({ ...s, warmingUp: true }));
  try {
    const ms = await warmUpOnDevice(languages);
    if (ms !== null) console.info(`[Kalan] Gemini Nano loaded in ${ms} ms`);
  } catch (error) {
    console.warn('[Kalan] Gemini Nano warm-up failed; the first request will load it.', error);
  } finally {
    onDeviceStore.set((s) => ({ ...s, warmingUp: false }));
  }
}

/**
 * Starts (or attaches to) the on-device model download via Firebase AI Logic's
 * `initializeDeviceModel`. Call it from a click handler: Chrome requires user activation.
 */
export async function installOnDeviceModel(): Promise<void> {
  const { languages } = onDeviceStore.get();
  onDeviceStore.set((s) => ({ ...s, status: 'downloading', progress: 0, error: null }));
  try {
    await initializeOnDeviceModel(languages, (progress) =>
      onDeviceStore.set((s) => ({ ...s, progress })),
    );
  } catch (error) {
    onDeviceStore.set((s) => ({
      ...s,
      progress: null,
      error: error instanceof Error ? error.message : String(error),
    }));
  } finally {
    await refreshOnDevice();
  }
}
