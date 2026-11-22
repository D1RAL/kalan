import { t } from '../i18n';
import type { RouteDecision } from '../lib/ai/router';
import type { ResultSource } from '../lib/ai/types';
import { BoltIcon, ClockIcon, CloudIcon, LayersIcon } from './icons';
import { Pill, type Tone } from './ui';

const SOURCE_STYLE: Record<ResultSource, { tone: Tone; Icon: typeof BoltIcon }> = {
  'on-device': { tone: 'local', Icon: BoltIcon },
  cloud: { tone: 'cloud', Icon: CloudIcon },
  hybrid: { tone: 'hybrid', Icon: LayersIcon },
};

/** Where a result was actually generated (from the SDK's `inferenceSource`). */
export function SourceBadge({ source }: { source: ResultSource }) {
  const { tone, Icon } = SOURCE_STYLE[source];
  return (
    <Pill tone={tone} icon={<Icon />} title={t(`source.${source}.hint`)}>
      {t(`source.${source}`)}
    </Pill>
  );
}

const TARGET_STYLE: Record<RouteDecision['target'], { tone: Tone; Icon: typeof BoltIcon }> = {
  'on-device': { tone: 'local', Icon: BoltIcon },
  cloud: { tone: 'cloud', Icon: CloudIcon },
  queue: { tone: 'warn', Icon: ClockIcon },
};

/** Where the Smart Router plans to run a task. */
export function TargetPill({ target }: { target: RouteDecision['target'] }) {
  const { tone, Icon } = TARGET_STYLE[target];
  return (
    <Pill tone={tone} icon={<Icon />}>
      {t(`target.${target}`)}
    </Pill>
  );
}
