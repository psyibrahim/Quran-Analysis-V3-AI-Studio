import { displayNumber } from '../../utils/displayNumber';
import { useState } from 'react';
import { BookOpen, Check, GitCompareArrows } from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { locate, type PassageIndex } from '../passages/passageIndex';
import { PassageText, type Reader } from '../passages/PassageText';
import { usePassageIndex } from '../passages/usePassageIndex';
import { counts } from './observations';
import { check, fields, kinds, label, operands, value, type Metric, type Query, type Row } from './model';
import { identity } from './engine';
import { useEngine } from './useEngine';

export const fmt=(x:number)=>displayNumber(x);
export const name=(d:PassageIndex,s:number)=>d.chapters.find(c=>c.number===s)?.name;
function bounds(d:PassageIndex,s:number) {
  const ch=d.chapters.find(c=>c.number===s);
  return [d.verseWords[ch.start],d.verseWords[ch.end]] as const;
}
function absent(d:PassageIndex,s:number) {
  const tally=counts(d,...bounds(d,s));
  return d.alphabet.filter((_,i)=>!tally[i]);
}
export function title(d:PassageIndex,q:Query,row:Row) {
  const a=name(d,row.s);
  if (q.kind==='pair') return a+' و'+name(d,row.s2);
  if (q.kind==='surah') return a;
  if (q.kind==='letter') return a+' · حرف '+d.alphabet[row.code];
  const end=locate(d,'word',row.end-1);
  const tail=row.s!==end.chapter?' إلى '+name(d,end.chapter)+' '+end.number:row.v===end.number?'':' – '+end.number;
  const prefix=q.kind==='gap'?'غياب '+d.alphabet[row.code]+' · ':q.kind==='cover'?name(d,row.src)+' ← ':'';
  return prefix+a+' · '+row.v+tail;
}
export function summary(q:Query,d:PassageIndex,row:Row,unit:string) {
  if (q.kind==='pair') return 'السورتان '+row.s+' و'+row.s2+' · '+row.overlap+' فئة حرفية مشتركة';
  if (q.kind==='surah') return row.vs+' آية · '+fmt(row.sw)+' '+unit+' · '+fmt(row.sl)+' حرفًا';
  if (q.kind==='letter') return 'تكرار الحرف '+row.reps+' · '+row.sl+' حرفًا في السورة';
  if (q.kind==='ayah') return row.aw+' '+unit+' · '+row.al+' حرفًا · '+row.ac+' فئة';
  if (q.kind==='word') return '«'+d.tokens[row.start]+'» · الموضع '+row.p+' من السورة';
  return row.w+' '+unit+' · البداية '+row.i+' في الآية';
}
export function tagline(q:Query,split:boolean) {
  return [kinds[q.kind],q.width && (q.width+(split?' وحدات':' كلمات')),q.inside && 'داخل الآية',
    q.joined && 'مع وصل السور',q.letter && 'حرف '+q.letter,q.form && '«'+q.form+'»',q.chapter && 'السورة '+q.chapter].filter(Boolean).join(' · ');
}
export function numbers(q:Query,row:Row) {
  const entries=q.rules.flatMap(operands).filter((x):x is Metric=>typeof x==='string');
  if (entries.length) return [...new Set(entries)];
  if (q.kind==='cover') return ['need','w','srcK','k'] as Metric[];
  if (q.kind==='gap') return ['w','vs','common'] as Metric[];
  return fields[q.kind].slice(0,3);
}
export function preview(d:PassageIndex,q:Query,r:Row,unit:string) {
  if (q.kind==='cover') return 'غائبات '+name(d,r.src)+'  ·  '+absent(d,r.src).join('  ');
  if (q.kind==='gap') {
    const [low,high]=bounds(d,r.s);
    return [r.start>(q.joined?0:low)?d.tokens[r.start-1]:'بداية النطاق',
      '… '+r.w+' '+unit+' بلا «'+d.alphabet[r.code]+'» …',
      r.end<(q.joined?d.tokens.length:high)?d.tokens[r.end]:'نهاية النطاق'].join('   ');
  }
  if (['letter','surah','pair'].includes(q.kind)) return summary(q,d,r,unit);
  if (q.kind==='word') return d.tokens[r.start];
  const len=r.end-r.start;
  return len<=16?d.tokens.slice(r.start,r.end).join(' '):
    d.tokens.slice(r.start,r.start+6).join(' ')+' … '+d.tokens.slice(r.end-4,r.end).join(' ');
}

