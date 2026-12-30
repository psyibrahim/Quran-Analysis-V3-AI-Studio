// Run with tsx scripts/auditSearchKeys.ts. Uses the bundled readings only.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getSharedGraphicRepository, getSharedOrthographicRepository, getRawCorpusForRiwayah } from '../src/labs/wordFrequencies/corpusLoader';
import { DEFAULT_LAB_ORTHOGRAPHIC_POLICY } from '../src/labs/wordFrequencies/orthographicPolicy';
import { buildWordFamilyGroups } from '../src/labs/wordFrequencies/wordFamilyGrouping';
import { DEFAULT_ORTHOGRAPHIC_RULES as rules, getSharedSearchEngine, normalizeOrthographicText, searchTargetViews, wordSearchKeys } from '../src/search';
import { createDiscoveryIndexer } from '../src/labs/discovery/discoveryIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import type { QuranSurahCorpus } from '../src/types';

const report: Record<string, unknown> = {};
const before = JSON.parse(readFileSync('docs/audits/spelling-after-dictionary.json', 'utf8')).readings;
const rows = [['الرواية','السورة','الآية','الكلمة','الرسم المضبوط','المفتاح المكتوب','التجميع الإملائي','مفاتيح البحث']];
const off = { ...rules, standardSpelling: false };
for (const reading of ['hafs','warsh'] as const) {
  const file = reading === 'hafs' ? 'src/data/quranCorpus.json' : 'src/data/madani/quranCorpus_madani.json';
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), before[reading].sha256);
  const text = getRawCorpusForRiwayah(reading) as QuranSurahCorpus[];
  const registry = getSharedGraphicRepository(reading).registry;
  const table = getSharedOrthographicRepository(reading, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const canonical: string[] = [];
  for (const r of table.sortedByCountDesc) for (const id of r.occurrenceIds) {
    assert.equal(canonical[id], undefined);
    canonical[id] = r.key;
  }
  const discover = createDiscoveryIndexer(BASELINE_STANDARD_PROFILE);
  const written = new Map<string, number[]>(), union = new Map<string, number[]>();
  let cursor = 0, letters = 0, changes = 0;
  const changedKeys = new Set<string>();
  for (const s of text) {
    const index = discover(s);
    const first = cursor;
    letters += index.chars;
    const found = new Map<string, number[]>();
    for (const v of s.ayahs) {
      const source = reading === 'hafs' ? v.textUthmani : reading;
      const views = searchTargetViews(v.textUthmani, rules, source).map(view => view.text.split(' '));
      const plain = normalizeOrthographicText(v.textUthmani, off).text.split(' ');
      assert.ok(views.every(view => view.length === plain.length));
      for (const [i,key] of plain.entries()) {
        const w = registry.occurrences[cursor];
        const ref = [s.number,v.numberInSurah,i+1].join(':');
        assert.equal([w.surah,w.ayah,w.wordIndex].join(':'), ref);
        const keys = wordSearchKeys(w.rawText, w);
        assert.equal(canonical[cursor], keys[0], ref);
        assert.ok(keys.includes(key), ref);
        assert.deepEqual(new Set(views.map(view => view[i])), new Set(keys), ref);
        if (!written.has(key)) written.set(key, []);
        written.get(key)!.push(cursor);
        for (const k of keys) {
          if (!union.has(k)) union.set(k, []);
          union.get(k)!.push(cursor);
          if (!found.has(k)) found.set(k, []);
          found.get(k)!.push(cursor-first+1);
        }
        if (key !== keys[0]) {
          changes++;
          changedKeys.add(key);
          rows.push([reading === 'hafs' ? 'حفص' : 'ورش', String(s.number),String(v.numberInSurah),
            String(i+1), w.rawText, key, keys[0], keys.join(' / ')]);
        }
        cursor++;
      }
    }
    assert.deepEqual(found, index.forms, 'discovery ' + s.number);
  }
  assert.equal(cursor, before[reading].words);
  assert.equal(letters, before[reading].letters);
  const whole = { ...rules, matchScope: 'whole_word' as const };
  const engine = getSharedSearchEngine();
  const queries = new Set(Array.from(changedKeys, k => normalizeOrthographicText(k, whole, reading).text));
  for (const q of queries) {
    const matches = engine.search(q, { reading, mode: 'orthographic', orthographicRules: whole, dotlessSearch: false }).matches;
    const expected = union.get(q) ?? [];
    assert.equal(matches.length, expected.length, reading+' '+q);
    for (const [i,id] of expected.entries()) {
      const w = registry.occurrences[id], m = matches[i];
      assert.deepEqual([m.surahNumber, m.ayahNumber, ...m.matchedWordIndices, m.matchedSlice],
        [w.surah,w.ayah,w.wordIndex,w.rawText], q);
    }
  }
  const families = buildWordFamilyGroups(table, 'orthographic', 'partial', rules);
  const wanted = new Map<string,Set<number>>(families.map(f => [f.baseStem,new Set<number>()]));
  for (const [key, ids] of union) {
    for (let i = 0; i < key.length; i++) for (let j = i+3; j <= key.length; j++) {
      const set = wanted.get(key.slice(i,j));
      if (set) for (const id of ids) set.add(id);
    }
  }
  for (const group of families) {
    const ids = group.forms.flatMap(f=>f.record.occurrenceIds);
    assert.equal(ids.length, group.totalCount);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(new Set(ids), wanted.get(group.baseStem), group.baseStem);
  }
  report[reading] = {sha256:before[reading].sha256, words:cursor, letters, writtenKeys: written.size,
    statisticalKeys:table.recordsByKey.size, searchKeys:union.size, differingPositions:changes,
    differingWrittenKeys:changedKeys.size, testedQueries:queries.size, testedPartialFamilies:families.length};
}
console.log(report);
writeFileSync('docs/audits/search-keys.json', JSON.stringify(report,null,2)+'\n');
writeFileSync('docs/audits/search-keys.csv','\uFEFF'+rows.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
