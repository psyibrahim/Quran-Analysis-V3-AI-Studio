// tsx scripts/auditSpelling.ts <data.json>
// Read-only with respect to the text, search rules and derived classification index.
import { strict as assert } from 'node:assert';
import type { QuranSurahCorpus } from '../src/types';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getRootIndex } from '../src/labs/roots/rootIndex';
import { alignVerse, isDirect } from '../src/labs/roots/textAlignment';
import { getRawCorpusForRiwayah, getSharedOrthographicRepository } from '../src/labs/wordFrequencies/corpusLoader';
import { DEFAULT_LAB_ORTHOGRAPHIC_POLICY } from '../src/labs/wordFrequencies/orthographicPolicy';
import { DEFAULT_ORTHOGRAPHIC_RULES, getSharedSearchEngine } from '../src/search';
import { isWrittenWord, writtenWords } from '../src/search/tokenizer';
import { defaultOrthographicWord as key, normalizeOrthographicText } from '../src/search/orthographicNormalizer';
import { reviewedSpelling, spellingInput } from '../src/search/spellingDictionary';
import { simpleLabels } from '../src/utils/goldenRatio';
import { cleanQuranicWord } from '../src/utils/arabic';
import { createDiscoveryIndexer } from '../src/labs/discovery/discoveryIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { buildQuranicPositionIndex } from '../src/utils/quranicPositionIndex';

interface Row { sn: number; p: string; wt: string; wn: string; r: string }
const data = readFileSync(process.argv[2]);
const sha = (file: Buffer) => createHash('sha256').update(file).digest('hex');
const source: Row[] = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, '')).rows;
const byVerse = new Map<string, Row[]>();
for (const row of source) {
  const ref = row.sn + ':' + Number(row.p);
  assert.ok(row.wn?.trim() && row.wt && row.r);
  if (!byVerse.has(ref)) byVerse.set(ref, []);
  byVerse.get(ref)!.push(row);
}
const index = getRootIndex()!;
const ordered = index.groups.flatMap(g => g.hits.map(hit => ({hit, name:g.name})))
  .sort((a,b) => a.hit.row - b.hit.row);
const rows = [['السورة','الآية','الكلمة','الرسم المحلي','مفتاح البحث','اقتراح المصدر','مفتاح الاقتراح','تصنيف المصدر']];
let cursor = 0, direct = 0, grouped = 0;
const reviewed = { green: 0, yellow: 0 };
const report = { reviewed, sourceSha256: sha(data), classifications: index.groups.length,
  sourceRows: source.length, alignments: index.alignments.map(a => ({
    ref: a.words[0].surah + ':' + a.words[0].ayah, words: a.words.map(w=>w.rawText),
    spans: a.parts.map(p=>({form:p.hit.form, classification:p.classification})),
  })), readings: {} as Record<string, unknown> };
