import { useEffect, useState } from 'react';
import type { QuranSurahCorpus } from '../../types';
import type { StatisticalStandardProfile } from '../../utils/statisticalStandardsEngine';
import { createDiscoveryIndexer, type DiscoveryRow } from './discoveryIndex';

// One compact snapshot per reading. A late result from another profile must
// never be shown under the currently selected counting standard.
type Snapshot = { profile: StatisticalStandardProfile; rows: DiscoveryRow[] };
const cache = new WeakMap<QuranSurahCorpus[], Snapshot>();

export function useDiscoveryIndex(corpus: QuranSurahCorpus[], profile: StatisticalStandardProfile, enabled = true) {
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState(false);
  const [, refresh] = useState(0);
  const snapshot = cache.get(corpus);
  const rows = snapshot?.profile === profile ? snapshot.rows : undefined;

  useEffect(() => {
    if (!enabled || rows) return;
    let worker: Worker | undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setFailure(false);
    function finish(result: DiscoveryRow[]) {
      worker?.terminate();
      if (cancelled) return;
      cache.set(corpus, { profile, rows: result });
      refresh(v => v + 1);
    }
    // Some embedded browsers block module workers. Yield between chapters.
    function fallback() {
      worker?.terminate();
      const build = createDiscoveryIndexer(profile);
      const result: DiscoveryRow[] = [];
      function step() {
        if (cancelled) return;
        try {
          const start = performance.now();
          while (result.length < corpus.length && performance.now() - start < 12) {
            result.push(build(corpus[result.length]));
          }
          if (result.length === corpus.length) finish(result);
          else timer = setTimeout(step, 0);
        } catch {
          setFailure(true);
        }
      }
      step();
    }
    try {
      worker = new Worker(new URL('./discovery.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = e => finish(e.data);
      worker.onerror = worker.onmessageerror = fallback;
      worker.postMessage({ corpus, profile });
    } catch { fallback(); }
    return () => {
      cancelled = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [corpus, profile, enabled, rows, attempt]);
  return { rows: enabled ? rows : undefined, failed: enabled && !rows && failure, retry: () => setAttempt(v => v + 1) };
}
