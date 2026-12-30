import { labName } from '../../data/labCatalog';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bookmark, BookmarkCheck, BookOpen, CheckCheck, ChevronLeft, ChevronRight,
  CircleHelp, GitCompareArrows, ListFilter, LoaderCircle, Network, NotebookPen, ScanSearch,
  SearchCheck, Shuffle, SlidersHorizontal, Sparkles,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { useToolGuide } from '../../context/ToolGuideContext';
import { isAnalyticalSplitActive } from '../../utils/statisticalStandardsEngine';
import { usePassageIndex } from '../passages/usePassageIndex';
import type { PassageIndex } from '../passages/passageIndex';
import type { Reader } from '../passages/PassageText';
import { condition, describe, kinds, label, presets, type Finding, type Query, type Row } from './model';
import { compareRate, hypotheses, identity, series, widths, type Request } from './engine';
import { useEngine } from './useEngine';
import { Analogues, Editor } from './Controls';
import { Catalogue, Lengths, loadNotes, Matches, Notebook, storage, type Note } from './Lists';
import { Comparison, fmt, numbers, preview, Proof, tagline, title } from './Evidence';
import '../passages/passages.css';
import './relations.css';

type Mode='surprise'|'edit'|'similar';
const tabs = [
  ['surprise','فاجئني',Sparkles],['edit','ابحث عن علاقة',Network],['similar','ابحث عن نظائر',ScanSearch],
] as const;
type Props={onOpenInReader:Reader;seed?:Query};
function initialQuestion(q:Query):Request {
  // Open the most diverse witness for the window example, retaining every match.
  return q.kind==='window'?{q,order:'k',descending:true}:{q};
}
export function RelationsLab(props:Props) {
  const {corpus,activeMushaf}=useQuranCorpus();
  const {activeProfile}=useStatisticalStandards();
  const {index,failed,retry}=usePassageIndex(corpus,activeProfile);
  return <section className="pw rx" dir="rtl" aria-label={labName('relations')}>
    {!index ? <div className="pw-card pw-empty" role="status">{failed?<button onClick={retry}>تعذر إعداد الفهرس. إعادة المحاولة</button>:
      <><LoaderCircle className="animate-spin" size={20}/>إعداد فهرس العلاقات للمصحف المختار…</>}</div>:
      <div key={activeMushaf+activeProfile.hash}><Workspace {...props} d={index}/></div>}
  </section>;
}

function Alternatives({q,r,choose,split}:{q:Query;r:Row;choose:(q:Query)=>void;split:boolean}) {
  const options=hypotheses(q.kind)
    .filter(rules=>JSON.stringify(rules)!==JSON.stringify(q.rules) && condition(rules)(r))
    .sort((a,b)=>b.length-a.length);
  const custom=q.chapter && q.rules.length===1 && ['v','p'].includes(q.rules[0].a);
  if(!options.length)return <small className="rx-alts">لم نجد علاقة إضافية ضمن الاختبارات التلقائية لهذا الشاهد. جرّب «استكشف» لتحديد شروط أخرى.</small>;
  return <details className="rx-alts" open={!!custom}>
    <summary>علاقات تحققت في هذا الشاهد ({options.length})</summary>
    <small>اختر علاقة لإعادة البحث عنها في كل المواضع.</small>
    {options.map((rules,i)=><button className="pw-row" key={i} onClick={()=>choose({...q,chapter:undefined,letter:undefined,form:undefined,rules})}>
      {describe({...q,rules},split)}<ChevronLeft size={15}/></button>)}
  </details>;
}

