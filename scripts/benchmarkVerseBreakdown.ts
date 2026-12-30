import corpus from '../src/data/quranCorpus.json';
import type { QuranAyah } from '../src/types';
import { analyzeSurahVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';
import {
  deriveDefaultQueryForWord, evaluateWordBreakdownQuery, indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';

const ayahs = corpus[1].ayahs.map(a => ({...a, surahNumber: 2})) as QuranAyah[];
const start = performance.now();
const index = indexSurahForWordBreakdown(ayahs, {searchMode: 'orthographic'});
const indexed = performance.now();
const verse = analyzeSurahVerseHeatmap(ayahs, 'wordCount').topVerses[0];
const analyzed = performance.now();
const terms = new Set(verse.words.filter(w => !w.isDetachedPrefix).map(w =>
  deriveDefaultQueryForWord(w.raw, 'exact', index.searchMode, index.orthographicRules, index.mushafRasmRules)
));
const counts = Array.from(terms, term => evaluateWordBreakdownQuery(index, term, 'exact').activeCount);
const finished = performance.now();
console.log({ verse: verse.verseNumber, tokens: index.occurrences.length, words: verse.words.length, terms: terms.size,
  indexMs: indexed-start, heatmapMs: analyzed-indexed, breakdownMs: finished-analyzed });
console.log(JSON.stringify(counts));
