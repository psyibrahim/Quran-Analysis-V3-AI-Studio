// Run with tsx scripts/buildRootIndex.ts <data.json>. Keep one classification
// per source row, in canonical verse order. Never align across verse boundaries.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { getSharedOccurrenceRegistry } from '../src/labs/wordFrequencies/corpusLoader';
import { registrySignature } from '../src/labs/roots/registrySignature';
import { alignVerse, isDirect, type SourceSpan } from '../src/labs/roots/textAlignment';

interface Row { sn: number; p: string; wt: string; r: string }
const source: Row[] = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '')).rows;
const byVerse = new Map<string, Row[]>();
for (const row of source) {
  assert.ok(row.r?.trim() && row.wt && Number.isInteger(row.sn));
  const key = row.sn + ':' + Number(row.p);
  if (!byVerse.has(key)) byVerse.set(key, []);
  byVerse.get(key)!.push(row);
}

const registry = getSharedOccurrenceRegistry('hafs');
const names = [...new Set(source.map(row => row.r))];
const keys = new Map(names.map((name, i) => [name, i]));
const ids: number[] = [];
const links: SourceSpan[] = [];
const words = registry.occurrences;
let different = 0;
for (let start = 0; start < words.length;) {
  const { surah, ayah } = words[start];
  const ref = surah + ':' + ayah;
  const rows = byVerse.get(ref);
  assert.ok(rows, ref);
  byVerse.delete(ref);
  let end = start + 1;
  while (end < words.length && words[end].surah === surah && words[end].ayah === ayah) end++;
  const local = words.slice(start, end).map(w => w.rawText);
  const spans = alignVerse(ref, local, rows.map(r => r.wt));
  const before = links.length;
  for (const span of spans) {
    // Direct spans advance both streams by one. Store only the exceptions.
    if (!isDirect(span, local[span.first])) {
      links.push({ ...span, row: ids.length, first: start + span.first, last: start + span.last });
    }
    ids.push(keys.get(rows[span.row].r)!);
  }
  if (links.length !== before) different++;
  start = end;
}
assert.equal(byVerse.size, 0);
assert.equal(ids.length, source.length);
console.log({ written: words.length, rows: ids.length, classes: names.length, different, nonDirectRows: links.length });
const payload = { signature: registrySignature(registry), names, ids, links };
writeFileSync('src/labs/roots/hafsIndex.json', JSON.stringify(payload) + '\n');
