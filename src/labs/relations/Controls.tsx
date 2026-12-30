import { useState } from 'react';
import { ArrowLeft, Check, Plus, Search, X } from 'lucide-react';
import type { PassageIndex } from '../passages/passageIndex';
import { createLexicalTokenNormalizer } from '../../utils/lexicalMetrics';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { widths, type Batch } from './engine';
import { eq, fields, isBinary, kinds, label, ops, presets, validQuery, type Kind, type Metric, type Op, type Operand, type Query, type Rule } from './model';

type Props={index:PassageIndex;split:boolean;query:Query;submit:(q:Query)=>void};
const options = Object.keys(kinds) as Kind[];
function NumberField({value,change,title}:{value:number;change:(v:number)=>void;title:string}) {
  return <input aria-label={title} type="text" inputMode="numeric" value={Number.isNaN(value)?'':value} onChange={e=>{
    const raw=e.target.value.replace(/[٠-٩۰-۹]/g,x=>String(x.charCodeAt(0)&15));
    if (/^\d{0,7}$/.test(raw)) change(raw===''?NaN:Number(raw));
  }}/>;
}
export function Editor({index,split,query,submit,draft}:Props & {draft:()=>void}) {
  const [q,set]=useState(query);
  const [term,setTerm]=useState(query.form||'');
  const {activeProfile}=useStatisticalStandards();
  const patch=(x:Partial<Query>)=>set({...q,...x});
  const change=(i:number,update:Partial<Rule>)=>patch({rules:q.rules.map((r,k)=>i===k?{...r,...update}:r)});
  const metrics=fields[q.kind].map(m=><option key={m} value={m}>{label(m,split)}</option>);
  const operand=(i:number,x:Operand,side:'b'|'c')=>{
    const title=(side==='b'?'الطرف الثاني ':'الطرف الثالث ')+(i+1);
    return <><select aria-label={title} value={typeof x==='number'?'constant':x} onChange={e=>change(i,{[side]:e.target.value==='constant'?0:e.target.value})}>
      <option value="constant">عدد ثابت</option>{metrics}</select>
      {typeof x==='number' && <NumberField title={'قيمة '+title} value={x} change={n=>change(i,{[side]:n})}/>}</>;
  };
  const form=q.kind==='word' && term.trim()?createLexicalTokenNormalizer(activeProfile)(term.trim()).clean:undefined;
  const error=!validQuery(q)?'أدخل أعدادًا صحيحة، وطولًا موجبًا للمقطع.'
    :q.kind==='word' && term.trim() && (!form || /\s/.test(term.trim()))?'أدخل لفظًا واحدًا مع لواصقه.'
    :q.rules.some(r=>r.op==='multiple' && r.b===0)?'لا يمكن اختبار المضاعفات بقاسم صفر.':'';
  return <form className="pw-card rx-panel" onChange={draft} onSubmit={e=>{e.preventDefault();if(!error)submit({...q,form});}}>
    <div className="pw-actions rx-target">
      <label>أبحث في<select aria-label="نوع البحث" value={q.kind} onChange={e=>{set(presets[e.target.value]);setTerm('');}}>
        {options.map(k=><option key={k} value={k}>{kinds[k]}</option>)}</select></label>
      {q.kind==='window' && <><label>الطول<NumberField value={q.width} change={width=>patch({width})} title="طول المقطع"/>{split?'وحدة':'كلمة'}</label>
        <label><input type="checkbox" checked={!!q.inside} onChange={e=>patch({inside:e.target.checked})}/>داخل آية واحدة</label></>}
      {q.kind==='word' && <label>اللفظ<input aria-label="اللفظ" type="text" placeholder="كل الألفاظ" value={term} onChange={e=>setTerm(e.target.value)}/></label>}
      {(q.kind==='letter'||q.kind==='gap') && <select aria-label="الحرف" value={q.letter||''} onChange={e=>patch({letter:e.target.value||undefined})}>
        <option value="">كل الحروف</option>{index.alphabet.map(c=><option key={c}>{c}</option>)}</select>}
      {q.kind==='gap' && <label><input type="checkbox" checked={!!q.joined} onChange={e=>patch({joined:e.target.checked})}/>وصل السور</label>}
      <select aria-label="تصفية السورة" value={q.chapter||0} onChange={e=>patch({chapter:Number(e.target.value)||undefined})}>
        <option value="0">{q.kind==='cover'?'كل السور الناقصة':q.kind==='gap'?'كل سور البداية':'كل السور'}</option>
        {index.chapters.map(c=><option key={c.number} value={c.number}>{c.number} · {c.name}</option>)}</select>
    </div>
    {q.rules.map((r,i)=><div className="pw-actions rx-condition" key={i}>
      <b>{i+1}</b>
      <select aria-label={'المؤشر '+(i+1)} value={r.a} onChange={e=>change(i,{a:e.target.value as Metric})}>{metrics}</select>
      <select aria-label={'العلاقة '+(i+1)} value={r.op} onChange={e=>{
        const op=e.target.value as Op;
        change(i,{op,c:isBinary(op)?r.c??fields[q.kind][2]:undefined});
      }}>{Object.entries(ops).map(([op,name])=><option key={op} value={op}>{name}</option>)}</select>
      {operand(i,r.b,'b')}{isBinary(r.op) && <>و{operand(i,r.c,'c')}</>}
      <button type="button" className="pw-icon" aria-label={'حذف الشرط '+(i+1)} onClick={()=>{draft();patch({rules:q.rules.filter((_,k)=>k!==i)});}}><X size={15}/></button>
    </div>)}
    <div className="pw-row">
      <button className="pw-link" type="button" onClick={()=>{
        draft();
        const prev=q.rules.at(-1)?.b;
        const a=typeof prev==='string'?prev:fields[q.kind][0];
        patch({rules:[...q.rules,eq(a,fields[q.kind].find(x=>x!==a && !q.rules.some(r=>r.a===x))??0)]});
      }}><Plus size={16}/>إضافة شرط</button>
      <small>{error || (q.rules.length?'تُطبّق الشروط معًا.':'سيُعرض كل ما في النطاق.')}</small>
      <button className="rx-action" disabled={!!error}><Search size={17}/>اكتشف</button>
    </div>
  </form>;
}
export const examples: {title:string;q:Query}[] = [
  {title:'ثلاثية الكهف',q:presets.window},
  {title:'غائبات الفاتحة',q:{kind:'cover',rules:[],chapter:1}},
  {title:'تكامل السور',q:presets.pair},
  {title:'فجوة القاف',q:{kind:'gap',rules:[],letter:'ق'}},
  {title:'تساوي المنتصفين',q:presets.surah},
  {title:'موضع لفظ الله',q:{...presets.word,form:'الله'}},
];
function SeedPicker({index:d,submit,split}:Omit<Props,'query'>) {
  const [s,setS]=useState(0);
  const [v,setV]=useState(0);
  const [first,setFirst]=useState(0);
  const [size,setSize]=useState(4);
  const [passage,setPassage]=useState(false);
  const ch=d.chapters[s], verse=ch.start+v, start=d.verseWords[verse], end=d.verseWords[verse+1];
  const valid=size>0 && start+first+size<=d.verseWords[ch.end];
  return <form className="rx-seed" onSubmit={e=>{
    e.preventDefault();
    if(passage && valid) submit({kind:'window',width:size,chapter:ch.number,rules:[eq('p',start+first-d.verseWords[ch.start]+1)]});
    else if(!passage) submit({kind:'ayah',chapter:ch.number,rules:[eq('v',d.verses[verse].number)]});
  }}>
    <div className="pw-actions">
      <select aria-label="نوع الشاهد" value={passage?'window':'ayah'} onChange={e=>setPassage(e.target.value==='window')}>
        <option value="ayah">آية كاملة</option><option value="window">مقطع كلمات</option></select>
      <select aria-label="سورة الشاهد" value={s} onChange={e=>{setS(Number(e.target.value));setV(0);setFirst(0);}}>
        {d.chapters.map((c,i)=><option value={i} key={i}>{c.number} · {c.name}</option>)}</select>
      <label>الآية<select aria-label="آية الشاهد" value={v} onChange={e=>{setV(Number(e.target.value));setFirst(0);}}>
        {d.verses.slice(ch.start,ch.end).map((a,i)=><option key={i} value={i}>{a.number}</option>)}</select></label>
      {passage && <><select aria-label="بداية الشاهد" value={first} onChange={e=>setFirst(Number(e.target.value))}>
        {d.tokens.slice(start,end).map((word,i)=><option key={i} value={i}>{i+1} · {word}</option>)}</select>
        <label>الطول<NumberField title="طول الشاهد" value={size} change={setSize}/>{split?'وحدة':'كلمة'}</label></>}
      <button className="rx-action" disabled={passage && !valid}>استخرج العلاقات</button>
    </div>
    <p>{passage && !valid?'اختر طولًا موجبًا لا يتجاوز نهاية السورة.':
      d.tokens.slice(passage?start+first:start,passage?start+first+size:end).join(' ')}</p>
  </form>;
}
export function Analogues({query:q,submit,split,batches,index}:Props & {batches:Batch[]}) {
  const [custom,toggle]=useState(false);
  const patch=(x:Partial<Query>)=>submit({...q,...x});
  const [width,setWidth]=useState(q.width||4);
  const restricted=q.chapter||q.letter||q.form;
  const unbind=()=>patch({chapter:undefined,form:undefined,letter:undefined});
  return <div className="pw-card rx-panel">
    <div className="pw-actions rx-examples"><strong>ابدأ من مثال</strong>
      {examples.map(e=><button className="rx-btn" key={e.title} onClick={()=>submit(e.q)}>{e.title}</button>)}
      <button className="rx-btn" aria-expanded={custom} onClick={()=>toggle(!custom)}>شاهد أختاره</button>
    </div>
    {custom && <SeedPicker index={index} submit={submit} split={split}/>}
    <div className="pw-actions rx-options">
      {q.kind==='window' && <>
        <span>غيّر طول المقطع</span>
        {widths.map(n=>{
          const f=!restricted && !q.inside && batches.flatMap(b=>b.findings).find(f=>f.q.width===n && JSON.stringify(f.q.rules)===JSON.stringify(q.rules));
          return <button className="rx-btn" key={n} aria-pressed={q.width===n} onClick={()=>patch({width:n})}>
            {n}{f && <small>({f.hits})</small>}</button>;
        })}
        <form className="pw-actions" onSubmit={e=>{e.preventDefault();if(width>0)patch({width});}}>
          <NumberField title="طول آخر" value={width} change={setWidth}/><button className="pw-icon" disabled={!(width>0)} aria-label="تطبيق الطول"><Check size={16}/></button>
        </form>
        <small>بين قوسين عدد المطابقات المحسوبة إن توفّرت · {split?'وحدات':'كلمات'}</small>
      </>}
      {q.kind==='cover' && <>
        <select aria-label="السورة الناقصة" value={q.chapter||''} onChange={e=>patch({chapter:Number(e.target.value)||undefined})}>
          <option value="">كل السور الناقصة</option>
          {index.chapters.map(c=><option key={c.number} value={c.number}>{c.number} · {c.name}</option>)}</select>
        <button className="rx-btn" onClick={()=>submit({kind:'cover',rules:[]})}>قارن أقصر المقاطع لكل السور</button>
        <button className="rx-btn" onClick={()=>submit(presets.cover)}>تساوي التنوع الحرفي</button>
        <button className="rx-btn" onClick={()=>submit(presets.pair)}>سورتان تكمل إحداهما الأخرى</button>
      </>}
      {q.kind==='gap' && <>
        <button className="rx-btn" onClick={()=>submit({kind:'gap',rules:[],joined:q.joined})}>قارن كل الحروف</button>
        <button className="rx-btn" onClick={()=>submit({...presets.gap,joined:q.joined})}>الطول يساوي عدد الآيات</button>
        <button className="rx-btn" onClick={()=>submit({kind:'gap',joined:q.joined,rules:[{a:'common',op:'gt',b:2}]})}>3 حروف مشتركة فأكثر بين الحدّين</button>
        <label><input type="checkbox" checked={!!q.joined} onChange={e=>patch({joined:e.target.checked})}/>وصل السور</label>
      </>}
      {restricted && <button className="rx-action" onClick={unbind}><ArrowLeft size={16}/>عمّم على {q.form?'كل الألفاظ':q.letter?'كل الحروف':'كل السور'}</button>}
      {q.rules.length>1 && <button className="rx-btn" onClick={()=>patch({rules:q.rules.slice(0,-1)})}>جرّب دون الشرط الأخير</button>}
      {!restricted && q.kind!=='gap' && q.kind!=='cover' && q.kind!=='window' && <small>كل المواضع التي تحقق النمط مع تغيّر الأعداد. عدّل الشروط لتوسيع البحث.</small>}
    </div>
  </div>;
}
