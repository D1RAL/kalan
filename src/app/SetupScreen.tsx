import { LogoMark } from '../components/icons';
import { Panel } from '../components/ui';
import { t } from '../i18n';

/** Shown when `.env.local` is missing Firebase values, instead of crashing. */
export function SetupScreen({ missing }: { missing: string[] }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-center px-4 py-10">
      <Panel className="w-full space-y-4 p-6">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10" />
          <h1 className="text-xl font-semibold">{t('setup.title')}</h1>
        </div>
        <p className="text-muted leading-relaxed">{t('setup.body')}</p>
        <div>
          <h2 className="text-sm font-semibold">{t('setup.missing')}</h2>
          <ul className="mt-2 space-y-1">
            {missing.map((key) => (
              <li key={key}>
                <code className="bg-raised rounded px-1.5 py-0.5 font-mono text-sm">{key}</code>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-muted text-sm">{t('setup.docs')}: README.md → “Getting started”.</p>
      </Panel>
    </main>
  );
}
