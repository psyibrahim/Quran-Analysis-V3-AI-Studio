import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeSurahLexiconAdvanced } from '../src/utils/lexicalMetrics';
import { LAB_GROUPS } from '../src/data/labCatalog';
import { matchesAtlasTitle } from '../src/components/LexicalRichnessLab';

test('Atlas finds the original Nasr title with and without the small sukun', () => {
  const title = JSON.parse(readFileSync('src/data/quranCorpus.json', 'utf8'))[109].name;
  assert.ok(matchesAtlasTitle(title, 'النصر'));
  assert.ok(matchesAtlasTitle(title, 'النصۡر'));
  assert.ok(!matchesAtlasTitle(title, 'الفاتحة'));
});

test('Lexical summary preserves both reference levels, singletons and tied ranks', () => {
  const [surah] = JSON.parse(readFileSync('src/data/quranCorpus.json', 'utf8'));
  for (const [unify, types, singletons] of [[false,26,23],[true,25,21]] as const) {
    const a = analyzeSurahLexiconAdvanced(surah,false,unify,'kufi','whitespace');
    assert.deepEqual([a.totalTokens,a.uniqueTypes,a.ttr,a.hapaxCount,a.hapaxPercentage],
      [29,types,types/29*100,singletons,singletons/types*100]);
    assert.equal(a.topWords.length, types);
    for (const w of a.topWords) {
      const values = Object.values(a.rawWordCounts!);
      assert.equal(w.rank, values.filter(n=>n>w.count).length + (values.filter(n=>n===w.count).length+1)/2);
    }
  }
  const source = readFileSync('src/utils/lexicalMetrics.ts','utf8');
  assert.doesNotMatch(source,/zipf|shannonEntropy|normalizedEntropy|globalEntropy|Math\.log(?:2|10)\(/i);
});

test('Discovery tools stay together, and similarity tools belong to surahs', () => {
  assert.deepEqual(LAB_GROUPS.find(g => g.id === 'discover')!.items.map(x => x.id),
    ['relations', 'discovery', 'passages', 'prime-positions']);
  assert.deepEqual(LAB_GROUPS.find(g => g.id === 'surahs')!.items.slice(-3).map(x => x.id),
    ['similarity-clusters', 'similarity-closest', 'similarity-matrix']);
});
