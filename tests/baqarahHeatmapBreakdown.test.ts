import { test } from 'node:test';
import assert from 'node:assert/strict';
import corpus from '../src/data/quranCorpus.json';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { prepareVerseHeatmap, rankVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';
import {
  deriveDefaultQueryForWord, evaluateWordBreakdownQuery, indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import type { QuranAyah } from '../src/types';

const ayahs = corpus[1].ayahs.map(a => ({...a, surahNumber: 2})) as QuranAyah[];

test('2:282 uses the surah index, keeps all counts, and can be re-ranked without rebuilding words', () => {
  const prepared = prepareVerseHeatmap(ayahs, BASELINE_STANDARD_PROFILE);
  const peak = rankVerseHeatmap(prepared, 'wordCount').topVerses[0];
  assert.equal(peak.verseNumber, 282);
  assert.equal(peak.words.length, 128);
  assert.equal(rankVerseHeatmap(prepared, 'frequencyScore').items[281].words, peak.words);

  const index = indexSurahForWordBreakdown(ayahs, {searchMode: 'orthographic'});
  const counts = new Map<string, number>();
  for (const word of peak.words) {
    const term = deriveDefaultQueryForWord(word.raw, 'exact', 'orthographic');
    if (counts.has(term)) continue;
    const result = evaluateWordBreakdownQuery(index, term, 'exact');
    assert.ok(result.activeOccurrences.some(o => o.ayahNumber === 282), word.raw);
    counts.set(term, result.activeCount);
  }
  // Baseline full-scan counts in first-occurrence order, correcting the double-normalized hamza in شيئًا.
  assert.deepEqual([...counts.values()], [
    13,73,30,11,1,1,32,1,1,1,1,4,3,2,83,2,119,1,12,2,216,1,1,21,
    11,12,2,9,1,10,7,31,15,1,30,1,68,1,1,13,1,1,1,1,219,1,12,1,
    1,1,1,4,1,2,1,2,1,1,86,1,1,1,1,1,2,4,1,19,1,1,1,52,
    1,3,1,1,1,2,33,11,1,1,1,1,1,27,6,4,2,7,12,3,40,4,13,18,
  ]);
  const word = peak.words.find(w => w.clean === 'شيئا')!;
  const term = deriveDefaultQueryForWord(word.raw, 'exact', 'orthographic');
  const full = evaluateWordBreakdownQuery(index, term, 'exact');
  assert.equal(full.totalCount, 7);
  const excluded = evaluateWordBreakdownQuery(index, term, 'exact', {
    excludedOccurrenceIds: new Set([full.activeOccurrences[0].id]),
  });
  assert.equal(excluded.activeCount, 6);
  assert.equal(evaluateWordBreakdownQuery(index, term, 'exact').activeCount, 7);
});
