import { computeUnifiedWordComparison } from '../search/wordComparisonUnified';
import { getSharedSearchEngine, setGlobalDotlessSearchConfig } from '../search/searchEngine';
import { buildPhoneticRadarAndMakharijAnalysis } from '../utils/phoneticRadarAdapter';
import type { LabJob } from '../hooks/useLabWorker';
import type { QuranSurahCorpus } from '../types';

// Each lab owns its worker. Keep the corpus identity stable for the phonetic cache.
let corpus: QuranSurahCorpus[] | undefined;
self.onmessage = ({ data }: MessageEvent<{ id: number; corpus?: QuranSurahCorpus[]; job: LabJob }>) => {
  const { id, job } = data;
  if (job.type === 'search') {
    setGlobalDotlessSearchConfig(job.dotless);
    self.postMessage({ id, value: getSharedSearchEngine().search(job.query, job.options) });
    return;
  }
  if (data.corpus) corpus = data.corpus;
  if (!corpus) throw new Error('Missing corpus');
  if (job.type === 'radar') {
    const value = buildPhoneticRadarAndMakharijAnalysis({ ...job.options, hafsCorpus: corpus });
    self.postMessage({ id, value });
  } else {
    setGlobalDotlessSearchConfig(job.dotless);
    const value = computeUnifiedWordComparison(corpus, ...job.args);
    self.postMessage({ id, value });
  }
};
