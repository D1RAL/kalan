import { useCallback } from 'react';
import { installOnDeviceModel } from '../../app/onDevice';
import {
  connectivityStore,
  onDeviceStore,
  preferencesStore,
  type OnDeviceState,
} from '../../app/state';
import { ChipIcon, InfoIcon, LeafIcon, WifiIcon, WifiOffIcon } from '../../components/icons';
import { Button, Pill, Spinner, Toggle } from '../../components/ui';
import { formatBytes, formatNumber, t } from '../../i18n';
import { getStats } from '../../lib/storage/repositories';
import { useLiveQuery } from '../../lib/storage/useLiveQuery';
import { useStore } from '../../lib/useStore';

const CHROME_AI_SETUP_URL = 'https://developer.chrome.com/docs/ai/get-started';

function OnDeviceHelp() {
  return (
    <details className="group relative">
      <summary
        className="text-muted hover:bg-raised hover:text-ink flex size-7 cursor-pointer list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden"
        aria-label={t('status.onDevice.helpLink')}
      >
        <InfoIcon />
      </summary>
      <div className="border-line bg-surface text-ink absolute top-full left-0 z-30 mt-2 w-72 rounded-xl border p-3 text-xs leading-relaxed shadow-lg">
        <p>{t('status.onDevice.help')}</p>
        <a
          className="text-brand mt-2 inline-block font-medium underline-offset-2 hover:underline"
          href={CHROME_AI_SETUP_URL}
          target="_blank"
          rel="noreferrer"
        >
          {t('status.onDevice.helpLink')} ↗
        </a>
      </div>
    </details>
  );
}

function OnDevicePill({ state, online }: { state: OnDeviceState; online: boolean }) {
  switch (state.status) {
    case 'available':
      return state.warmingUp ? (
        <Pill tone="local" icon={<Spinner className="size-3" />}>
          {t('status.onDevice.warmingUp')}
        </Pill>
      ) : (
        <Pill tone="local" icon={<ChipIcon />}>
          {t('status.onDevice.available')}
        </Pill>
      );
    case 'downloading':
      return (
        <span className="inline-flex items-center gap-1">
          <Pill tone="brand" icon={<Spinner className="size-3" />}>
            {t('status.onDevice.downloading')}
            {state.progress !== null && ` ${Math.round(state.progress * 100)}%`}
          </Pill>
          {state.progress === null && (
            <Button size="sm" variant="ghost" onClick={() => void installOnDeviceModel()}>
              {t('status.onDevice.track')}
            </Button>
          )}
        </span>
      );
    case 'downloadable':
      return (
        <span className="inline-flex items-center gap-1">
          <Pill tone="warn" icon={<ChipIcon />}>
            {t('status.onDevice.downloadable')}
          </Pill>
          {/* The one-time download needs a connection (and Chrome requires an unmetered one). */}
          {online && (
            <Button size="sm" variant="primary" onClick={() => void installOnDeviceModel()}>
              {t('status.onDevice.enable')}
            </Button>
          )}
          <OnDeviceHelp />
        </span>
      );
    case 'unknown':
      return <Pill icon={<Spinner className="size-3" />}>{t('status.onDevice.unknown')}</Pill>;
    default:
      return (
        <span className="inline-flex items-center gap-1">
          <Pill icon={<ChipIcon />}>{t(`status.onDevice.${state.status}`)}</Pill>
          <OnDeviceHelp />
        </span>
      );
  }
}

/** Live conditions the Smart Router decides on, plus the Data Saver switch. */
export function StatusBar() {
  const online = useStore(connectivityStore);
  const onDevice = useStore(onDeviceStore);
  const { dataSaver } = useStore(preferencesStore);

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="AI status">
      <Pill
        tone={online ? 'neutral' : 'warn'}
        icon={online ? <WifiIcon /> : <WifiOffIcon />}
        aria-live="polite"
      >
        {online ? t('status.online') : t('status.offline')}
      </Pill>
      <OnDevicePill state={onDevice} online={online} />
      <Toggle
        checked={dataSaver}
        onChange={(value) => preferencesStore.set((p) => ({ ...p, dataSaver: value }))}
        hint={t('status.dataSaver.hint')}
        label={
          <span className="inline-flex items-center gap-1">
            <LeafIcon className={dataSaver ? 'text-brand' : 'text-muted'} />
            {t('status.dataSaver')}
          </span>
        }
      />
      {onDevice.error && (
        <span className="text-danger text-xs">
          {t('status.onDevice.failed', { message: onDevice.error })}
        </span>
      )}
    </div>
  );
}

/** "N requests stayed on your device · ~X saved" counter. */
export function SavingsCounter() {
  const stats = useLiveQuery(useCallback(() => getStats(), []));
  if (!stats) return null;
  return (
    <Pill
      tone="local"
      icon={<LeafIcon />}
      title={t('status.savings.hint', { cloud: formatNumber(stats.cloudRequests) })}
    >
      {t('status.savings', {
        count: formatNumber(stats.onDeviceRequests),
        size: formatBytes(stats.bytesSaved),
      })}
    </Pill>
  );
}
