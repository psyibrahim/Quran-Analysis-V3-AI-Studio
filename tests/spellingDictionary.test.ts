import { indexSurahForWordBreakdown, evaluateWordBreakdownQuery } from '../src/utils/verseWordBreakdownEngine';
import { createDiscoveryIndexer } from '../src/labs/discovery/discoveryIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getRawCorpusForRiwayah, getSharedGraphicRepository, getSharedOrthographicRepository } from '../src/labs/wordFrequencies/corpusLoader';
import { DEFAULT_LAB_ORTHOGRAPHIC_POLICY } from '../src/labs/wordFrequencies/orthographicPolicy';
import { buildWordFamilyGroups, executeGroupedComprehensiveSearch, familyGroupToExplorerFormItems } from '../src/labs/wordFrequencies/wordFamilyGrouping';
import { getRootIndex, lookupGroups } from '../src/labs/roots/rootIndex';
import { reviewedSpelling, spellingInput } from '../src/search/spellingDictionary';
import entries from '../src/search/hafsSpellings.json';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES, getFullUniquePositionCounts, getSharedSearchEngine, normalizeOrthographicText, OffsetProvenanceBuilder } from '../src/search';
import { cleanQuranicWord } from '../src/utils/arabic';
import type { QuranSurahCorpus } from '../src/types';

const whole = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const };
const opts = { mode: 'orthographic' as const, reading: 'hafs' as const, orthographicRules: whole };
const corpus = getRawCorpusForRiwayah('hafs') as QuranSurahCorpus[];
const repository = getSharedGraphicRepository('hafs');
const words = repository.registry.occurrences;
const table = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
const engine = getSharedSearchEngine();
const reference = (o: typeof words[number]) => [o.surah, o.ayah, o.wordIndex].join(':');
const indexed = new Map(words.map(w => [reference(w), w]));
const review = (file: string) => readFileSync('docs/audits/' + file + '.csv', 'utf8')
  .trim().split(/\r?\n/).slice(1).map(line => line.slice(1, -1).split('","'));
const original = review('spelling-review');
const ref = (row: string[]) => row.slice(0, 3).join(':');
const pending = new Set(review('spelling-pending').map(ref));
const resolved = original.filter(row => !pending.has(ref(row)));

