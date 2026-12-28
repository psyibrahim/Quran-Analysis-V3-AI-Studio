import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuranSurahCorpus } from '../src/types';
import hafs from '../src/data/quranCorpus.json';
import warsh from '../src/data/madani/quranCorpus_madani.json';
import { BASELINE_STANDARD_PROFILE as base, DOTLESS_CATEGORIES_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { buildPassageIndex, locate } from '../src/labs/passages/passageIndex';
import { compareRate, createEngine, identity, hypotheses, series } from '../src/labs/relations/engine';
import { check, condition, eq, kinds, matches, presets, triple, validQuery, type Kind, type Query } from '../src/labs/relations/model';

const d=buildPassageIndex(hafs as QuranSurahCorpus[],base);
const w=buildPassageIndex(warsh as QuranSurahCorpus[],base);
const engine=createEngine(d), other=createEngine(w);

test('numeric relations, eligibility, Arabic-lab examples and ordering by exact fraction',()=>{
  for (const [a,op,b,c] of [[12,'twice',6],[5,'half',10],[123,'reverse',321],[1,'reverse',100],
    [4,'diff',3,7],[10,'sum',2,8],[24,'multiple',8],[0,'eq',0],[1,'lt',2],[12,'gt',2],[5,'ne',2]] as const)
    assert.equal(matches(a,op,b,c),true,op);
  assert.equal(matches(0,'multiple',2),false);
  assert.equal(matches(7,'multiple',0),false);
  assert.equal(condition([eq('between',0)])({s:1,start:0,end:1}),null);
  assert.equal(condition([eq('between',0)])({s:1,start:0,end:1,between:0}),true);
  assert.equal(validQuery({...presets.window,width:0}),false);
  const f={q:presets.ayah, first:{s:1,start:0,end:1}};
  assert.deepEqual([{...f,hits:1,total:28},{...f,hits:2,total:1000},{...f,hits:1,total:1000}]
    .sort(compareRate).map(x=>x.hits+'/'+x.total),['1/1000','2/1000','1/28']);
});

test('Kahf window is one of many matches, but the most diverse one. Cross-verse switch and pages preserve offsets',()=>{
  const q=presets.window;
  const page=engine.run({q,order:'k',descending:true});
  assert.equal(page.hits,81);
  assert.equal(page.total,d.tokens.length-3*114);
  const r=page.rows[0];
  assert.deepEqual([r.s,r.i,r.k,r.v,r.l],[18,18,18,82,25]);
  assert.equal(page.rows[1].k! < 18,true);
  const only=engine.run({q:{...q,inside:true}});
  assert.equal(only.total,d.verses.reduce((n,_,i)=>n+Math.max(0,d.verseWords[i+1]-d.verseWords[i]-3),0));
  const focus=engine.run({q,focus:identity(r,q)});
  assert.equal(focus.rows[0].start,r.start);
  assert.ok(focus.focused>0);
  const p2=engine.run({q,offset:8});
  assert.equal(p2.offset,8);
  assert.equal(other.run({q,order:'k',descending:true}).rows[0].v,81);
  assert.equal(engine.run({q:{...q,width:5}}).hits,64);
  assert.equal(engine.run({q:{...q,width:99999}}).total,0);
});

test('automated scan counts all windows and exposes the centered Qadr witness for both readings',()=>{
  const q:Query={kind:'window',width:6,rules:[eq('p','k'),eq('p','r')]};
  const got=engine.batch(q);
  const f=got.findings.find(x=>JSON.stringify(x.q.rules)===JSON.stringify(q.rules))!;
  assert.deepEqual([f.hits,f.total,f.first.s,f.first.p,f.first.k,f.first.r],[1,76860,97,13,13,13]);
  const second=other.run({q,focus:identity(f.first,q)});
  assert.deepEqual([second.hits,second.total,second.focused],[1,76855,0]);
  for(const [data,row] of [[d,f.first],[w,second.rows[0]]] as const) {
    assert.equal(new Set(data.letters.slice(data.wordLetters[row.start],data.wordLetters[row.end])).size,13);
    assert.equal(locate(data,'word',row.start).number,3);
    assert.equal(locate(data,'word',row.end-1).number,4);
  }
});

test('all missing sets, ties and complementary pairs are computed independently from the selected profile',()=>{
  const all=engine.run({q:{kind:'cover',rules:[]}});
  assert.equal(all.groups.length,34);
  assert.equal(all.groups.reduce((s,x)=>s+x.ties,0),all.hits);
  const f=engine.run({q:{kind:'cover',chapter:1,rules:[]}});
  const r=f.rows[0];
  assert.deepEqual([f.hits,r.src,r.srcK,r.need,r.w,r.s,r.k,r.v,r.i],[1,1,21,7,8,48,21,29,29]);
  const missing=new Set(d.alphabet.map((_,i)=>i));
  for (const c of d.letters.slice(0,d.wordLetters[d.verseWords[7]])) missing.delete(c);
  for (const c of d.letters.slice(d.wordLetters[r.start],d.wordLetters[r.end])) missing.delete(c);
  assert.equal(missing.size,0);
  const pairs=engine.run({q:presets.pair});
  assert.equal(pairs.total,114*113/2);
  assert.ok(pairs.hits>0);
  for (const x of pairs.rows) assert.ok(x.s<x.s2! && x.sm!>0 && x.sm2!>0 && x.missing===0);
  const reduced=buildPassageIndex(hafs.slice(0,3) as QuranSurahCorpus[],DOTLESS_CATEGORIES_PROFILE);
  const sample=createEngine(reduced).run({q:{kind:'surah',rules:[]}});
  assert.equal(sample.rows[0].sc!+sample.rows[0].sm!,reduced.alphabet.length);
});

test('absence compares all tied maxima and neither invents boundary words nor mixes readings',()=>{
  const page=engine.run({q:presets.gap});
  assert.deepEqual([page.total,page.hits],[29,1]);
  const r=page.rows[0];
  assert.deepEqual([d.alphabet[r.code!],r.s,r.v,r.w,r.vs,r.common,r.same],['ق',4,11,176,176,3,0]);
  assert.equal(other.run({q:{...presets.gap,letter:'ق'}}).hits,0);
  assert.equal(engine.run({q:{kind:'gap',rules:[]}}).groups.length,28);
  assert.equal(engine.run({q:{kind:'gap',joined:true,letter:'ق',rules:[]}}).rows[0].w,176);
});

test('verse, term frequency and repeat distance are scoped to the chapter',()=>{
  const verse=engine.run({q:{kind:'ayah',rules:triple('s','back','ac')}});
  assert.deepEqual([verse.total,verse.hits,verse.rows[0].s,verse.rows[0].v],[6236,1,18,93]);
  const word=engine.run({q:{...presets.word,form:'الله'}});
  assert.deepEqual(word.rows.map(r=>[r.s,r.p,r.rank]),[[24,24,1],[45,45,3],[66,66,5]]);
  for (const r of word.rows) if(r.between!=null)assert.equal(d.forms[r.end+r.between],d.forms[r.start]);
  assert.equal(engine.run({q:{kind:'letter',rules:[]}}).total,114*28);
  const centered=engine.run({q:presets.surah});
  assert.ok(centered.rows.some(r=>r.s===97));
});

test('generated hypotheses are measurable, replayable, ordered and use actual observations',()=>{
  for(const kind of Object.keys(kinds) as Kind[]) {
    for (const rules of hypotheses(kind)) assert.ok(validQuery({...presets[kind],rules}),JSON.stringify({kind,rules}));
    const batch=engine.batch(series.find(q=>q.kind===kind)!);
    assert.ok(batch.tested>0 && batch.findings.length>0);
    batch.findings.forEach((f,i)=>{
      assert.ok(f.hits>0 && f.total<=batch.rows && f.hits<f.total);
      assert.ok(f.q.rules.every(rule=>check(f.first,rule)));
      if(i>0)assert.ok(compareRate(batch.findings[i-1],f)<=0);
    });
    const a=batch.findings[0];
    const replay=engine.run({q:a.q});
    assert.deepEqual([replay.hits,replay.total,replay.rows[0]],[a.hits,a.total,a.first]);
  }
});
