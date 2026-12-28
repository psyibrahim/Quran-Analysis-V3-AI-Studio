import { useState } from 'react';
import { ChevronLeft, ChevronRight, Filter, Trash2 } from 'lucide-react';
import type { PassageIndex } from '../passages/passageIndex';
import { pageSize, type Page, type Request } from './engine';
import { describe, fields, kinds, label, validQuery, type Finding, type Metric, type Query } from './model';
import { fmt, name, summary, tagline, title } from './Evidence';

type ListProps={d:PassageIndex;split:boolean};
function Pager({pos,size,go}:{pos:number;size:number;go:(pos:number)=>void}) {
  if(size<=pageSize)return null;
  return <div className="pw-row rx-pager">
    <button className="pw-icon" aria-label="الصفحة السابقة" disabled={!pos} onClick={()=>go(Math.max(0,pos-pageSize))}><ChevronRight size={16}/></button>
    <span>{fmt(pos+1)} – {fmt(Math.min(pos+pageSize,size))} من {fmt(size)}</span>
    <button className="pw-icon" aria-label="الصفحة التالية" disabled={pos+pageSize>=size} onClick={()=>go(pos+pageSize)}><ChevronLeft size={16}/></button>
  </div>;
}

export function Catalogue({d,split,items,select,active,filter,change}:ListProps & {
  items:Finding[];select:(value:Finding)=>void;active:Finding;filter:string;change:(value:string)=>void
}) {
  const [pos,set]=useState(0);
  return <aside className="pw-card rx-list">
    <div className="pw-row"><h3>الأندر أولًا <b>{items.length}</b></h3>
      <label><Filter size={14}/><select aria-label="مجال الاكتشاف" value={filter} onChange={e=>{set(0);change(e.target.value);}}>
        <option value="">كل المجالات</option>
        {Object.entries(kinds).map(([k,n])=><option value={k} key={k}>{n}</option>)}
      </select></label>
    </div>
    <div className="rx-scroll" key={pos+filter}>
      {items.slice(pos,pos+pageSize).map(f=><button key={JSON.stringify(f.q)} aria-pressed={f===active} onClick={()=>select(f)}>
        <small><span>{tagline(f.q,split)}</span><strong>{fmt(f.hits)} من {fmt(f.total)}</strong></small>
        <span>{describe(f.q,split)}</span><small>{title(d,f.q,f.first)}</small>
      </button>)}
      {!items.length && <p>لا توجد أنماط بهذا المرشّح حتى الآن.</p>}
    </div>
    <Pager pos={pos} size={items.length} go={set}/>
  </aside>;
}

export function Matches({d,split,page,request,update,pick,choose}:ListProps & {
  page:Page;request:Request;update:(req:Request)=>void;pick:number;choose:(i:number)=>void
}) {
  const {q,order,descending}=request;
  const go=(offset:number)=>update({...request,offset,focus:undefined});
  return <aside className="pw-card rx-list">
    <div className="pw-row"><h3>المطابقات <b>{fmt(page.hits)}</b></h3>
      <select aria-label="ترتيب المطابقات" value={order||''} onChange={e=>update({q,order:e.target.value as Metric})}>
        <option value="">ترتيب الفحص</option>{fields[q.kind].map(m=><option key={m} value={m}>{label(m,split)}</option>)}
      </select>
      {order && <button className="pw-link" onClick={()=>update({q,order,descending:!descending})}>{descending?'تنازلي ↓':'تصاعدي ↑'}</button>}
    </div>
    <div className="rx-scroll" key={page.offset}>{page.rows.map((r,i)=><button key={i} aria-pressed={pick===i}
      onClick={()=>choose(i)}>
      <strong>{title(d,q,r)}</strong><small>{summary(q,d,r,split?'وحدة':'كلمة')}</small>
      {order && <small>{label(order,split)} · {r[order]??'—'}</small>}
    </button>)}</div>
    <Pager pos={page.offset} size={page.hits} go={go}/>
  </aside>;
}

export function Lengths({d,q,page,go,split}:ListProps & {q:Query;page:Page;go:(offset:number)=>void}) {
  if (page.groups.length<2) return null;
  const max=Math.max(...page.groups.map(g=>g.length));
  return <details className="pw-card rx-lengths" open>
    <summary>{q.kind==='gap'?'أطول غياب لكل حرف':'أقصر مقطع يجمع غائبات كل سورة'} · {page.groups.length}</summary>
    <small>مرتّبة بالطول · العدد بين قوسين للمواضع المتعادلة المطابقة. اختر صفًا لعرض المقطع.</small>
    <div>{page.groups.map(g=><button key={g.id} onClick={()=>go(g.offset)}>
      <strong>{q.kind==='gap'?d.alphabet[g.id]:name(d,g.id)}</strong>
      <span><i style={{width:100*g.length/max+'%'}}/></span>
      <b>{g.length} {split?'وحدة':'كلمة'} {g.ties>1 && '('+g.ties+')'}</b>
    </button>)}</div>
  </details>;
}
export type Note={id:string;q:Query;focus:string;reading:string;profile:string;hash:string;reference:string;excerpt:string;values:string;result:string;date:string};
export const storage='basma.relations.notes.v1';
export function loadNotes():Note[] {
  try {
    const data=JSON.parse(localStorage.getItem(storage)||'[]');
    return Array.isArray(data)?data.filter(n=>n && typeof n.id==='string' && validQuery(n.q)):[];
  }catch{return [];}
}
export function Notebook({notes,run,remove,split}:{notes:Note[];run:(n:Note)=>void;remove:(n:Note)=>void;split:boolean}) {
  function download() {
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'}));
    link.download='بصمة السور - دفتر الاكتشافات.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <section className="pw-card rx-panel rx-book">
    <div className="pw-row"><h3>دفتر الاكتشافات · على هذا الجهاز</h3>
      {!!notes.length && <button className="rx-btn" onClick={download}>تنزيل الدفتر</button>}
    </div>
    {!notes.length && <p>اختر «حفظ» تحت أي شاهد ليبقى هنا مع السؤال والقياسات والرواية.</p>}
    {notes.map(n=><div key={n.id}>
      <div className="pw-row"><strong>{n.reference} · {n.reading}</strong><small>{n.profile} · {n.date}</small></div>
      <p>{tagline(n.q,split)} · {describe(n.q,split)}</p>
      <p>{n.excerpt}</p><small>{n.values} · {n.result}</small>
      <div className="pw-row"><button className="pw-link" onClick={()=>run(n)}>إعادة البحث بالضبط الحالي <ChevronLeft size={15}/></button>
        <button className="pw-icon" aria-label={'حذف '+n.reference} onClick={()=>remove(n)}><Trash2 size={15}/></button></div>
    </div>)}
  </section>;
}
