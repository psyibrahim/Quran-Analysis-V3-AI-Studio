import { createPositionStringPool } from '../src/hooks/usePositionIndex';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachPositionQueries, buildQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { BASELINE_STANDARD_PROFILE, DOTLESS_CATEGORIES_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { buildPhoneticRadarAndMakharijAnalysis } from '../src/utils/phoneticRadarAdapter';
import { computeUnifiedWordComparison } from '../src/search/wordComparisonUnified';
import { getGlobalDotlessSearchConfig, getSharedSearchEngine } from '../src/search/searchEngine';
import { DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search/presetsStorage';
import type { QuranSurahCorpus } from '../src/types';

// Exercise both message handlers with the browser's clone semantics, including
// object identity loss between messages. No browser globals escape this test.
test('worker messages preserve positions, readings, word groups and phonetic results', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'self');
  const replies: any[] = [];
  const scope = {
    onmessage: null as null | ((event: { data: unknown }) => void),
    postMessage(value: unknown) { replies.push(structuredClone(value)); },
  };
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'self', previous);
    else Reflect.deleteProperty(globalThis, 'self');
  });
  const send = (data: unknown) => {
    replies.length = 0;
    scope.onmessage!({ data: structuredClone(data) });
    return replies.at(-1);
  };
  const load = (file: string): QuranSurahCorpus[] =>
    JSON.parse(readFileSync('src/data/' + file + '.json', 'utf8'));

  await import('../src/workers/positionWorker');
  const hafs = load('quranCorpus');
  const warsh = load('madani/quranCorpus_madani');
  for (const corpus of [hafs, warsh]) {
    for (const profile of [BASELINE_STANDARD_PROFILE, DOTLESS_CATEGORIES_PROFILE]) {
      const subset = corpus.slice(0, 2);
      const end = send({ corpus: subset, profile });
      const verses = replies.slice(0, -1).flatMap(part => part.verses);
      verses.forEach(createPositionStringPool());
      const words = verses.flatMap(verse => verse.words);
      const actual = attachPositionQueries({ ...end, profile, verses, words });
      const expected = buildQuranicPositionIndex(subset, profile);
      assert.deepEqual(actual.verses, expected.verses);
      assert.deepEqual(actual.surahBounds, expected.surahBounds);
      assert.deepEqual(actual.getWordPosition(1), expected.getWordPosition(1));
      assert.deepEqual(actual.getCharPosition(actual.totalChars), expected.getCharPosition(expected.totalChars));
    }
  }

  await import('../src/workers/labWorker');
  const dotless = getGlobalDotlessSearchConfig();
  for (const [reading, corpus] of [['hafs', hafs], ['warsh', warsh]] as const) {
    const options = { reading, mode: 'orthographic' as const };
    const query = 'الرحمن / الرحيم';
    const response = send({ id: 1, job: { type: 'search', dotless, query, options } });
    const reference = getSharedSearchEngine().search(query, options);
    assert.deepEqual(response.value.matches, reference.matches);
    assert.deepEqual(response.value.termResults, reference.termResults);
    const queries = [query, 'الدنيا'];
    const args = [queries, options.mode, DEFAULT_ORTHOGRAPHIC_RULES, reading] as const;
    const comparison = send({ id: 2, corpus, job: { type: 'comparison', args, dotless } });
    assert.deepEqual(comparison.value, computeUnifiedWordComparison(corpus, ...args));
    for (const radarPauseMode of ['verse_endings', 'continuous'] as const) {
      const options = { surahNumber: 1, riwayah: reading, radarPauseMode };
      const radar = send({ id: 3, job: { type: 'radar', options } });
      assert.equal(radar.id, 3);
      assert.deepEqual(radar.value, buildPhoneticRadarAndMakharijAnalysis({ ...options, hafsCorpus: corpus }));
    }
  }
});
