import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLabVisible } from '../context/LabVisibility';
import type { QuranSurahCorpus } from '../types';
import { getGlobalDotlessSearchConfig, getSharedSearchEngine } from '../search/searchEngine';
import type { SearchOptions, SearchResultSet } from '../search/types';
import type { computeUnifiedWordComparison } from '../search/wordComparisonUnified';
import type { buildPhoneticRadarAndMakharijAnalysis } from '../utils/phoneticRadarAdapter';

type Tail<T> = T extends [unknown, ...infer Rest] ? Rest : never;
export type LabJob =
  | { type: 'search'; query: string; options: SearchOptions; dotless: ReturnType<typeof getGlobalDotlessSearchConfig> }
  | { type: 'radar'; options: Omit<Parameters<typeof buildPhoneticRadarAndMakharijAnalysis>[0], 'hafsCorpus'> }
  | { type: 'comparison'; args: Tail<Parameters<typeof computeUnifiedWordComparison>>; dotless: ReturnType<typeof getGlobalDotlessSearchConfig> };

// A stable request object also identifies the exact result that can be displayed/exported.
export function useLabWorker<T>(corpus: QuranSurahCorpus[], job: LabJob | null, fallback: () => T): T | null {
  const worker = useRef<Worker | null>(null);
  const sent = useRef<QuranSurahCorpus[] | null>(null);
  const sequence = useRef(0);
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState<{ job: LabJob; corpus: QuranSurahCorpus[]; value: T } | null>(null);
  const sync = failed || typeof Worker === 'undefined';
  const visible = useLabVisible();
  const current = answer?.job === job && answer.corpus === corpus;

  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
    sent.current = null;
  }, [visible]);

  useEffect(() => {
    if (sync || !job || !visible || current) return;
    const id = ++sequence.current;
    const fail = () => {
      worker.current?.terminate();
      worker.current = null;
      setFailed(true);
    };
    try {
      const target = worker.current ??= new Worker(new URL('../workers/labWorker.ts', import.meta.url), { type: 'module' });
      target.onmessage = ({ data }) => {
        if (data.id === id) setAnswer({ job, corpus, value: data.value });
      };
      target.onerror = target.onmessageerror = fail;
      target.postMessage({ id, job, corpus: job.type === 'search' || sent.current === corpus ? undefined : corpus });
      sent.current = corpus;
      return () => { target.onmessage = null; };
    } catch {
      fail();
    }
  }, [sync, job, corpus, visible, current]);

  const local = useMemo(() => sync && job ? fallback() : null, [sync, job, corpus, fallback]);
  if (sync) return local;
  return current ? answer.value : null;
}

export function useBackgroundSearch(
  corpus: QuranSurahCorpus[],
  query: string | null,
  { reading, mode, orthographicRules, mushafRasmRules }: SearchOptions
) {
  const job: Extract<LabJob, { type: 'search' }> | null = useMemo(() => query ? {
    type: 'search', query, options: { reading, mode, orthographicRules, mushafRasmRules },
    dotless: getGlobalDotlessSearchConfig(),
  } : null, [query, reading, mode, orthographicRules, mushafRasmRules]);
  const fallback = useCallback(() => getSharedSearchEngine().search(job!.query, job!.options), [job]);
  return useLabWorker<SearchResultSet>(corpus, job, fallback);
}
