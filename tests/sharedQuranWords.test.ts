import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LAB_ORTHOGRAPHIC_POLICY } from '../src/labs/wordFrequencies/orthographicPolicy';
import { getSharedOrthographicRepository, getRawCorpusForRiwayah, getSharedOccurrenceRegistry, getSharedGraphicRepository } from '../src/labs/wordFrequencies/corpusLoader';
import { executeComprehensiveQuranSearch } from '../src/labs/wordFrequencies/comprehensiveSearch';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES, normalizeOrthographicText } from '../src/search';
import { createDiscoveryIndexer, normalizeSearchWord } from '../src/labs/discovery/discoveryIndex';
import { BASELINE_STANDARD_PROFILE as base, tokenizeOriginalQuranWords } from '../src/utils/statisticalStandardsEngine';
import { buildQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { analyzeSurahLexiconAdvanced } from '../src/utils/lexicalMetrics';
import { buildSurahWordFrequencyCache } from '../src/utils/similarityMetrics';
import { cleanQuranicWord } from '../src/utils/arabic';
import { calculateSurahGoldenRatio } from '../src/utils/goldenRatio';
import hafsSurahs from '../src/data/surahs_fatihah.json';
import warshSurahs from '../src/data/madani/surahs_madani.json';
import type { SurahData, QuranSurahCorpus } from '../src/types';

const whole = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const };

test('written words exclude controls, isolated signs, digits and elongation', () => {
  assert.deepEqual(tokenizeOriginalQuranWords('\uFEFFبِسْمِ ۞ ـ ۚ ١\u200F ٱللَّهِ'), ['بِسْمِ', 'ٱللَّهِ']);
});

test('contemporary spelling and exact UTF-16 provenance without indiscriminate merging', () => {
  for (const [raw, expected] of [
    ['أُو۟لَٰٓئِكَ', 'أولئك'], ['وَأُوْلَٰٓئِكَ', 'وأولئك'], ['فَأُو۟لَٰٓئِكَ', 'فأولئك'],
    ['هَٰٓؤُلَآءِ', 'هؤلاء'], ['وَلَٰكِن', 'ولكن'], ['ٱلَّيْلِ', 'الليل'],
    ['إِبْرَٰهِۦمَ', 'إبراهيم'], ['إِسْرَٰٓءِيلَ', 'إسرائيل'], ['إِسْرَآءِيلَ', 'إسرائيل'],
    ['شَيْـًۭٔا', 'شيئا'], ['شَيْــٔاٗ', 'شيئا'], ['شَىْءٍۢ', 'شيء'], ['ٱلَّذِى', 'الذي'],
    ['عَلَىَّ', 'علي'], ['وَفَىٰ', 'وفى'], ['إِنِّى', 'إني'], ['هَدَىٰنِى', 'هداني'],
    ['هَد۪يٰنِے', 'هداني'], ['يَسْـَٔلُونَكَ', 'يسألونك'], ['أَفْـِٕدَةُ', 'أفئدة'],
    ['يَسْتَهْزِءُونَ', 'يستهزئون'], ['اٰمَنُواْ', 'امنوا'], ['ٱلَّٰتِى', 'اللاتي'],
    ['أُو۟لُوا۟', 'أولو'], ['ر۪ء۪ا', 'رأى'], ['رَءَا', 'رأى'],
    ['رَءَاهُ', 'رءاه'], ['ر۪ء۪اهُ', 'رءاه'], ['رآه', 'رءاه'], ['يُحْىِ', 'يحيي'],
    ['يُّحْـِۧيَ', 'يحيي'], ['أَدْعُوا۟', 'أدعو'], ['ٱدْعُوا۟', 'ادعوا'],
    ['عَلَىٰ', 'على'], ['عَلِيٌّ', 'علي'], ['لَعَنَتْ', 'لعنت'], ['بِهِۦ', 'به'],
  ]) {
    assert.equal(cleanQuranicWord(raw), expected, raw);
    const n = normalizeOrthographicText(raw, whole);
    if (expected === 'لعنت') assert.equal(n.text, 'لعنت');
    else assert.equal(n.text, normalizeOrthographicText(expected, whole).text, raw);
    assert.equal(n.offsetMap.length, n.text.length);
    assert.equal(n.slotDiacritics?.length, n.text.length);
    assert.equal(n.rawSpanEnds?.at(-1), raw.length);
    assert.equal(n.offsetMap[0], 0);
    assert.ok(n.offsetMap.every((x, i) => x < n.rawSpanEnds![i] && (!i || x >= n.offsetMap[i - 1])));
  }
});