interface Props {d:PassageIndex;q:Query;r:Row;split:boolean;open:Reader}
function More({d,q,r,open}:Props) {
  const other=r.s2||r.src;
  const start=locate(d,'word',r.start);
  if (q.kind==='letter') {
    const pos=Array.from({length:r.end-r.start},(_,i)=>r.start+i);
    const found=pos.filter(i=>d.letters.subarray(d.wordLetters[i],d.wordLetters[i+1]).includes(r.code));
    return <p>عدد الكلمات التي تضم حرف «{d.alphabet[r.code]}» هو {found.length}.
      {!!found.length && <> أول كلمة «{d.tokens[found[0]]}» وآخر كلمة «{d.tokens[found.at(-1)]}».</>}</p>;
  }
  if (q.kind==='word') {
    const [a,b]=bounds(d,r.s);
    const list:number[]=[];
    for (let x=a;x<b;x++) if (d.forms[x]===d.forms[r.start]) list.push(x-a+1);
    return <><p>مواضع «{d.forms[r.start]}» بعد التطبيع المعجمي في السورة</p>
      <div className="pw-actions rx-positions">{list.map(p=><button className="pw-icon" key={p} aria-pressed={p===r.p}
        onClick={()=>open(r.s,locate(d,'word',a+p-1).number)}>{p}</button>)}</div></>;
  }
  if (q.kind==='surah') {
    const half=Math.floor(r.sw/2);
    return <p>وسط الكلمات · {d.tokens.slice(r.start+Math.ceil(r.sw/2)-1,r.start+half+1).join(' | ')} ·
      حروف أول {half} وآخر {half} من الكلمات هي {r.before} و{r.after}.</p>;
  }
  if (q.kind==='gap') {
    const left=r.common!=null && counts(d,r.start-1,r.start);
    const right=r.common!=null && counts(d,r.end,r.end+1);
    const shared=r.common!=null?d.alphabet.filter((_,i)=>left[i] && right[i]):[];
    return <p>المقطع من الموضع {r.p} في {name(d,r.s)} إلى الموضع {r.end-bounds(d,locate(d,'word',r.end-1).chapter)[0]} في سورة النهاية.
      {r.common==null?' يقع أحد الطرفين على حدّ البحث.':' الحروف المشتركة بين الكلمتين المحيطتين به · '+(shared.join('، ')||'لا يوجد')+'، والتطابق في الصيغة '+(r.same?'متحقق':'غير متحقق')+'.'}</p>;
  }
  if (other) return <div className="rx-cross">
    {[other,r.s].map(s=><div key={s} className="pw-row"><span>غائبات {name(d,s)} · {absent(d,s).join('، ')||'لا شيء'}</span>
      <button className="pw-link" onClick={()=>open(s,1)}><BookOpen size={16}/>{name(d,s)}</button></div>)}
    {r.src && <p>أقصر مقطع جامع · {r.w} من الكلمات. تبدأ النافذة عند الموضع {r.i} في الآية {r.v}.</p>}
  </div>;
  return <p>الفاصلة الصوتية لآية البداية «{start.pattern||'غير مصنفة'}» · تكرارها {r.rhyme??'—'} · التتابع حتى هذه الآية {r.run??'—'}.</p>;
}

