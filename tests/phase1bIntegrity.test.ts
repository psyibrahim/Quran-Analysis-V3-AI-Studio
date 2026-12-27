import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLayeredHighlightSpans,sanitizeHighlightSpan} from '../src/search/highlightSpans';
import {transformQuranTextForDisplay} from '../src/utils/dotlessDisplay';
const load=(file:string)=>JSON.parse(readFileSync('src/data/'+file+'.json','utf8'));
const corpora=[load('quranCorpus'),load('madani/quranCorpus_madani')];

test('B1 deleted hamza cannot acquire the next mark, even next to a lam',()=>{
 const raw=corpora[0][15].ayahs[68].textUthmani;
 const all=[...raw.matchAll(/ءَ/g)].map(m=>m.index!);
 assert.ok(all.length);
 for(const pos of all) {
   const t=transformQuranTextForDisplay(raw,{removeDots:true,stripTashkeel:false});
   const span=t.mapSpan({rawStart:pos,rawEnd:pos+1});
   assert.equal(span.rawStart,span.rawEnd);
   assert.deepEqual(buildLayeredHighlightSpans(t.text,[span]),[]);
 }
 assert.equal(sanitizeHighlightSpan('لَ',1,1),null);
 assert.deepEqual(sanitizeHighlightSpan('لَ',0,1),{rawStart:0,rawEnd:2});
});

import {availableJuz, withJuzStatus} from '../src/utils/juzMetadata';
import {QURAN_60_AHZAB} from '../src/data/quranHizbBoundaries';
import {createQuranLocation} from '../src/utils/mutashabihatEngine';
test('B6 compare all edition metadata, retain Hafs at shared global IDs, and suspend only disputed Warsh records',()=>{
 const [h,w]=corpora;
 const hafs=h.flatMap(s=>s.ayahs);
 let blocked=0;
 for(const a of hafs)assert.equal(withJuzStatus(a,false),a);
 for(const s of w)for(const a of s.ayahs){
   const ref=a.numberInHafs[0];
   const group=QURAN_60_AHZAB.filter(b=>s.number>b.surahNumber||s.number===b.surahNumber&&ref>=b.startAyah).at(-1)!;
   const expected=group.juz===a.juz?a.juz:null;
   assert.equal(availableJuz(a),expected);
   assert.equal(withJuzStatus(a,true).juz,expected);
   assert.equal(createQuranLocation(w,s.number,a.numberInSurah,undefined,false)?.juz,expected);
   if(expected===null){
     blocked++;
     const same=hafs[a.numberInQuran-1];
     assert.equal(same.numberInQuran,a.numberInQuran);
     assert.equal(availableJuz(same),same.juz);
     assert.equal(availableJuz(withJuzStatus(a,true)),null);
   }
 }
 assert.equal(blocked,41);
});
test('B6 comparison hizb labels and exports must distinguish comparison from edition juz',()=>{
 for(const file of ['components/LexicalHizbSimulator.tsx','components/LettersLab.tsx','export/phase13Adapters.ts']){
   const fields=readFileSync('src/'+file,'utf8').split('\n').filter(l=>/juzNumber|def\.juz|peakHizbJuz/.test(l)&&/جزء/.test(l));
   assert.ok(fields.length>0,file);
   for(const field of fields)assert.match(field,/جزء المقارنة/,file);
 }
});