for (const riwayah of ['hafs', 'warsh'] as const) {
  const corpus = getRawCorpusForRiwayah(riwayah) as QuranSurahCorpus[];
  test(`${riwayah}: positions, lexical surface and similarity agree across all surahs`, () => {
    const registry = getSharedOccurrenceRegistry(riwayah);
    const cache = buildSurahWordFrequencyCache(corpus, base);
    let i = 0, letters = 0;
    for (const surah of corpus) {
      const index = buildQuranicPositionIndex([surah], base);
      letters += index.totalChars;
      const stats = analyzeSurahLexiconAdvanced(surah, false, false, riwayah, base);
      assert.equal(stats.totalTokens, index.words.length);
      const summaries = riwayah === 'hafs' ? hafsSurahs : warshSurahs;
      const golden = calculateSurahGoldenRatio(summaries[surah.number-1] as SurahData, surah.ayahs, base,
        riwayah === 'hafs' ? 'kufi' : 'madani');
      assert.equal(golden.totalWords, index.words.length, surah.name);
      assert.equal(golden.totalChars, index.totalChars, surah.name);
      assert.deepEqual(cache.get(surah.number), stats.rawWordCounts);
      for (const v of index.verses) {
        for (const w of v.words) {
          const occ = registry.occurrences[i++];
          assert.equal(w.token, occ.rawText);
          assert.equal(w.orthographicWordIndex, occ.wordIndex);
          assert.equal(occ.surah, surah.number);
          assert.equal(occ.ayah, v.verseNumberInSurah);
        }
      }
    }
    assert.equal(i, registry.totalWords);
    assert.deepEqual([i, letters], riwayah === 'hafs' ? [77430, 325754] : [77425, 325242]);
  });
  test(`${riwayah}: whole-word comparison, frequency, discovery and lexical positions`, () => {
    const repo = getSharedGraphicRepository(riwayah);
    const table = getSharedOrthographicRepository(riwayah, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
    const indexed = new Set<number>();
    for (const record of table.sortedByCountDesc) {
      assert.equal(record.rawForms.reduce((n, f) => n + f.count, 0), record.count);
      assert.equal(record.occurrenceIds.length, record.count);
      for (const id of record.occurrenceIds) {
        const occurrence = repo.registry.occurrences[id];
        assert.equal(record.key, normalizeOrthographicText(occurrence.rawText, whole, occurrence).text,
          [occurrence.surah, occurrence.ayah, occurrence.wordIndex].join(':'));
        assert.ok(!indexed.has(id));
        indexed.add(id);
      }
    }
    assert.equal(indexed.size, repo.registry.totalWords);
    const rows = corpus.map(createDiscoveryIndexer(base));
    const terms = ['أولئك', 'شيء', 'شيئا', 'إسرائيل', 'إبراهيم', 'هؤلاء', 'ولكن', 'الليل', 'الذي', 'كتاب',
      'لي', 'ربي', 'على', 'علي', 'تجري', 'التوراة', 'السيئات', 'يسألونك', 'أدراك', 'هداني', 'يستهزئون', 'أفئدة', 'رأى', 'يحيي'];
    const expected = [133, 190, 77, 42, 58, 41, 112, 59, 268, 47,
      ...(riwayah === 'hafs' ? [63, 94, 670, 16] : [61, 94, 669, 17]), 48, 15, 14, 9, 13, 2, 14, 2, 12, 18];
    for (const [i, query] of terms.entries()) {
      const f = executeComprehensiveQuranSearch({ query, riwayah, repository: repo, searchMode: 'orthographic', orthographicRules: whole });
      const m = computeUnifiedWordComparison(corpus, [query], 'orthographic', whole, riwayah);
      const ids = f.entries.flatMap(e => e.matchedOccurrences.map(o => o.id)).sort((a,b) => a-b);
      assert.equal(m.singleStats[0].totalOccurrences, ids.length, query);
      const entry = table.recordsByKey.get(normalizeOrthographicText(query, whole).text);
      // The statistical form still has its original count. The written
      // spelling additionally reaches the homographs with other vocalizations.
      assert.equal(entry?.count, expected[i], query);
      const extras = riwayah === 'hafs' && query === 'على' ? ['عَلَىَّ','عَلِىٌّ']
        : riwayah === 'hafs' && query === 'رأى' ? ['رَأْىَ'] : [];
      const extraIds = repo.registry.occurrences.filter(o => extras.includes(o.rawText)).map(o => o.id);
      assert.equal(extraIds.length, extras.length === 2 ? 16 : extras.length);
      assert.deepEqual([...(entry?.occurrenceIds ?? []), ...extraIds].sort((a,b) => a-b), ids, query);
      let start = 0;
      const positions = rows.flatMap(row => {
        const hits = (row.forms.get(normalizeSearchWord(query)) ?? []).map(n => start + n - 1);
        start += row.words;
        return hits;
      });
      assert.deepEqual(positions, ids, query);
    }
  });
}