test('Reviewed Hafs witnesses agree with the pre-dictionary audit, with no duplicate or missing locations', () => {
  assert.equal(original.length, 286);
  assert.equal(pending.size, 110);
  assert.equal(resolved.length, 176);
  const selected = new Set(resolved.map(ref));
  const totals = { green: 0, yellow: 0 };
  const terms = { green: new Set<string>(), yellow: new Set<string>() };
  const rawKeys = new Set<string>();
  for (const tuple of entries) {
    const [raw, spelling, starts, locations, group] = tuple as [string, string, number[], string[], keyof typeof totals];
    assert.ok(!rawKeys.has(raw), raw);
    rawKeys.add(raw);
    assert.equal(starts.length, spelling.length);
    assert.equal(starts[0], 0);
    assert.ok(starts.every((x, i) => Number.isInteger(x) && x < raw.length && (!i || x >= starts[i-1])), raw);
    terms[group].add(spelling);
    for (const id of locations) {
      assert.ok(selected.delete(id), id);
      totals[group]++;
    }
  }
  assert.equal(selected.size, 0);
  // Fingerprints of the ordered keys before this dictionary was introduced.
  // Restore only the 176 reviewed keys in a temporary array. Any new change
  // outside this set (including a shift of one word) must fail the check.
  const baseline = {
    hafs: '72002644992f2a8e74a329bec18e543110092126f6c57dd661a493e95e7f035e',
    warsh: '159db28bbee069fe22c145b22284916d543db32f5b69292a6dedc0f1a952d1a0',
  };
  for (const reading of ['hafs', 'warsh'] as const) {
    const repo = getSharedOrthographicRepository(reading, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
    const keys: string[] = [];
    for (const rec of repo.sortedByCountDesc) for (const id of rec.occurrenceIds) keys[id] = rec.key;
    if (reading === 'hafs') {
      for (const row of resolved) {
        const id = indexed.get(ref(row))!.id;
        assert.notEqual(keys[id], row[4]);
        keys[id] = row[4];
      }
    }
    assert.equal(createHash('sha256').update(JSON.stringify(keys)).digest('hex'), baseline[reading]);
  }
  assert.deepEqual(totals, { green: 124, yellow: 52 });
  assert.deepEqual([terms.green.size, terms.yellow.size], [94, 37]);
  for (const row of original) {
    const id = ref(row);
    const o = indexed.get(id)!;
    const [, , , raw, oldKey, spelling, proposed] = row;
    assert.equal(o.rawText, raw, id);
    const entry = reviewedSpelling(raw, o);
    assert.equal(entry?.spelling, pending.has(id) ? undefined : spelling, id);
    const key = pending.has(id) ? oldKey : proposed;
    const verse = corpus[o.surah-1].ayahs[o.ayah-1].textUthmani;
    assert.equal(normalizeOrthographicText(raw, whole, verse).text, key, id);
    const n = normalizeOrthographicText(raw, whole, o);
    assert.equal(n.text, key, id);
    assert.ok(table.recordsByKey.get(key)?.occurrenceIds.includes(o.id), id);
    assert.deepEqual(OffsetProvenanceBuilder.mapRangeToRaw(0, key.length, n, raw), { rawStart: 0, rawEnd: raw.length }, id);
    if (entry) {
      assert.equal(spellingInput(raw, verse), spelling);
      assert.equal(reviewedSpelling(raw, { ...o, riwayah: 'warsh' }), undefined);
      assert.equal(reviewedSpelling(raw, { ...o, wordIndex: 0 }), undefined);
    }
  }
});

test('Every approved spelling yields the same whole-word locations, raw highlights, frequencies, comparisons and root witnesses', () => {
  const root = getRootIndex()!;
  const queries = new Set(resolved.flatMap(row => [row[4], row[5]]));
  const discovery = corpus.map(createDiscoveryIndexer(BASELINE_STANDARD_PROFILE));
  const breakdown = corpus.map(s => indexSurahForWordBreakdown(s.ayahs, { searchMode: 'orthographic', orthographicRules: whole }));
  const aliasIds = new Map<string, number[]>();
  const written = { ...whole, standardSpelling: false };
  for (const w of words) {
    const key = normalizeOrthographicText(w.rawText, written).text;
    if (!aliasIds.has(key)) aliasIds.set(key, []);
    aliasIds.get(key)!.push(w.id);
  }
  for (const row of resolved) {
    const k = normalizeOrthographicText(row[4], whole).text;
    if (!aliasIds.has(k)) aliasIds.set(k, []);
    aliasIds.get(k)!.push(indexed.get(ref(row))!.id);
  }
  const options = { riwayah: 'hafs' as const, repository, searchMode: 'orthographic' as const, orthographicRules: whole, groupingMode: 'partial' as const };
  for (const query of queries) {
    const key = normalizeOrthographicText(query, whole).text;
    // Canonical counts partition the text. The search union is independent
    // of the implementation, derived from the written text and previous audit.
    const ids = [...new Set([...(table.recordsByKey.get(key)?.occurrenceIds ?? []),
      ...(aliasIds.get(key) ?? [])])].sort((a,b) => a-b);
    let offset = 0;
    assert.deepEqual(discovery.flatMap(s => {
      const hits = (s.forms.get(key) ?? []).map(n => offset + n - 1);
      offset += s.words;
      return hits;
    }), ids, query);
    const involved = new Set(ids.map(i => words[i].surah));
    const fromBreakdown = [...involved].flatMap(s =>
      evaluateWordBreakdownQuery(breakdown[s-1], query, 'exact').allMatchedOccurrences
        .map(o => indexed.get([s, o.ayahNumber, o.wordIndex].join(':'))!.id));
    assert.deepEqual(fromBreakdown, ids, query);
    const matches = engine.search(query, opts).matches;
    assert.deepEqual(matches.map(m => [m.surahNumber, m.ayahNumber, ...m.matchedWordIndices].join(':')),
      ids.map(i => reference(words[i])), query);
    for (const [j, hit] of matches.entries()) {
      const raw = words[ids[j]].rawText;
      assert.equal(hit.rawAyahText.slice(hit.rawMatchStart, hit.rawMatchEnd), raw, query);
      assert.equal(hit.matchedSlice, raw, query);
    }
    const grouped = executeGroupedComprehensiveSearch({ ...options, query });
    for (const group of [grouped.baseResult.entries, grouped.scopedEntries]) {
      assert.deepEqual(group.flatMap(e => e.matchedOccurrences.map(o => o.id)).sort((a,b)=>a-b), ids, query);
    }
    const comparison = computeUnifiedWordComparison(corpus, [query], 'orthographic', whole, 'hafs');
    assert.equal(comparison.singleStats[0].totalOccurrences, ids.length, query);
    const found = lookupGroups(root.groups, query);
    for (const row of resolved.filter(r => r[5] === query || r[4] === query)) {
      const group = found.find(g => g.name === row[7]);
      assert.ok(group?.hits.some(h => h.word.id === indexed.get(ref(row))!.id && h.form === cleanQuranicWord(row[5])), ref(row));
    }
  }
});

test('Position-specific, dual and homographic cases stay separate, including capped duplicate queries', () => {
  for (const [term, count] of Object.entries({
    'يبدأ': 6, 'الرؤيا': 3, 'الذين': 811, 'اللذين': 1, 'خطأ': 2, 'خطئا': 3,
    'تدعو': 1, 'تدعوا': 4, 'قل': 294, 'قال': 416,
  })) assert.equal(engine.search(term, opts).totalMatches, count, term);
  assert.equal(engine.search('تدعو', opts).matches[0].surahNumber, 70);
  const disabled = { ...opts, orthographicRules: { ...whole, standardSpelling: false } };
  assert.equal(engine.search('تدعوا', disabled).totalMatches, 4);
  assert.equal(engine.search('اللذين', disabled).totalMatches, 0);
  const both = engine.search('يبدأ/يَبْدَؤُا۟', { ...opts, maxReturnedMatches: 2 });
  assert.equal(getFullUniquePositionCounts(both)?.overallTokenAligned, 6);
  assert.equal(both.totalMatches, 6);
  assert.deepEqual(both.termResults.map(x => x.matches.length), [2,2]);
  const partial = { ...opts, orthographicRules: { ...whole, matchScope: 'partial' as const } };
  assert.deepEqual(engine.search('تدعوا', partial).matches.map(m => [m.surahNumber, m.ayahNumber]),
    [[17,110],[25,14],[47,35],[70,17],[72,18]]);
  assert.equal(engine.search('تدعوا/تدعو', opts).totalMatches, 4);
  assert.equal(engine.search('تدعو/تدعوا', partial).totalMatches, 40);
  assert.equal(engine.search('تدعوا', { ...partial, reading: 'warsh' }).totalMatches, 5);
  const checked = new Set<string>();
  for (const row of resolved) {
    const id = ref(row);
    const combined = engine.search(row[4] + '/' + row[5], opts);
    const locations = combined.matches.map(m => [m.surahNumber, m.ayahNumber, ...m.matchedWordIndices].join(':'));
    assert.ok(locations.includes(id), id);
    assert.equal(new Set(locations).size, locations.length, id);
    assert.equal(combined.totalMatches, locations.length, id);
    const query = combined.query;
    if (!checked.has(query)) {
      checked.add(query);
      const comparison = computeUnifiedWordComparison(corpus, [query], 'orthographic', whole, 'hafs');
      assert.equal(comparison.singleStats[0].totalOccurrences, locations.length, query);
      assert.equal(comparison.singleStats[0].totalMatches, locations.length, query);
      const frequency = executeGroupedComprehensiveSearch({ query, riwayah: 'hafs', repository,
        searchMode: 'orthographic', orthographicRules: whole, groupingMode: 'partial' });
      assert.deepEqual(frequency.scopedEntries.flatMap(e => e.matchedOccurrences.map(reference)).sort(),
        [...locations].sort(), query);
    }
    assert.ok(engine.search(row[3], opts).matches.some(m =>
      [m.surahNumber,m.ayahNumber,...m.matchedWordIndices].join(':') === id), id);
  }
  for (const o of getSharedGraphicRepository('warsh').registry.occurrences) {
    assert.equal(spellingInput(o.rawText, o), o.rawText);
  }
});

test('Family grouping and the explorer retain just the IDs of each spelling from the same graphic record', () => {
  const relevant = new Set(['تَدْعُوا۟', 'ٱلَّذَيْنِ', 'خَطَـًۭٔا']);
  for (const repo of [repository, table]) {
    const seen: number[] = [];
    for (const group of buildWordFamilyGroups(repo, 'orthographic', 'affixes', whole)) {
      if (!group.forms.some(form => form.record.rawForms.some(f => relevant.has(f.rawText)))) continue;
      const explorer = familyGroupToExplorerFormItems(group, repo);
      for (const [i, form] of group.forms.entries()) {
        assert.equal(form.count, explorer[i].matchedOccurrences.length);
        for (const o of explorer[i].matchedOccurrences) {
          assert.equal(form.normalizedForm, normalizeOrthographicText(o.rawText, whole, o).text, reference(o));
          if (relevant.has(o.rawText)) seen.push(o.id);
        }
      }
    }
    assert.deepEqual(seen.sort((a,b) => a-b), words.filter(o => relevant.has(o.rawText)).map(o => o.id));
  }
});

for (const reading of ['hafs', 'warsh'] as const) {
  test(reading + ': written lookup, word families and per-verse results count positions once', () => {
    const repo = getSharedOrthographicRepository(reading, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
    const rules = { ...whole, matchScope: 'partial' as const };
    const groups = buildWordFamilyGroups(repo, 'orthographic', 'partial', rules);
    const texts = getRawCorpusForRiwayah(reading) as QuranSurahCorpus[];
    const indices = texts.map(s => indexSurahForWordBreakdown(s.ayahs, {
      reading, searchMode: 'orthographic', orthographicRules: rules,
    }));
    const search = (query: string, groupingMode: 'partial' | 'affixes') => executeGroupedComprehensiveSearch({
      query, riwayah: reading, repository: repo, searchMode: 'orthographic', orthographicRules: rules, groupingMode,
    }).scopedEntries;
    const ids = (rows: ReturnType<typeof search>) => rows.flatMap(e => e.matchedOccurrences.map(o => o.id)).sort((a,b)=>a-b);
    for (const [query, count] of Object.entries({ 'يدعوا': 8, 'الذين': 1000, 'تدعوا': 5 })) {
      const hits = ids(search(query, 'partial'));
      assert.equal(hits.length, count, query);
      assert.equal(new Set(hits).size, count);
      const family = groups.find(group => group.baseStem === query)!;
      assert.equal(family.totalCount, count, query);
      assert.deepEqual(family.forms.flatMap(f => [...f.record.occurrenceIds]).sort((a,b) => a-b), hits);
      assert.equal(computeUnifiedWordComparison(texts, [query], 'orthographic', rules, reading)
        .singleStats[0].totalOccurrences, count, query);
    }
    const forms = search('يدعوا', 'affixes');
    assert.deepEqual(forms.map(e => e.key).sort(), ['يدعو','يدعوكم','يدعوك','يدعوه','يدعوهم'].sort());
    assert.equal(ids(forms).length, 15);
    assert.deepEqual(ids(forms), ids(search('يدعو', 'affixes')));
    assert.deepEqual(ids(forms), ids(search('يدعوا/يدعو', 'affixes')));
    assert.equal(ids(search('الذين', 'affixes')).length, 1000);
    const expected = repo.registry.occurrences.filter(o => o.rawText.replace(/[^ء-غف-يٱے]/g, '') === 'يدعوا');
    assert.equal(expected.length, 8);
    for (const query of ['يدعوا','يدعو','يدعو/يدعوا']) {
      const both = engine.search(query, { ...opts, reading });
      assert.equal(both.totalMatches, expected.length);
      assert.deepEqual(both.matches.map(m => [m.surahNumber, m.ayahNumber, ...m.matchedWordIndices].join(':')), expected.map(reference));
      assert.deepEqual(both.matches.map(m => m.matchedSlice), expected.map(o => o.rawText));
    }
    const found = indices.flatMap((idx,i) => evaluateWordBreakdownQuery(idx, 'يدعوا', 'affixes')
      .allMatchedOccurrences.map(o => [i+1, o.ayahNumber, o.wordIndex].join(':')));
    assert.deepEqual(found, ids(forms).map(id => reference(repo.registry.occurrences[id])));
  });
}

test('Mixed spellings of repeated words in Yunus 34 each highlight the same original phrase', () => {
  const results = ['يبدأ', 'يبدؤا'].flatMap(first => ['يبدأ', 'يبدؤا'].map(last =>
    engine.search([first, 'الخلق ثم يعيده قل الله', last].join(' '), opts)));
  for (const result of results) {
    assert.equal(result.totalMatches, 1);
    assert.deepEqual(result.matches[0].matchedWordIndices, [6,7,8,9,10,11,12]);
    assert.equal(result.matches[0].matchedSlice, results[0].matches[0].matchedSlice);
    assert.equal(result.matches[0].surahNumber, 10);
    assert.equal(result.matches[0].ayahNumber, 34);
  }
});
