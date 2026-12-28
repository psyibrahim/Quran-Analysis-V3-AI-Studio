import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuranSurahCorpus } from '../src/types';
import hafs from '../src/data/quranCorpus.json';
import warsh from '../src/data/madani/quranCorpus_madani.json';
import { BASELINE_STANDARD_PROFILE, DOTLESS_CATEGORIES_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { createDiscoveryIndexer, normalizeSearchWord, verseAt, witnessParts } from '../src/labs/discovery/discoveryIndex';
import { digits, evaluate, examples, inScope, isQuery, issue, rule, type Query } from '../src/labs/discovery/queries';

const index = createDiscoveryIndexer(BASELINE_STANDARD_PROFILE);
const kufi = (hafs as QuranSurahCorpus[]).map(index);
const madani = (warsh as QuranSurahCorpus[]).map(index);
function matching(rules: Query['rules'], rows = kufi, join: Query['join'] = 'all', scope: Query['scope'] = 'all') {
  const q = { rules, join, scope };
  return rows.filter(row => inScope(row, scope) && evaluate(row, q, normalizeSearchWord).matches).map(row => row.number);
}

test('Both readings are independently indexed and use the same coordinate rules as the position explorer', () => {
  for (const [rows, totals] of [[kufi, [6236, 77430, 325754]], [madani, [6214, 77425, 325242]]] as const) {
    assert.equal(rows.length, 114);
    assert.deepEqual(['verses', 'words', 'chars'].map(key => rows.reduce((n, row) => n + row[key], 0)), totals);
  }
  assert.deepEqual(matching(examples[0].rules), [31, 97, 112]);
  assert.deepEqual(matching(examples[0].rules, madani), [97, 112]);
  const { center } = kufi[96];
  assert.deepEqual([center.first, center.last, center.before, center.after], [15,16,56,56]);
  assert.deepEqual([kufi[111].center.before, kufi[111].center.after], [22,22]);
  assert.equal(verseAt(kufi[96], 15), 3);
  assert.equal(verseAt(kufi[96], 27), 5);
});

test('Verse highlights pick the exact occurrence and preserve the original text in both readings', () => {
  for (const [rows, corpus] of [[kufi, hafs], [madani, warsh]] as const) {
    for (const row of rows) {
      const { first, last, tokens } = row.center;
      const selected: string[] = [];
      for (const verse of new Set([verseAt(row, first), verseAt(row, last)])) {
        const text = corpus[row.number - 1].ayahs[verse - 1].textUthmani;
        const parts = witnessParts(text, row, verse, [first, last]);
        assert.equal(parts.map(p => p.token).join(''), text);
        selected.push(...parts.filter(p => p.marked).map(p => p.token));
      }
      assert.deepEqual(selected, tokens);
    }
  }
  assert.deepEqual([kufi[30].center.before, kufi[30].center.after], [1066, 1066]);
  assert.deepEqual([madani[30].center.before, madani[30].center.after], [1063, 1064]);
});

test('Examples recompute independently of UI selection and profile', () => {
  assert.deepEqual(matching(examples[1].rules), [108]);
  assert.deepEqual(matching(examples[2].rules), [113]);
  assert.deepEqual(matching(examples[2].rules.slice(1)), [1,113]);
  assert.deepEqual(matching(examples[3].rules), [92]);
  assert.deepEqual(matching(examples[4].rules), [95,108]);
  assert.deepEqual(matching(examples[4].rules, madani), [95,105,108]);
  assert.ok(matching(examples[5].rules).includes(97));
  assert.ok(matching(examples[5].rules, madani).includes(97));
  const dotless = createDiscoveryIndexer(DOTLESS_CATEGORIES_PROFILE)(hafs[0] as QuranSurahCorpus);
  assert.equal(dotless.chars, 138);
  assert.equal(dotless.absent.length, 0);
  assert.equal(kufi[0].absent.length, 7);
});

test('Cross-field relations, scope, OR and comparisons with all word occurrences', () => {
  assert.deepEqual(matching([{ ...rule('words'), compare: 'verses', op: 'gt' }], [kufi[0], kufi[96]]), [1, 97]);
  assert.deepEqual(matching([{ ...rule('shortest'), compare: 'verses' }], [kufi[96]]), [97]);
  assert.deepEqual(matching([rule('number','eq','61'), rule('number','eq','97')], kufi, 'any', 'medinan'), [61]);
  assert.deepEqual(matching([rule('reverse','eq','4','هي')], [kufi[96]]), [97]);
  assert.deepEqual(matching([rule('position','eq','12','القدر')], [kufi[96]]), [97]);
  assert.deepEqual(matching([rule('position','ne','12','الكوثر')], [kufi[96]]), []);
});

test('Invalid queries cannot be restored as executable rules', () => {
  assert.equal(digits('۱۹٠٥'), '1905');
  assert.ok(issue(rule('words','multiple','0'), [], normalizeSearchWord));
  assert.ok(issue(rule('form','eq','2','ليلة القدر'), [], normalizeSearchWord));
  assert.equal(isQuery({ rules: [], join: 'all', scope: 'all' }), false);
  assert.equal(isQuery({ rules: [{...rule('chars'), compare:'reverse'}], join:'any', scope:'all' }), false);
});
