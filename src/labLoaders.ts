import type { ActiveTab } from './types';

type Destination = ActiveTab | 'methodology-reference' | 'surah-detail';

// Share the same pending import between navigation intent and React.lazy.
// A failed speculative load must not prevent a later click from retrying.
function loadOnce<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
}

const modules = {
  'relations': loadOnce(() => import('./labs/relations/RelationsLab').then(m => ({ default: m.RelationsLab }))),
  'passages': loadOnce(() => import('./labs/passages/PassagesLab').then(m => ({ default: m.PassagesLab }))),
  'discovery': loadOnce(() => import('./labs/discovery/DiscoveryLab').then(m => ({ default: m.DiscoveryLab }))),
  'quran-reader': loadOnce(() => import('./components/QuranReader').then(m => ({ default: m.QuranReader }))),
  'explorer': loadOnce(() => import('./components/SurahExplorer').then(m => ({ default: m.SurahExplorer }))),
  'letters-heatmap': loadOnce(() => import('./components/LettersLab').then(m => ({ default: m.LettersLab }))),
  'comparator': loadOnce(() => import('./components/SurahComparator').then(m => ({ default: m.SurahComparator }))),
  'similarity-closest': loadOnce(() => import('./components/SimilarityClusters').then(m => ({ default: m.SimilarityClusters }))),
  'meccan-medinan': loadOnce(() => import('./components/MeccanMedinanLab').then(m => ({ default: m.MeccanMedinanLab }))),
  'mushaf-direct': loadOnce(() => import('./components/MushafComparisonLab').then(m => ({ default: m.MushafComparisonLab }))),
  'mushaf-diff-table': loadOnce(() => import('./components/MushafDiffTable').then(m => ({ default: m.MushafDiffTable }))),
  'verse-endings': loadOnce(() => import('./components/VerseEndingsLab').then(m => ({ default: m.VerseEndingsLab }))),
  'lexical-richness': loadOnce(() => import('./components/LexicalRichnessLab').then(m => ({ default: m.LexicalRichnessLab }))),
  'word-comparator': loadOnce(() => import('./components/WordComparatorLab').then(m => ({ default: m.WordComparatorLab }))),
  'openings-families': loadOnce(() => import('./components/OpeningsAndFamiliesLab').then(m => ({ default: m.OpeningsAndFamiliesLab }))),
  'position-explorer': loadOnce(() => import('./components/QuranicPositionExplorer').then(m => ({ default: m.QuranicPositionExplorer }))),
  'prime-positions': loadOnce(() => import('./components/primePositions/PrimePositionsLab').then(m => ({ default: m.PrimePositionsLab }))),
  'statistical-standards': loadOnce(() => import('./components/StatisticalStandardsLab').then(m => ({ default: m.StatisticalStandardsLab }))),
  'surah-detail': loadOnce(() => import('./components/SurahDetailModal').then(m => ({ default: m.SurahDetailModal }))),
  'dashboard': loadOnce(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard }))),
  'mutashabihat-lab': loadOnce(() => import('./components/mutashabihat/MutashabihatLab').then(m => ({ default: m.MutashabihatLab }))),
  roots: loadOnce(() => import('./labs/roots/RootsLab')),
  'word-frequencies': loadOnce(() => import('./labs/wordFrequencies/components/WordFrequenciesLab').then(m => ({ default: m.WordFrequenciesLab }))),
  'methodology-reference': loadOnce(() => import('./components/methodology/MethodologyReferencePage').then(m => ({ default: m.MethodologyReferencePage }))),
};

export const labLoaders = {
  ...modules,
  'letters-comparator': modules['letters-heatmap'],
  'letters-diacritics': modules['letters-heatmap'],
  'letters-extremes': modules['letters-heatmap'],
  'letters-cumulative': modules['letters-heatmap'],
  'letters-phonetics': modules['letters-heatmap'],
  'similarity-matrix': modules['similarity-closest'],
  'similarity-clusters': modules['similarity-closest'],
} satisfies Record<Destination, () => Promise<unknown>>;

export function preloadLab(id: Destination) {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void labLoaders[id]().catch(() => {});
}

export function preloadOnIntent(id: Destination) {
  const prepare = () => preloadLab(id);
  return { onPointerEnter: prepare, onFocus: prepare };
}