export function Proof(props:Props) {
  const {d,q,r,split,open}=props;
  const tally=counts(d,r.start,r.end);
  const wanted=r.src?absent(d,r.src):[];
  const keys=numbers(q,r);
  const first=locate(d,'word',r.start),last=locate(d,'word',r.end-1);
  return <section className="rx-detail">
    <h3>تحقّق من الحساب</h3>
    {q.rules.map((rule,i)=><div className="rx-math" key={i}>
      {check(r,rule) && <Check size={15}/>}
      <span>{label(rule.a,split)}</span>
      <bdi dir="ltr">{r[rule.a]} {({gt:'>',lt:'<',ne:'≠',multiple:'mod',twice:'= 2 ×',half:'× 2 =',reverse:'←',diff:'= |',sum:'=',eq:'='})[rule.op]} {value(r,rule.b)}
      {rule.op==='diff'?' − '+value(r,rule.c)+'|':rule.op==='sum'?' + '+value(r,rule.c):rule.op==='multiple'?' = 0':''}</bdi>
      {rule.op==='reverse' && <small>عكس الأرقام</small>}
      <span>{label(rule.b,split)}{rule.c!=null && ' و'+label(rule.c,split)}</span>
    </div>)}
    <More {...props}/>
    {(r.i!=null) && <p>من {split?'الوحدة':'الكلمة'} {first.wordInVerse} في الآية {first.number} إلى {last.wordInVerse} في الآية {last.number}.</p>}
    <details><summary>كل المؤشرات المقاسة</summary><div className="rx-grid">
      {fields[q.kind].map(k=><span key={k} data-lit={keys.includes(k)}>{label(k,split)} <b>{r[k]??'—'}</b></span>)}
    </div></details>
    <details open={q.kind==='cover'||q.kind==='gap'||q.kind==='letter'}>
      <summary>توزيع الحروف في {q.kind==='pair'?'السورة الأولى':'الشاهد'} · {tally.filter(n=>!!n).length} من {tally.length}</summary>
      <div className="pw-chips">{d.alphabet.map((c,i)=><span key={i} data-zero={!tally[i]}
        data-wanted={wanted.includes(c)||r.code===i}>{c}<small>{tally[i]}</small></span>)}</div>
    </details>
    <PassageText index={d} first={first} last={last} unit="word" split={split} endings={[]} open={open}/>
  </section>;
}

function Peer({d,q,r,split,peer}:{d:PassageIndex;q:Query;r:Row;split:boolean;peer:string}) {
  const [offset,setOffset]=useState<number>();
  const {page,failed,retry}=useEngine(d,{q,offset,focus:offset==null?identity(r,q):undefined});
  if (failed) return <button onClick={retry}>إعادة الحساب</button>;
  if (!page) return <p role="status">إعادة فحص الشروط…</p>;
  const hit=page.rows[0];
  return <>
    <p><strong>{peer} · {fmt(page.hits)} من {fmt(page.total)}</strong>
      {offset==null && (page.focused>=0?' · يوجد تطابق عند الإحداثيات نفسها.':' · لا توجد مطابقة عند الإحداثيات نفسها.')}</p>
    {hit && <><div className="pw-row"><strong>{page.focused<0 && offset==null?'أول مطابقة أخرى · ':''}{title(d,q,hit)}</strong>
      <div className="pw-actions">
        <button className="pw-link" disabled={!page.offset} onClick={()=>setOffset(page.offset-1)}>السابق</button>
        <small>{page.offset+1} / {page.hits}</small>
        <button className="pw-link" disabled={page.offset+1>=page.hits} onClick={()=>setOffset(page.offset+1)}>التالي</button>
      </div></div>
      <p>{preview(d,q,hit,split?'وحدة':'كلمة')}</p>
      <div className="pw-actions">{numbers(q,hit).map(k=><span key={k}>{label(k,split)} <b>{hit[k]??'—'}</b></span>)}</div></>}
    <small>المقارنة بالموضع العددي في السورة. قد يختلف النص وتقسيم الآيات، فلا يلزم من تساوي الموضع اتحاد الشاهد.</small>
  </>;
}
export function Comparison({q,r,split}:Props) {
  const {activeMushaf,madaniDataset,kufiDataset}=useQuranCorpus();
  const {activeProfile}=useStatisticalStandards();
  const kufi=activeMushaf==='kufi',peer=kufi?'ورش':'حفص';
  const {index,failed,retry}=usePassageIndex((kufi?madaniDataset:kufiDataset).corpus,activeProfile);
  return <section className="rx-detail"><h3 className="pw-actions"><GitCompareArrows size={17}/>نفس السؤال في مصحف {peer}</h3>
    {failed?<button onClick={retry}>إعادة المحاولة</button>:!index?<p role="status">إعداد فهرس {peer}…</p>:
      <div key={identity(r,q)+JSON.stringify(q)}><Peer d={index} q={q} r={r} split={split} peer={peer}/></div>}
  </section>;
}