function Workspace({d,onOpenInReader:open,seed}:Props & {d:PassageIndex}) {
  const {activeMushaf}=useQuranCorpus();
  const {activeProfile}=useStatisticalStandards();
  const {openGuide}=useToolGuide();
  const split=isAnalyticalSplitActive(activeProfile);
  const unit=split?'وحدة':'كلمة';
  const reading=activeMushaf==='kufi'?'حفص':'ورش';
  const peer=activeMushaf==='kufi'?'ورش':'حفص';
  const [mode,setMode]=useState<Mode>(seed?'similar':'surprise');
  const [request,setRequest]=useState<Request>(initialQuestion(seed||presets.ayah));
  const [editor,setEditor]=useState<Query>(presets.ayah);
  const [isDraft,setDraft]=useState(false);
  const [pick,setPick]=useState(0);
  const [history,setHistory]=useState<Finding[]>([]);
  const [filter,setFilter]=useState('');
  const [autoOffset,setAutoOffset]=useState(0);
  const [book,setBook]=useState(false);
  const [notes,setNotes]=useState(loadNotes);
  const [message,say]=useState('');
  const [detail,reveal]=useState<'verify'|'compare'>();
  const top=useRef<HTMLDivElement>(null);
  const main=useRef<HTMLDivElement>(null);
  const auto=mode==='surprise';
  const [autoRequest,setAutoRequest]=useState<Request>();
  const {batches,page,failed,retry}=useEngine(d,auto?autoRequest:request,true);
  const items=useMemo(()=>batches.flatMap(b=>b.findings).filter(f=>!filter||filter===f.q.kind).sort(compareRate),[batches,filter]);
  const first=batches[0]?.findings.find(f=>f.hits===1 && f.first.s>2 && f.q.rules.length>1);
  const selected=history.at(-1) || (!filter && first) || items[0];
  const pending=auto && autoOffset>0;
  const extra=page?.rows[0];
  const q=auto?selected?.q:request.q;
  const hits=auto?selected?.hits:page?.hits, total=auto?selected?.total:page?.total;
  const r=auto?(pending?extra:selected?.first):page?.rows[pick];
  const pos=auto?autoOffset:(page?.offset??0)+pick;
  const tested=batches.reduce((n,b)=>n+b.tested,0);
  const completed=batches.length===series.length;
  const scanInfo=fmt(tested)+' اختبارًا · '+fmt(batches.reduce((n,b)=>n+b.rows,0))+' حالة';
  const intro=q && describe(q,split);
  const signature=r && identity(r,q);
  const noteId=JSON.stringify([reading,activeProfile.hash,q,signature]);
  const saved=notes.some(n=>n.id===noteId);
  const metrics=r?numbers(q,r):[];
  const snippet=r?preview(d,q,r,unit):'';

  function reset() {setDraft(false);setAutoRequest(undefined);setPick(0);setBook(false);reveal(undefined);say('');setAutoOffset(0);}
  function scroll(node:HTMLDivElement) {
    if (node && node.getBoundingClientRect().top<0) node.scrollIntoView({block:'start'});
  }
  function apply(req:Request,m:Mode=mode) {
    reset();setMode(m);setRequest(req);
    if(m==='edit')setEditor(req.q);
  }
  function change(m:Mode) {
    reset();setMode(m);
    if(m==='edit')setRequest({q:editor});
    if(m==='similar')setRequest(initialQuestion(seed||presets.window));
    scroll(top.current);
  }
  function choose(f:Finding) {
    if(!f)return;
    reset();
    setHistory(h=>[...(h.length?h:selected?[selected]:[]),f]);
    scroll(main.current);
  }
  function surprise() {
    const seen=new Set(history.concat(selected?[selected]:[]));
    const pool=items.filter(f=>!seen.has(f));
    const fresh=pool.length?pool:items.filter(f=>f!==selected);
    const groups=[...new Set(fresh.map(f=>f.q.kind))];
    const choices=groups.length>1?groups.filter(k=>k!==selected?.q.kind):groups;
    const kind=choices[Math.floor(Math.random()*choices.length)];
    const rare=fresh.filter(f=>f.q.kind===kind);
    const n=Math.min(rare.length,Math.max(5,Math.ceil(rare.length/3)));
    choose(rare[Math.floor(Math.random()*n)]);
  }
  function navigate(n:number) {
    if (n<0 || n>=hits)return;
    reveal(undefined);say('');
    if(auto){setAutoOffset(n);setAutoRequest(n?{q,offset:n}:undefined);}
    else if(n>=page.offset && n<page.offset+page.rows.length)setPick(n-page.offset);
    else setRequestAndReset(n);
  }
  function setRequestAndReset(offset:number) {apply({...request,offset,focus:undefined});}
  function persist(list:Note[],text:string) {
    try {localStorage.setItem(storage,JSON.stringify(list));setNotes(list);say(text);}
    catch {say('تعذر الحفظ المحلي. لم تتغير محتويات الدفتر.');}
  }
  function save() {
    if(saved){setBook(true);scroll(top.current);return;}
    const values=metrics.map(m=>label(m,split)+' '+(r[m]??'—')).join(' · ');
    persist([{id:noteId,q,focus:signature,reading,profile:activeProfile.name,hash:activeProfile.hash,
      reference:title(d,q,r),excerpt:snippet,values,result:hits+' من '+total,date:new Date().toLocaleDateString('ar-EG-u-nu-latn')},...notes],
      'حُفظ الشاهد مع شروطه في دفتر الاكتشافات.');
  }
  const props={d,q,r,split,open};
  return <>
    <header className="pw-row pw-title">
      <div className="pw-actions"><span className="pw-logo"><Network size={25}/></span>
        <div><h1>{labName('relations')}</h1>
          <small>{reading} · {d.alphabet.length} فئة حرفية · {split?'وحدات تحليلية':'كلمات متصلة'}</small></div>
      </div>
      <button className="pw-link" onClick={()=>openGuide('relations')}><CircleHelp size={17}/>الدليل</button>
      <button className="rx-btn" aria-expanded={book} onClick={()=>{setDraft(false);setBook(!book);say('');}}><NotebookPen size={17}/>دفتر الاكتشافات {notes.length||''}</button>
    </header>
    <div ref={top} className="rx-start">
      <nav className="rx-tabs" aria-label="طرق البحث">
        {tabs.map(([id,text,Icon])=><button key={id} aria-pressed={!book && mode===id} onClick={()=>{
          if(id==='surprise' && auto && !book && items.length>1)surprise();else change(id);
        }}><Icon size={19}/>{text}</button>)}
      </nav>
      {book && <Notebook notes={notes} split={split} run={n=>apply({q:n.q,focus:n.focus},'similar')}
        remove={n=>persist(notes.filter(t=>t!==n),'حُذفت النتيجة من الدفتر.')}/>}
      {message && book && <p role="status">{message}</p>}
      {!book && mode==='edit' && <div key={JSON.stringify(editor)}><Editor index={d} split={split} query={editor} draft={()=>setDraft(true)} submit={q=>apply({q})}/></div>}
      {!book && mode==='similar' && <div key={JSON.stringify(q)}><Analogues index={d} split={split} query={q} submit={q=>apply(initialQuestion(q))} batches={batches}/></div>}
    </div>
    {!book && isDraft && <p className="pw-hint">اضغط «اكتشف» لاختبار الشروط المعدّلة.</p>}
    {!book && !isDraft && <>
      {auto && <div className="pw-row rx-scan">
        <span>{completed?<CheckCheck size={16}/>:<LoaderCircle size={15} className="animate-spin"/>}
          {completed?'اكتمل الفحص':'جارٍ فحص العلاقات'} · {scanInfo}</span>
        <small>الندرة بحسب نسبة المطابقات داخل كل اختبار</small>
        {!completed && <progress value={batches.length} max={series.length}/>}
      </div>}
      {failed?<div className="pw-card pw-empty"><button onClick={retry}>تعذر حساب العلاقات. أعد المحاولة</button></div>:
      !auto && page && !hits?<div role="status" className="pw-card pw-empty">
        <SearchCheck size={22}/><strong>لا مطابقة من {fmt(total)} حالة مؤهلة</strong><span>{intro}</span>
        {!!q.rules.length && <button className="rx-btn" onClick={()=>apply({q:{...q,rules:q.rules.slice(0,-1)}})}>جرّب دون الشرط الأخير</button>}
        <button className="pw-link" onClick={()=>apply({q:{...q,chapter:undefined,form:undefined,letter:undefined,rules:[]}})}>عرض كل الحالات</button>
      </div>:auto && !selected && completed?<button className="rx-btn" onClick={()=>setFilter('')}>لا أنماط في هذا المجال. عرض الكل</button>:
      !r?<div className="pw-card pw-empty" role="status"><LoaderCircle size={20} className="animate-spin"/>فحص المواضع…</div>:
      <div className="rx-layout" ref={main}>
        <div className="rx-primary">
          {!auto && request.focus && page.focused===-1 && <p>لم يعد الموضع يطابق الشروط بهذا الضبط. تُعرض أول مطابقة أخرى.</p>}
          <article className="pw-card rx-card">
            <div className="rx-feature" key={noteId}>
              <div className="pw-row"><span className="rx-tag"><Sparkles size={16}/>{tagline(q,split)}</span>
                <strong>{hits===1?'مطابقة واحدة':fmt(hits)+' مطابقة'} من {fmt(total)} · <bdi>{Number((100*hits/total).toFixed(4))}%</bdi></strong></div>
              <div aria-live="polite">
                <h2>{title(d,q,r)}</h2>
                <p className="rx-excerpt" data-text={['ayah','word','window','gap'].includes(q.kind)}>{snippet}</p>
                {q.kind==='cover' && <p className="rx-witness">{d.tokens.slice(r.start,Math.min(r.end,r.start+12)).join(' ')}{r.w>12?' …':''}</p>}
                <div className="rx-metrics">
                  {metrics.map(m=><div key={m}><b>{r[m]!=null?fmt(r[m]):'—'}</b><span>{label(m,split)}</span></div>)}
                </div>
                {auto && q.rules.length>0 && !q.rules.every(rule=>rule.op==='eq' && typeof rule.b==='string' && r[rule.a]===r[q.rules[0].a]) && <p className="rx-intro">{intro}</p>}
              </div>
              <div className="pw-row rx-controls">
                {auto && <div className="pw-actions">
                  <button className="rx-gold" disabled={items.length<2} onClick={surprise}><Shuffle size={17}/>فاجئني مجددًا</button>
                  {history.length>1 && <button className="rx-back" onClick={()=>{reset();setHistory(history.slice(0,-1));}}><ArrowRight size={15}/>السابق</button>}
                </div>}
                {!auto && <strong>{intro}</strong>}
                {hits>1 && <div className="pw-actions rx-ties">
                  <button aria-label="المطابقة السابقة" disabled={!pos} onClick={()=>navigate(pos-1)}><ChevronRight size={17}/></button>
                  <span>{fmt(pos+1)} / {fmt(hits)}</span>
                  <button aria-label="المطابقة التالية" disabled={pos+1===hits} onClick={()=>navigate(pos+1)}><ChevronLeft size={17}/></button>
                </div>}
              </div>
            </div>
            <div className="pw-actions rx-tools">
              <button className="rx-btn" aria-expanded={detail==='verify'} onClick={()=>reveal(detail==='verify'?undefined:'verify')}><SearchCheck size={17}/>تحقّق</button>
              <button className="pw-link" onClick={()=>{apply({q,focus:signature},'similar');scroll(top.current);}}><ListFilter size={16}/>نظائر النتيجة</button>
              <button className="pw-link" onClick={()=>{apply({q,focus:signature},'edit');scroll(top.current);}}><SlidersHorizontal size={16}/>استكشف</button>
              <button className="pw-link" aria-expanded={detail==='compare'} onClick={()=>reveal(detail==='compare'?undefined:'compare')}><GitCompareArrows size={16}/>مقارنة مع {peer}</button>
              <button className="pw-link" onClick={save}>{saved?<BookmarkCheck size={16}/>:<Bookmark size={16}/>}{saved?'محفوظ':'حفظ'}</button>
              <button className="pw-link" onClick={()=>open(r.s,r.v||1)}><BookOpen size={16}/>المصحف</button>
            </div>
            {message && <p className="pw-hint" role="status">{message}</p>}
            {detail==='verify' && <div key={'proof'+noteId}><Proof {...props}/></div>}
            {detail==='compare' && <Comparison {...props}/>}
            {mode==='similar' && <Alternatives q={q} r={r} split={split} choose={q=>apply({q})}/>}
          </article>
          {!auto && <Lengths page={page} q={q} d={d} split={split} go={setRequestAndReset}/>}
          <details className="pw-method"><summary>كيف حُسبت النتائج والندرة؟</summary>
            <p>{activeProfile.name} · {reading} · الآيات المرقّمة دون إضافة بسملة مستقلة. يبدأ العدّ من 1. عند التقطيع التحليلي تكون الكلمة وحدة تحليلية.</p>
            <p>«فاجئني» يجرّب علاقات على {Object.keys(kinds).length} مجالات، منها كل مقاطع الأطوال {widths.join('، ')} داخل السورة ولو عبرت آية. بيانات الآية تخص آية البداية. يعرض الاختبارات التي طابقت بعض الحالات ويختار من الأندر في مجالات متنوعة.</p>
            <p>نقسم المطابقات على الحالات التي تتوفر فيها كل القياسات. نحسب المقاطع المتداخلة والمتعادلة كلًّا على حدة. مجموع الحالات يشمل مواضع تُفحص بأطوال مختلفة. المقامات تختلف بين الاختبارات، والنسبة وصف للتكرار وليست احتمال مصادفة أو دليل قصد. يرفع تعدّد الاختبارات فرصة ظهور التوافقات.</p>
            <p>تكرار اللفظ وتطابق الحدّين حسب الصيغة المعجمية L3. المسافة تستبعد الكلمتين. تُحسب فئات الحروف المشتركة دون تكرار. الفاصلة هي النمط الصوتي الدقيق. ونستبعد وسط السورة الفردي عند مقارنة نصفي الكلمات.</p>
            <p>في الغياب نحسب أطول المقاطع لكل حرف قبل التصفية، وفي الإكمال نأخذ أقصر مقاطع تجمع الغائبات في أي سورة أخرى. أزواج السور دون تكرار وبترتيب المصحف. المعكوس العددي يحذف الأصفار البادئة بعد القلب.</p>
          </details>
        </div>
        {auto?<Catalogue {...{d,split,items,filter}} active={selected} select={choose}
          change={s=>{reset();setHistory([]);setFilter(s);}}/>:
          <Matches {...{d,split,page,request,pick}} update={req=>apply(req)} choose={i=>{setPick(i);say('');scroll(main.current);}}/>}
      </div>}
    </>}
  </>;
}
