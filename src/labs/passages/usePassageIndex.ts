import { useEffect, useState } from 'react';
import type { QuranSurahCorpus } from '../../types';
import type { StatisticalStandardProfile } from '../../utils/statisticalStandardsEngine';
import { createPassageBuilder, type PassageIndex } from './passageIndex';

type Snapshot = { profile: StatisticalStandardProfile; index: PassageIndex };
// Keep only the most recently used standard for each reading.
const cache = new WeakMap<QuranSurahCorpus[], Snapshot>();

export function usePassageIndex(corpus: QuranSurahCorpus[], profile: StatisticalStandardProfile) {
  const [, refresh] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const last = cache.get(corpus);
  const index = last?.profile === profile ? last.index : undefined;
  useEffect(() => {
    if (index) return;
    let cancelled = false;
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout>;
    setFailed(false);
    function ready(result: PassageIndex) {
      worker?.terminate();
      if (cancelled) return;
      cache.set(corpus, { profile, index: result });
      refresh(n => n + 1);
    }
    // Embedded browsers may disallow workers. Yield between chapters there.
    function fallback() {
      worker?.terminate();
      if (cancelled) return;
      try {
        const builder = createPassageBuilder(profile);
        let i = 0;
        const step = () => {
          if (cancelled) return;
          try {
            const start = performance.now();
            do { builder.append(corpus[i++]); }
            while (i < corpus.length && performance.now() - start < 10);
            if (i < corpus.length) timer = setTimeout(step, 0);
            else ready(builder.finish());
          } catch { setFailed(true); }
        };
        timer = setTimeout(step, 0);
      } catch { setFailed(true); }
    }
    try {
      worker = new Worker(new URL('./index.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = event => ready(event.data);
      worker.onerror = worker.onmessageerror = fallback;
      worker.postMessage([corpus, profile]);
    } catch { fallback(); }
    return () => {
      cancelled = true;
      worker?.terminate();
      clearTimeout(timer);
    };
  }, [index, corpus, profile, attempt]);
  return { index, failed: !index && failed, retry: () => setAttempt(n => n + 1) };
}
