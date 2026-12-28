import type { QuranSurahCorpus } from '../../types';
import type { StatisticalStandardProfile } from '../../utils/statisticalStandardsEngine';
import { createDiscoveryIndexer } from './discoveryIndex';

self.onmessage = ({ data }: MessageEvent<{ corpus: QuranSurahCorpus[]; profile: StatisticalStandardProfile }>) => {
  self.postMessage(data.corpus.map(createDiscoveryIndexer(data.profile)));
};