const disabled = { ...DEFAULT_ORTHOGRAPHIC_RULES, standardSpelling: false };
const phrase = (raw: string) => writtenWords(raw).map(token => key(token)).join('');
for (const reading of ['hafs', 'warsh'] as const) {
  const table = getSharedOrthographicRepository(reading, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const records: string[] = [];
  for (const entry of table.sortedByCountDesc) {
    for (const id of entry.occurrenceIds) {
      assert.equal(records[id], undefined);
      records[id] = entry.key;
    }
  }
  let words = 0, letters = 0, verses = 0, changedByOption = 0, simpleDifferences = 0;
  let segmentedVerses = 0, simpleUnavailable = 0;
  const lexical = new Set<string>();
  const diagnostic = new Map<string, string[]>();
  const counts = new Map<string, number>();
  const discovery = createDiscoveryIndexer(BASELINE_STANDARD_PROFILE);
  // The registry loader exposes a narrowed structural type. Both bundled
  // readings carry the full ayah metadata and their own simple text.
  const corpus = getRawCorpusForRiwayah(reading) as QuranSurahCorpus[];
  for (const s of corpus) {
    const positions = buildQuranicPositionIndex([s], BASELINE_STANDARD_PROFILE);
    const found = discovery(s);
    const before = words;
    letters += positions.totalChars;
    for (const ayah of s.ayahs) {
      verses++;
      const ref = s.number + ':' + ayah.numberInSurah;
      assert.ok(ayah.textSimple?.trim(), ref);
      const local = writtenWords(ayah.textUthmani);
      const keys = local.map(token => key(token, ayah.textUthmani));
      const other = simpleLabels(ayah.textSimple, local);
      if (writtenWords(ayah.textSimple).length !== local.length) segmentedVerses++;
      const labels = other.filter(isWrittenWord);
      for (const [i, raw] of local.entries()) {
        const place = reading + ':' + ref + ':' + (i+1);
        const n = normalizeOrthographicText(raw, DEFAULT_ORTHOGRAPHIC_RULES, ayah.textUthmani);
        const ends = n.rawSpanEnds!;
        assert.ok(n.text && n.text === keys[i] && n.text === records[words], place);
        assert.ok(found.forms.get(n.text)?.includes(words-before+1), place);
        assert.equal(positions.words[words-before].token, raw, place);
        assert.ok(n.offsetMap.length === n.text.length && ends.length === n.text.length &&
          n.slotDiacritics?.length === n.text.length && ends.at(-1) === raw.length, place);
        for (const [j,start] of n.offsetMap.entries()) {
          assert.ok(start >= 0 && start < ends[j] && ends[j] <= raw.length &&
            (!j || (start >= n.offsetMap[j-1] && ends[j] >= ends[j-1])), place);
        }
        const surface = cleanQuranicWord(spellingInput(raw, ayah.textUthmani));
        assert.ok(surface, place);
        // Only the search option unifies alefs, and the lexical display
        // uses an independent hamza for unseated U+0654/U+0655 marks.
        const folded = surface.replace(/^([وف]?ر)ءا(?=[كه])/, '$1ا').replace(/[أإآٱ]/g, 'ا');
        assert.equal(folded, keys[i].replace(/[ٕٔ]/g, 'ء'), place);
        lexical.add(surface);
        if (normalizeOrthographicText(raw, disabled).text !== keys[i]) changedByOption++;
        if (other === local) simpleUnavailable++;
        else if (phrase(labels[i]) !== keys[i]) {
          simpleDifferences++;
          const pair = keys[i] + ' ' + phrase(labels[i]);
          if (!diagnostic.has(pair)) diagnostic.set(pair, [String(s.number), String(ayah.numberInSurah),
            String(i + 1), raw, keys[i], labels[i], phrase(labels[i])]);
          counts.set(pair, (counts.get(pair) ?? 0) + 1);
        }
        words++;
      }
      if (reading !== 'hafs') continue;
      const input = byVerse.get(ref)!;
      assert.ok(input, ref);
      byVerse.delete(ref);
      for (const span of alignVerse(ref, local, input.map(r=>r.wt))) {
        const r = input[span.row];
        const {hit, name} = ordered[cursor];
        assert.equal(hit.row, cursor++);
        assert.equal(name, r.r, ref);
        assert.equal(hit.word.id, words-local.length+span.first);
        if (!isDirect(span, local[span.first])) {
          assert.deepEqual(hit.span, { ...span, row: hit.row, first:hit.word.id,
            last:words-local.length+span.last });
          assert.equal(phrase(hit.form), phrase(r.wn), ref);
          grouped++;
          continue;
        }
        assert.equal(hit.span, undefined);
        direct++;
        const proposed = phrase(r.wn);
        const entry = reviewedSpelling(local[span.first], hit.word);
        if (entry) {
          assert.equal(entry.spelling, r.wn, ref);
          assert.equal(proposed, keys[span.first], ref);
          assert.equal(proposed, phrase(labels[span.first]), ref);
          reviewed[entry.group]++;
        }
        if (proposed !== keys[span.first]) {
          rows.push([String(s.number),String(ayah.numberInSurah),String(span.first+1),
            local[span.first],keys[span.first],r.wn,proposed,r.r]);
        }
      }
    }
    assert.equal(words-before, positions.words.length);
    assert.equal(words-before, found.words);
  }
  assert.equal(records.length, words);
  assert.deepEqual([words,letters], reading==='hafs' ? [77430,325754] : [77425,325242]);
  const path = reading==='hafs' ? 'src/data/quranCorpus.json' : 'src/data/madani/quranCorpus_madani.json';
  const sha256 = sha(readFileSync(path));
  const reference = reading === 'hafs'
    ? '0de7a46dc4774545ec46cf8beb374bd336c7a48fd985561e05554f8ecf193ad7'
    : 'b15fb6c0ce32b37d2f4ca4cf50320d84047d5f0e9d65ccc46fd0e7e8d8411605';
  assert.equal(sha256, reference, 'The bundled text changed for ' + reading);
  // Preserve the original, pre-dictionary review and its diagnostic files.
  if (reading === 'hafs') writeCsv('spelling-simple-hafs-after-dictionary', [
    ['سورة المثال','الآية','الكلمة','الرسم المحلي','المفتاح المعتمد','النص المبسط','مفتاح النص المبسط','عدد المواضع'],
    ...[...diagnostic].sort(([a],[b])=>counts.get(b)!-counts.get(a)!)
      .map(([k,line])=>[...line, String(counts.get(k))]),
  ]);
  report.readings[reading] = {
    sha256, surahs: corpus.length, verses, words, letters,
    searchKeys: table.recordsByKey.size, lexicalKeys: lexical.size, changedByOption,
    segmentedVerses, simpleDifferences, simplePairs:diagnostic.size, simpleUnavailable,
    ...(reading==='hafs' ? {direct, grouped, sourceDifferences:rows.length-1} : {}),
  };
}
assert.equal(byVerse.size, 0);
assert.equal(cursor, source.length);
assert.equal(cursor, ordered.length);
function writeCsv(file: string, lines: string[][]) {
  const csv = lines.map(line=>line.map(cell=>'"'+cell.replaceAll('"','""')+'"').join(',')).join('\r\n');
  writeFileSync('docs/audits/'+file+'.csv','\uFEFF'+csv+'\r\n');
}
assert.deepEqual(reviewed, { green: 124, yellow: 52 });
assert.equal(rows.length - 1, 110);
// Fail before publishing if the pending list changes for any other reason.
const baseline = readFileSync('docs/audits/spelling-review.csv', 'utf8').trim().split(/\r?\n/).slice(1);
const pending = baseline.map(line => line.slice(1, -1).split('","')).filter(([s,a,w,raw]) =>
  !reviewedSpelling(raw, { riwayah: 'hafs', surah: Number(s), ayah: Number(a), wordIndex: Number(w) }));
assert.equal(baseline.length, 286);
assert.deepEqual(rows.slice(1), pending);
// Drive the actual search API, including the parser and the offset maps.
// A witness must survive both independent queries and the combined union.
const engine = getSharedSearchEngine();
const cache = new Map<string, Map<string,string>>();
function searchPositions(term: string) {
  const cached = cache.get(term);
  if (cached) return cached;
  const result = engine.search(term, {
    mode: 'orthographic', reading: 'hafs', dotlessSearch: false,
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const positions = new Map<string,string>();
  for (const m of result.matches) {
    assert.equal(m.matchedWordIndices.length, 1, term);
    const ref = [m.surahNumber, m.ayahNumber, m.matchedWordIndices[0]].join(':');
    assert.ok(!positions.has(ref), term + ' ' + ref);
    positions.set(ref, m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd));
  }
  assert.equal(positions.size, result.totalMatches, term);
  cache.set(term, positions);
  return positions;
}
const dual = [['المجموعة','السورة','الآية','الكلمة','الرسم المضبوط','المفتاح السابق','المقابل الإملائي',
  'نتائج المفتاح السابق','نتائج المقابل','المواضع المشتركة','الإجمالي دون تكرار','التحقق من الموضع']];
for (const line of baseline) {
  const [s,a,w,raw,old,modern] = line.slice(1, -1).split('","');
  const entry = reviewedSpelling(raw, { riwayah: 'hafs', surah: +s, ayah: +a, wordIndex: +w });
  if (!entry) continue;
  const ref = [s,a,w].join(':');
  const first = searchPositions(old), second = searchPositions(modern);
  const union = searchPositions(old + '/' + modern);
  for (const results of [first, second, union, searchPositions(raw)]) assert.equal(results.get(ref), raw, ref);
  assert.deepEqual(union, new Map([...first, ...second]), ref);
  dual.push([entry.group === 'green' ? 'الخضراء' : 'الصفراء', s,a,w,raw,old,modern,
    String(first.size), String(second.size), String(first.size + second.size - union.size), String(union.size), 'مطابق']);
}
assert.equal(dual.length - 1, 176);
writeCsv('spelling-dual-176', dual);
writeCsv('spelling-pending', rows);
writeFileSync('docs/audits/spelling-after-dictionary.json', JSON.stringify(report,null,2)+'\n');
console.log(report.readings);
