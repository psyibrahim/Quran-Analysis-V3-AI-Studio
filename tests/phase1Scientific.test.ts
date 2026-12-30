import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createQuranLocation } from '../src/utils/mutashabihatEngine';
import { getHizbForVerse } from '../src/data/quranHizbBoundaries';
import baseline from '../docs/audits/phase-1/baseline.json';

const data = baseline.corpora.map(({summary},i)=>{
 const file=(name:string)=>'src/data/'+(i?'madani/':'')+name+(i?'_madani':name==='quranCorpus'?'':'_fatihah')+'.json';
 const get=(name:string)=>JSON.parse(readFileSync(file(name),'utf8'));
 return {id:summary.id,source:file('quranCorpus'),corpus:get('quranCorpus'),surahs:get('surahs'),letters:get('letterStats'),stored:get('similarityMatrix'),macro:get('macroStats')};
});
test('P1-01 original bytes, ordered verse identities and annotation audit',()=>{
 for (const [i,{corpus,source}] of data.entries()){
  const sha=(v:any)=>createHash('sha256').update(v).digest('hex');
  const ref=baseline.corpora[i];
  assert.equal(sha(readFileSync(source)),ref.summary.sha256);
  const seq=[], conflicts=[],falls=[];
  let previous=0;
  for(const s of corpus)for(const a of s.ayahs){
   seq.push([s.number,a.numberInSurah,a.numberInQuran,a.textUthmani,a.textSimple]);
   assert.ok(Number.isInteger(a.juz)&&a.juz>=1&&a.juz<=30);
   if(a.juz<previous)falls.push(a.numberInQuran);
   previous=a.juz;
   if(a.juz!==Math.ceil(getHizbForVerse(s.number,a.numberInSurah,a.numberInHafs)/2))conflicts.push(a.numberInQuran);
  }
  assert.equal(sha(JSON.stringify(seq)),ref.summary.hashes.sequence);
  assert.deepEqual(conflicts,ref.differences.map(x=>x.global));
  assert.deepEqual(falls,ref.regressions.map(x=>x.global));
 }
});
test('P1-01 never infer missing or contested juz from a local Hafs number',()=>{
 const w=data[1].corpus;
 assert.equal(createQuranLocation(w,5,121,undefined,false)?.juz,null);
 const first=structuredClone(w[0]);
 for(const invalid of [undefined,0,31,2.2]){
  first.ayahs[0].juz=invalid;
  assert.equal(createQuranLocation([first],1,1,undefined,false)?.juz,null);
 }
 assert.equal(createQuranLocation(w,1,1,undefined,false)?.juz,1);
});

import { getEffectiveSimilarityMatrix as getMatrix, clearSimilarityMatrixCache as clearMatrix, getEffectiveSurahsAndStats as getStats, clearStandardsIntegrationCache as clearStats, buildMacroStatsFromSurahs as macro } from '../src/utils/statisticalStandardsIntegration';
import { BASELINE_STANDARD_PROFILE as B, INDEPENDENT_HAMZA_PROFILE as H, getTerminalCategories, tokenizeOriginalQuranWords, tokenizeStatisticalUnitsDetailed, analyzeTextWithStandard } from '../src/utils/statisticalStandardsEngine';
import { getClosestSurahsByCriterion as nearest, normalizeSimilarityValue } from '../src/utils/similarityMetrics';
import { computeSimilarityMatrix as workerEngine } from '../src/utils/similarityMatrixEngine';

