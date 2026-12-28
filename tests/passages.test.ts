import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuranSurahCorpus } from '../src/types';
import hafs from '../src/data/quranCorpus.json';
import warsh from '../src/data/madani/quranCorpus_madani.json';
import { BASELINE_STANDARD_PROFILE as base, DOTLESS_CATEGORIES_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { buildPassageIndex, locate, fromVerse, type Unit } from '../src/labs/passages/passageIndex';
import { defaults, inspectWindow, modes, searchWindows, unitOf, type WindowQuery, type Mode } from '../src/labs/passages/windowSearch';

const index = buildPassageIndex(hafs as QuranSurahCorpus[], base);
const other = buildPassageIndex(warsh as QuranSurahCorpus[], base);
const best = (options: Partial<WindowQuery>, data = index) => searchWindows(data, { ...defaults, ...options })[0];

test('Every record is computed from the active reading and counts match the position explorer', () => {
  for (const [d, totals, scores] of [
    [index, [325754,77430,6236], [28,37,73,6,23,131,10]],
    [other, [325242,77425,6214], [28,37,87,6,23,148,10]],
  ] as const) {
    assert.deepEqual([d.letters.length,d.tokens.length,d.verses.length], totals);
    assert.equal(d.initials.length, 14);
    for (const [i, mode] of (Object.keys(modes) as Mode[]).entries()) {
      const q = { ...defaults, mode, ending: mode === 'alternate' ? 'pattern' as const : 'written' as const };
      const [r] = searchWindows(d,q);
      assert.equal(r.score, scores[i]);
      const start = r.starts[0];
      const proof = inspectWindow(d,q,start,start+r.length);
      assert.equal(proof.valid,true);
      assert.equal(locate(d,unitOf(q),start).chapter, r.chapter);
      assert.equal(locate(d,unitOf(q),start+r.length-1,true).chapter, r.chapter);
    }
  }
  const dotless = buildPassageIndex(hafs.slice(0, 2) as QuranSurahCorpus[], DOTLESS_CATEGORIES_PROFILE);
  assert.notEqual(dotless.alphabet.length,28);
  assert.equal(dotless.wordLetters[dotless.verseWords[7]],138);
  assert.equal(best({scope:1},dotless).chapter,1);
  assert.equal(best({},dotless).chapter,2);
});

test('No 27 consecutive words cover the alphabet, even across surah boundaries (independent fixed-width check)', () => {
  const { letters, wordLetters, tokens } = index;
  const records: number[] = [];
  for (let i = 0; i + 27 <= tokens.length; i++) {
    const kinds = new Set(letters.subarray(wordLetters[i],wordLetters[i+27]));
    assert.ok(kinds.size < 28);
    if (i + 28 <= tokens.length) {
      for (const id of letters.subarray(wordLetters[i+27],wordLetters[i+28])) kinds.add(id);
      if (kinds.size === 28) records.push(i);
    }
  }
  const r = best({});
  assert.deepEqual(records, r.starts);
  assert.equal(records.length,1);
  assert.equal(r.chapter,80);
  const i = records[0];
  assert.equal(locate(index, 'word',i).number,24);
  assert.equal(locate(index,'word',i+27).number,33);
  const proof = inspectWindow(index,defaults,i,i+28);
  assert.deepEqual([proof.loseFirst,proof.loseLast], [['ظ'],['ج']]);
  assert.equal(proof.to-proof.from,129);
  assert.equal(inspectWindow(index,defaults,i+1,i+29).valid,false);
  assert.equal(best({unit:'letter'}).score,122);
  assert.equal(best({unit:'verse'}).score,1);
  assert.equal(best({mode:'absent',unit:'letter'}).score,144);
  assert.equal(best({mode:'initials',unit:'letter'}).score,25);
  assert.equal(best({mode:'diversity',scope:'joined'}).starts.length,8);
});

test('Exhaustively check short sequences, every overlapping tie and boundary for each mode', () => {
  const make = (number: number, text: string[]) => ({
    ...hafs[0], number, ayahs: text.map((t,i) => ({...hafs[0].ayahs[0], textSimple:t, textUthmani:t, numberInSurah:i+1})),
  }) as QuranSurahCorpus;
  const small = buildPassageIndex([make(1,['با نا','با نا','ا م','نا','تم','نا']), make(2,['تم','نا','تم','ما','ما'])],base);
  for (const mode of Object.keys(modes) as Mode[]) {
    for (const unit of ['letter','word','verse'] as Unit[]) {
      for (const scope of ['joined','separate',1,2] as const) {
        const q = {...defaults, mode, unit, scope, width: 3, custom:['ب','ن','م']};
        const actual = searchWindows(small,q);
        const groups = scope === 'joined' ? [{number:null,start:0,end:11}] : small.chapters.filter(c=>scope==='separate'||c.number===scope);
        for (const group of groups) {
          const low = fromVerse(small,unitOf(q),group.start), high = fromVerse(small,unitOf(q),group.end);
          const matches: {start:number; end:number;score:number}[] = [];
          for (let a=low;a<high;a++) for (let b=a+1;b<=high;b++) {
            const sample = inspectWindow(small,q,a,b);
            if (sample.valid) matches.push({start:a,end:b,score:mode==='diversity'?sample.diversity:b-a});
          }
          const top = (mode==='all'||mode==='initials'?Math.min:Math.max)(...matches.map(m=>m.score));
          const result = actual.find(r=>r.chapter===group.number);
          assert.deepEqual(result?.starts.map(n=>[n,n+result.length]) ?? [],
            matches.filter(m=>m.score===top).map(m=>[m.start,m.end]), JSON.stringify(q));
        }
      }
    }
  }
  // ا ا م ا م ا | م ا م ا ا  -> starts at the second ending; preserves the odd last A.
  assert.equal(best({mode:'alternate',scope:'joined'},small).score,9);
  assert.equal(best({mode:'alternate',scope:'separate'},small).score,5);
  assert.equal(best({mode:'diversity',width:0},small),undefined);
  assert.equal(best({mode:'diversity',width:99},small),undefined);
  assert.equal(best({mode:'all',custom:[]},small),undefined);
});
