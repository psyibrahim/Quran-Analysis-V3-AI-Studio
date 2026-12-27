import test from 'node:test';
import assert from 'node:assert/strict';
import { searchHafs } from '../src/preview2a/search';
import { buildLayeredHighlightSpans } from '../src/search/highlightSpans';
import hafs from '../src/data/quranCorpus.json';

// Observed in the original whole-Quran reader before 2A (reference-before/result.json).
function verify(raw: string, matches: number, unique: number, verses: number) {
  const result = searchHafs(raw);
  assert.equal(result.status, 'ready');
  assert.equal(result.raw, raw);
  assert.deepEqual([result.matches, result.unique, result.verses], [matches, unique, verses]);
  assert.equal(result.rows.length, verses);
  for (const row of result.rows) {
    assert.equal(row.ayah.textUthmani, hafs[row.surah-1].ayahs[row.number-1].textUthmani);
    assert.ok(row.neighbors.every(v => hafs[row.surah-1].ayahs[v.numberInSurah-1] === v));
  }
  return result;
}

test('2A: partial, explicit vowels and final space retain their distinct results', () => {
  assert.deepEqual(verify('العسر', 4, 4, 4).rows.map(r => r.key), ['2:185','9:117','94:5','94:6']);
  assert.equal(verify('العسر ', 3, 3, 3).bounded, 'العسر');
  verify('الْعُسْرِ', 2, 2, 2);
});

test('2A: raw phrase and original display boundaries', () => {
  const row = verify('  ذلك  الكتاب ', 1, 1, 1).rows[0];
  assert.equal(row.key, '2:2');
  assert.deepEqual(buildLayeredHighlightSpans(row.ayah.textUthmani, row.spans).map(s => [s.start,s.end]), [[0,18]]);
});

test('2A: repeated words and overlapping alternatives use different units', () => {
  const row = verify('دكا', 4, 4, 3).rows.at(-1)!;
  assert.equal(row.key, '89:21');
  assert.equal(row.spans.length, 2);
  verify('حمد / الحمد', 77, 49, 47);
  assert.equal(verify('العسر / العسر ', 7, 4, 4).bounded, 'العسر');
});

test('2A: context stops at surah boundaries', () => {
  const first = verify('الفلق', 1, 1, 1).rows[0];
  assert.deepEqual(first.neighbors.map(a => a.numberInSurah), [1,2]);
  const last = verify('والناس', 5, 5, 5).rows.at(-1)!;
  assert.equal(last.key, '114:6');
  assert.deepEqual(last.neighbors.map(a => a.numberInSurah), [5,6]);
});

test('2A: invalid input is distinct from a computed zero', () => {
  for (const raw of ['', '   ', 'العسر//اليسر', '12']) assert.equal(searchHafs(raw).status, 'invalid');
  verify('ززززززز', 0, 0, 0);
});