function close(x:number,y:number,tol=1e-12){assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,x+' vs '+y)}
function reference(a:any,b:any){
 const symbols=Object.keys(a.letters.plainCounts).sort();
 const vector=(s:any)=>symbols.map(k=>s.letters.plainCounts[k]);
 const u=vector(a),v=vector(b);
 return u.reduce((acc,x,k)=>acc+x*v[k],0)/Math.hypot(...u)/Math.hypot(...v);
}
test('P1-02 every pair vs independent counts, saved data, dynamic and worker engine',()=>{
 for(const {id,surahs,stored} of data){
  clearMatrix();
  const dyn=getMatrix(surahs,[],B,id), computed=workerEngine('letters',surahs,undefined,undefined,B,id);
  let pairs=0;
  for(let i=0;i<114;i++){
   const result=nearest(surahs[i],surahs,'letters',{similarityMatrix:stored,limit:113});
   assert.deepEqual(result.map(r=>r.surah.number),surahs.filter((s:any)=>s!==surahs[i]).sort((a:any,b:any)=>reference(surahs[i],b)-reference(surahs[i],a)).map((s:any)=>s.number));
   for(let j=i;j<114;j++){
    if(j>i)pairs++;
    for(const m of [stored,computed,dyn]){
     assert.equal(m[i][j],m[j][i]);
     close(m[i][j],reference(surahs[i],surahs[j]));
     if(i===j)assert.equal(m[i][j],1);
    }
   }
  }
  assert.equal(pairs,6441);
 }
});
test('P1-02 precision and units, true ties, zero vectors and noncanonical order',()=>{
 const [a,b,c]=[6,8,2].map(n=>data[0].surahs[n-1]);
 const set=[b,c,a];
 clearMatrix();
 const m=getMatrix(set,[],B);
 assert.equal(nearest(a,set,'letters',{similarityMatrix:m})[0].surah.number,8);
 assert.equal(normalizeSimilarityValue(.8,'phonetics').percentage,.8);
 const zero={...b,letters:{plainCounts:{ا:0}}};
 for (const raw of [undefined, null, NaN, Infinity, -1]) assert.equal(normalizeSimilarityValue(raw,'letters',true).isValid,false);
 assert.equal(normalizeSimilarityValue(workerEngine('letters',[zero])[0][0],'letters',true).isValid,false);
 const tied=[b,{...b,number:3},a];
 assert.deepEqual(nearest(a,tied,'letters',{limit:1}).map(x=>x.surah.number),[3,8]);
});

test('P1-02 worker handler returns the same precision and request identity',async()=>{
 const scope:any=globalThis; const prior=scope.self;
 let response:any;
 try {
  scope.self={postMessage:(r:any)=>{response=r}};
  await import('../src/workers/similarityWorker');
  for(const {id,surahs,stored} of data){
   scope.self.onmessage({data:{type:'COMPUTE_MATRIX',criterion:'letters',surahs,profile:B,corpusId:id,requestId:id}});
   assert.equal(response.requestId,id);
   assert.deepEqual(response.matrix,stored);
  }
 } finally {scope.self=prior}
});

test('P1-03 population statistics for every chapter, separate historical sample field',()=>{
 for(const [i,d] of data.entries()){
  clearStats();
  const result=getStats(d.corpus,d.surahs,d.letters,B,d.id,d.macro);
  for(const [j,s] of result.surahs.entries()){
   const row=baseline.corpora[i].rows[j];
   assert.equal(s.verseLengthStdDev,row.sampleStored);
   for(const [k,key] of ['words','chars'].entries()){
    const x=row.lengths.map(a=>a[k]);
    const expected=Math.sqrt(x.reduce((a,b)=>a+b*b,0)/x.length-(x.reduce((a,b)=>a+b,0)/x.length)**2);
    close(s.verseLengthStats?.[key]?.populationSD,expected);
   }
  }
 }
});

import { analyzeSurahVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';
import { describe as summary } from '../src/utils/descriptiveStats';
test('P1-03 sample, population, median, CV and unavailable cases',()=>{
 const heat = analyzeSurahVerseHeatmap(['ا','ا ب','ا ب'].map((textUthmani,i)=>({textUthmani,textSimple:textUthmani,numberInSurah:i+1,numberInQuran:i+1,juz:1,page:1})));
 assert.ok(Math.abs(heat.avgVal! - 5/3)<1e-12);
 assert.ok(Math.abs(heat.stdDev! - Math.sqrt(2)/3)<1e-12);
 assert.equal(analyzeSurahVerseHeatmap([]).stdDev,null);
 const x=Object.freeze([2,4,4,4,5,5,7,9]),s=summary(x)!;
 close(s.mean,5); close(s.median,4.5); close(s.populationVariance,4);
 close(s.populationSD,2); close(s.sampleVariance!,32/7); close(s.sampleSD!,Math.sqrt(32/7)); close(s.cv!,40);
 assert.deepEqual(summary([...x].reverse()),s);
 assert.equal(summary([]),null);assert.equal(summary([NaN]),null);
 assert.equal(summary([1])?.sampleSD,null);assert.equal(summary([4,4])?.populationSD,0);
 assert.equal(summary([-2,2])?.cv,null); close(summary([1e13,1e13+2])!.populationSD,1);
});

import { analyzeSurahLexiconAdvanced } from '../src/utils/lexicalMetrics';
import { cleanQuranicWord } from '../src/utils/arabic';
const profileFor = (tokenizationStrategy:any)=>({...B,id:'custom-'+tokenizationStrategy,wordRules:{...B.wordRules,tokenizationStrategy}});
test('P1-04 both inclusion policies use matched type and token populations',()=>{
 for (const d of data) {
  for(const mode of ['whitespace','waw_conjunction','morphological_clitics']){
   const p=profileFor(mode);
   clearStats();
   const result=getStats(d.corpus,d.surahs,d.letters,p,d.id);
   for(const [i,s] of result.surahs.entries()){
    const verseUnits=d.corpus[i].ayahs.map((a:any)=>tokenizeStatisticalUnitsDetailed(a.textUthmani,p));
    const vals=verseUnits.map((u:any[])=>u.length);
    const mean=vals.reduce((x:number,y:number)=>x+y,0)/vals.length;
    close(s.verseLengthStats!.analyticalUnits!.populationSD,Math.hypot(...vals.map((x:number)=>x-mean))/Math.sqrt(vals.length));
    const tokens=verseUnits.flat();
    const accepted=tokens.filter((x:any)=>mode!=='morphological_clitics'||!x.isDetachedPrefix).map((x:any)=>cleanQuranicWord(x.text)).filter(Boolean);
    if(mode!=='whitespace'){
     assert.equal(s.acceptedAnalyticalUnits,accepted.length);
     assert.equal(s.uniqueAnalyticalUnitsCount,new Set(accepted).size);
     close(s.analyticalVocabularyDiversity!,new Set(accepted).size/accepted.length*100);
    }
    assert.equal(s.totalAnalyticalUnits,tokens.length);
    if(i===109 && mode==='morphological_clitics'){
     assert.deepEqual([s.totalWords,tokens.length,new Set(tokens.map((a:any)=>cleanQuranicWord(a.text))).size,accepted.length,new Set(accepted).size],[19,20,19,19,18]);
     close(s.analyticalVocabularyDiversity!,18/19*100);
    }
   }
  }
 }
});

test('P1-04 all standard filter combinations preserve frequency, hapax and support',()=>{
 for(const d of data)for(const mode of ['whitespace','waw_conjunction','morphological_clitics']){
  for(let mask=0;mask<16;mask++){
   const p=profileFor(mode);
   p.wordRules.normalizeAlifsInLexical=!!(mask&1);
   p.wordRules.normalizeTaaMarbutaToHaaInLexical=!!(mask&2);
   p.wordRules.lemmatizationEnabled=true;
   for(const s of d.corpus){
    const result=analyzeSurahLexiconAdvanced(s,!!(mask&4),!!(mask&8),d.id,p);
    const counts=Object.values(result.rawWordCounts!);
    const n=counts.reduce((a,b)=>a+b,0),v=counts.length;
    assert.equal(result.totalTokens,n);assert.equal(result.uniqueTypes,v);assert.ok(v<=n);
    assert.equal(result.hapaxCount,counts.filter(c=>c===1).length);
    if(n){
     close(result.ttr,v/n*100);close(result.guiraudIndex,v/Math.sqrt(n));
     assert.ok(result.ttr>=0&&result.ttr<=100);
     assert.equal(result.hapaxCount,counts.filter(c=>c===1).length);
    } else assert.equal(result.ttr,null);
   }
  }
 }
});

test('P1-05 verse-weighted and equal-surah estimates, including unequal and empty groups',()=>{
 for(const d of data){
  const grouped=macro(d.surahs,B);
  for(const key of ['meccan','medinan'] as const){
   const indices=baseline.corpora[data.indexOf(d)].rows.filter(r=>r.meccan===(key==='meccan'));
   const verses=indices.flatMap(r=>r.lengths);
   for(const m of [grouped,macro([...d.surahs].reverse(),B),d.macro]){
    const g=m[key];
    close(g.overallAyahWords,verses.reduce((n,a)=>n+a[0],0)/verses.length);
    close(g.overallAyahChars,verses.reduce((n,a)=>n+a[1],0)/verses.length);
    close(g.avgAyahLengthWords,indices.reduce((n,r)=>n+r.words/r.verses,0)/indices.length);
    close(g.avgVocabDiversity,indices.reduce((n,r)=>n+r.types/r.words*100,0)/indices.length);
    close(Object.values(g.letterPercentages as Record<string,number>).reduce((x,y)=>x+y,0),100);
   }
  }
 }
 const fake=[{...data[0].surahs[0],totalWords:100,totalAyahs:1},{...data[0].surahs[1],isMeccan:true,totalWords:100,totalAyahs:100}];
 const groups=macro(fake,B);
 close(groups.meccan.overallAyahWords!,200/101);close(groups.meccan.avgAyahLengthWords,50.5);
 assert.equal(groups.medinan.overallAyahWords,null);
});

test('P1-06 cache identity: subset, warm, reverse, ordering, profile mutation, reading and corpus',()=>{
 const d=data[0],two=d.surahs.slice(0,2);
 for(const groups of [[two,d.surahs],[d.surahs,two],[two,d.surahs.slice(3,5)],[two,[...two].reverse()]]){
  clearMatrix();
  for(const g of groups){
   const m=getMatrix(g,[],H);
   assert.equal(m.length,g.length);close(m[0][1],reference(g[0],g[1]));
   assert.deepEqual(getMatrix(g,[],H),m);
  }
 }
 const copy=structuredClone(two);
 const before=getMatrix(copy,[],H)[0][1];copy[0].letters.plainCounts['ا']++;
 const after=getMatrix(copy,[],H)[0][1];assert.notEqual(before,after);
 clearMatrix();close(getMatrix(copy,[],H)[0][1],after);
 for(const x of [d,data[1],d]){
  clearStats();
  const original=getStats(x.corpus,x.surahs,x.letters,B,x.id,x.macro);
  assert.equal(original.isDynamic,false);
  const wrong=structuredClone(x.letters);wrong.globalStats['ب'].totalOccurrences++;
  assert.equal(getStats(x.corpus,x.surahs,wrong,B,x.id).letterStats.globalStats['ب'].totalOccurrences,x.letters.globalStats['ب'].totalOccurrences);
  const fake=structuredClone(x.stored);fake[0][1]=fake[1][0]=.01;
  close(getMatrix(x.surahs,fake,B,x.id)[0][1],reference(x.surahs[0],x.surahs[1]));
  const corpus=structuredClone(x.corpus.slice(0,2)), rows=x.surahs.slice(0,2);
  const p=structuredClone(B);
  const run=()=>getStats(corpus,rows,x.letters,p,x.id);
  const a=run().surahs[0].totalChars;
  corpus[0].ayahs[0].textUthmani+=' ب';
  assert.equal(run().surahs[0].totalChars,a+1);
  const counts=run().surahs[0].letters.plainCounts;
  const sum=counts['ا']+counts['ب'];
  p.mappingRules['ب']={...p.mappingRules['ب'],targetCategoryId:'alif'};
  assert.equal(run().surahs[0].letters.plainCounts['ا'],sum);
  clearStats();assert.equal(run().surahs[0].letters.plainCounts['ا'],sum);
  assert.equal(getStats(x.corpus,x.surahs,x.letters,B,x.id).isDynamic,false);
 }
});

import { calculateVocabularySimilarity } from '../src/utils/similarityMetrics';
test('P1-04 empty lexical vectors have no diversity or valid self-comparison',()=>{
 const [a,b]=data[0].surahs;
 const empty={...a,wordFrequencies:{}};
 const ok={...b,wordFrequencies:{x:3,y:1}};
 const result=calculateVocabularySimilarity(empty,ok);
 assert.equal(result.isValid,false);
 assert.equal(result.rawTtr1,null);
 assert.equal(result.guiraud1,null);
 assert.equal(result.rawTtr2,50);
 assert.equal(result.guiraud2,1);
 for (const criterion of ['vocabulary','composite'] as const){
   const m=workerEngine(criterion,[empty,ok]);
   assert.deepEqual(m,[[-1,-1],[-1,100]]);
 }
 const disjoint=calculateVocabularySimilarity({...a,wordFrequencies:{z:1}},ok);
 assert.equal(disjoint.isValid,true);
 assert.equal(disjoint.similarity,0);
});

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { useSimilarityMatrix } from '../src/hooks/useSimilarityMatrix';

test('P1-06 React drops reversed worker replies across readings, profiles and a warm hit',async()=>{
 // No output nodes are mounted. React only needs an event target and a document for this hook.
 const g:any=globalThis;
 const original=['window','document','Worker','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,Object.getOwnPropertyDescriptor(g,k)] as const);
 const doc:any={nodeType:9,addEventListener(){},removeEventListener(){},activeElement:null};
 const container:any={nodeType:1,tagName:'DIV',ownerDocument:doc,addEventListener(){},removeEventListener(){}};
 const pending:any[]=[];
 class DelayedWorker {
   onmessage:any;
   postMessage(req:any) {
     const handler=this.onmessage;
     pending.push((matrix:number[][],requestId=req.requestId)=>handler({data:{
       type:'MATRIX_COMPUTED',requestId,criterion:req.criterion,matrix
     }}));
   }
   terminate(){}
 }
 const win={document:doc,HTMLIFrameElement:class {},location:{protocol:'http:'}};
 doc.defaultView=win;
 Object.assign(g,{window:win,document:doc,Worker:DelayedWorker,IS_REACT_ACT_ENVIRONMENT:true});
 let root:ReturnType<typeof createRoot>|undefined;
 try {
   root=createRoot(container);
   let latest:any;
   const base=[[1]];
   const rows=data.map(x=>x.surahs.slice(0,1));
   function Probe({i,profile}:any){
     latest=useSimilarityMatrix({criterion:'cadence',surahs:rows[i],mushafType:data[i].id,
       baseLettersMatrix:base,profile,profileHash:'unchanged'});
     return null;
   }
   const render=async(i:number,profile:any)=>act(async()=>{root!.render(createElement(Probe,{i,profile}))});
   await render(0,B);
   await render(1,B);
   await render(1,{...B,mappingRules:H.mappingRules});
   assert.equal(pending.length,3);
   await act(async()=>{pending[2]([[88]],'stale')});
   assert.equal(latest.matrix,null);
   await act(async()=>{pending[2]([[100]]);pending[1]([[55]]);pending[0]([[22]])});
   assert.deepEqual(latest.matrix,[[100]]);
   await render(0,B);
   assert.equal(latest.matrix,null);
   await render(1,{...B,mappingRules:H.mappingRules});
   await act(async()=>{pending[3]([[44]])});
   assert.equal(pending.length,4);
   assert.deepEqual(latest.matrix,[[100]]);
   assert.equal(latest.isCalculating,false);
 } finally {
   await act(async()=>root?.unmount());
   for(const [k,desc] of original) if(desc) Object.defineProperty(g,k,desc); else delete g[k];
 }
});
