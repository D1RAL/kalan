import { useEffect, useState } from 'react';
import { onChange } from './db';

/**
 * Runs an IndexedDB query and re-runs it whenever stored data changes.
 * Pass a stable function (`useCallback`); returns `undefined` until the first result for the
 * current query, so a component never shows another item's data while loading.
 */
export function useLiveQuery<T>(query: () => Promise<T>): T | undefined {
  const [state, setState] = useState<{ query: () => Promise<T>; value: T }>();

  useEffect(() => {
    let active = true;
    const run = () => {
      query()
        .then((value) => {
          if (active) setState({ query, value });
        })
        .catch((error: unknown) => console.error('[Kalan] Local query failed', error));
    };
    run();
    const unsubscribe = onChange(run);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [query]);

  return state?.query === query ? state.value : undefined;
}
