import test from 'node:test';
import assert from 'node:assert/strict';
import { getSharedOccurrenceRegistry, getRawCorpusForRiwayah } from '../src/labs/wordFrequencies/corpusLoader';
import { buildRootIndex, getRootIndex, lookupGroups, selectWitnesses, witnessRanges } from '../src/labs/roots/rootIndex';

import { alignVerse } from '../src/labs/roots/textAlignment';
import { tokenizeAyah } from '../src/search/tokenizer';
import source from '../src/labs/roots/hafsIndex.json';

test('Source spans cover each written character once and preserve every classification', () => {
  const {groups, alignments, totalRows, totalWords} = getRootIndex()!;
  assert.equal(groups.length, 1767);
  assert.equal(totalRows,77430);
  assert.equal(totalWords,77430);
  assert.deepEqual(alignments.flatMap(a=>a.words.map(w=>[w.surah,w.ayah,w.wordIndex])), [
    [2,181,3],[8,6,4],[13,37,8],[15,7,1],[15,7,2],[27,20,4],[27,20,5],[36,22,1],[36,22,2],
  ]);
  const registry = getSharedOccurrenceRegistry('hafs');
  const hits = groups.flatMap(g => g.hits).sort((a,b)=>a.row-b.row);
  assert.equal(hits.length, 77430);
  assert.equal(hits.filter(h => !h.span).length, 77421);
  let cursor = 0;
  const chunks: string[] = [];
  hits.forEach((hit,i) => {
    assert.equal(i,hit.row);
    const {word,span} = hit;
    assert.equal(word.id,cursor);
    if (!span) {
      chunks.push(word.rawText);
      cursor++;
    } else {
      const last = registry.occurrences[span.last];
      const raw = registry.occurrences.slice(word.id,span.last+1).map(w=>w.rawText.slice(
        w.id===word.id ? span.from : 0,w.id===last.id ? span.to : undefined)).join('');
      chunks.push(raw);
      cursor = span.last + Number(span.to === last.rawText.length);
    }
  });
  assert.equal(cursor,totalWords);
  assert.ok(chunks.join('') === registry.occurrences.map(w=>w.rawText).join(''));
  for (const [key,total,verses] of [['ما',2524,1822],['لو',201,191],['بعد',235,223]] as const) {
    const data = selectWitnesses(groups.find(g=>g.name===key)!,0,'');
    assert.deepEqual([data.count,data.verses.length],[total,verses]);
  }
  assert.equal(groups.find(g=>g.name==='لي')!.hits.length,61);
  assert.deepEqual(lookupGroups(groups,'بعدما').map(g=>g.name).sort(), ['بعد','ما']);
  assert.ok(lookupGroups(groups,'ما لي').some(g=>g.name==='ما'));
  const corpus = getRawCorpusForRiwayah('hafs');
  const highlights = alignments.map(a=>a.parts.map(({hit})=>{
    const {surah,ayah}=hit.word;
    const raw = corpus[surah-1].ayahs[ayah-1].textUthmani;
    const [[start,end]]=witnessRanges([hit],tokenizeAyah(raw,surah,ayah));
    return raw.slice(start,end);
  }));
  assert.deepEqual(highlights, [
    ['بَعْدَ','مَا'],['بَعْدَ','مَا'],['بَعْدَ','مَا'],['لَّوْ مَا'],['مَا لِىَ'],['وَمَا لِىَ'],
  ]);
});

test('Alignment rejects mismatches, foreign readings and broken links without shifting later words', () => {
  const registry = getSharedOccurrenceRegistry('hafs');
  assert.equal(buildRootIndex(getSharedOccurrenceRegistry('warsh')), null);
  assert.equal(buildRootIndex({...registry, occurrences: registry.occurrences.slice(1)}), null);
  assert.equal(buildRootIndex(registry,{...source, links: source.links.slice(1)}), null);
  assert.throws(()=>alignVerse('1:1',['من','قبل'],['من','بعد']),/1:1/);
  assert.throws(()=>alignVerse('1:1',['مَا'],['ۚ']),/1:1/);
  assert.throws(()=>alignVerse('1:1',['أٓ'],['ء','ا']),/split/);
  assert.deepEqual(alignVerse('1:1',['بَعْدَمَا','قَالَ'],['بعد','ما','قال']).map(r=>r.first),[0,0,1]);
});

test('root and word searches, ambiguous classifications, surah and form scopes', () => {
  const {groups} = getRootIndex()!;
  assert.equal(lookupGroups(groups,'ك ت ب')[0].name,'كتب');
  assert.ok(lookupGroups(groups,'الكتاب').some(g => g.name === 'كتب'));
  assert.ok(lookupGroups(groups,'من').some(g => g.name === 'مِن'));
  assert.ok(lookupGroups(groups,'من').some(g => g.name === 'مَن'));
  const divine = groups.find(g => g.name === 'ءله')!;
  assert.equal(divine.hits.length, 2851);
  const data = selectWitnesses(divine,0,'الله');
  assert.equal(data.count,2155);
  assert.equal(data.verses.length,1567);
  const first = selectWitnesses(divine,1,'الله');
  assert.equal(first.count,1);
  assert.equal(first.verses[0][0].word.wordIndex,2);
});
