import type { PassageIndex } from '../passages/passageIndex';
import { condition, eq, presets, triple, type Finding, type Kind, type Metric, type Query, type Row, type Rule } from './model';
import { observations } from './observations';
import type { CountTrials } from './bloodSurvey';

const axes: Record<Kind, Metric[]> = {
  surah:['s','vs','sw','sl','sc','sm','ends','vocab','longest','shortest'],
  ayah:['s','v','back','aw','al','ac','rhyme','run','vs'],
  word:['s','v','p','r','freq','between','rank'],
  letter:['s','vs','first','last','reps','sc'],
  pair:['s','vs','sw','sl','s2','vs2','sw2','sl2','distance'],
  cover:['src','srcV','srcW','srcK','need','s','vs','w','k','l','v','i'],
  gap:['s','vs','v','w','k','i','j','common'],
  window:['s','v','i','j','p','r','k','l'],
};

function* combinations(keys: Metric[], n: number, start=0, selected: Metric[]=[]): Generator<Metric[]> {
  if (selected.length===n) { yield selected; return; }
  for (let i=start;i<keys.length;i++) yield* combinations(keys,n,i+1,[...selected,keys[i]]);
}

// Generate hypotheses from independent axes, not from stored verses or winning numbers.
export function hypotheses(kind: Kind) {
  const rules: Rule[][] = [presets[kind].rules];
  const add = (...r: Rule[]) => rules.push(r);
  if (kind==='window') {
    for (const a of ['s','v'] as const) for (const b of ['i','j','p','r'] as const)
      for (const c of ['k','l'] as const) add(...triple(a,b,c));
    for (const a of ['s','v','i','p'] as const) add(eq(a,'k'),eq('p','r'));
    add(eq('s','v'),eq('v','k'));
    add(eq('i','k'),eq('j','l'));
    add({a:'l',op:'sum',b:'s',c:'v'},eq('k','i'));
    add({a:'k',op:'diff',b:'s',c:'v'},eq('k','i'));
  } else {
    for (const [a,b] of combinations(axes[kind],2)) {
      // Avoid testing a relation between two properties of just one source,
      // repeated once for every partner.
      if (kind==='pair' && a!=='distance' && b!=='distance' && a.endsWith('2')===b.endsWith('2')) continue;
      if (kind==='cover' && a.startsWith('src') && b.startsWith('src')) continue;
      if (kind==='letter' && ![a,b].some(k=>['first','last','reps'].includes(k))) continue;
      add(eq(a,b));
      if (kind!=='word') {
        add({a,op:'twice',b},{a,op:'gt',b:0});
        add({a,op:'half',b},{a,op:'gt',b:0});
        add({a,op:'reverse',b},{a,op:'ne',b},{a:b,op:'gt',b:9});
      }
    }
    for (const [a,b,c] of combinations(axes[kind],3)) {
      if (kind==='pair' && a!=='distance' && c!=='distance' && a.endsWith('2')===c.endsWith('2')) continue;
      if (kind==='cover' && ![a,b,c].some(x=>['w','i','v','l','k'].includes(x))) continue;
      add(...triple(a,b,c));
    }
  }
  if (kind==='surah') {
    add(eq('sw','vocab')); add(eq('sm',0),eq('ends',1));
    add({a:'vs',op:'sum',b:'longest',c:'shortest'});
    add({a:'s',op:'diff',b:'before',c:'after'});
    add({a:'sw',op:'multiple',b:'vs'});
    add({a:'sl',op:'multiple',b:'sw'});
  }
  if (kind==='ayah') {
    add({a:'al',op:'sum',b:'s',c:'v'},eq('aw','ac'));
    add(...triple('s','v','aw'),eq('aw','ac'));
    add(eq('v','back'),eq('aw','ac'));
    add(eq('run','aw'),eq('s','rhyme'));
  }
  if (kind==='word') {
    add(eq('p','r'),eq('s','freq'));
    add(eq('i','freq'),eq('between','v'));
  }
  if (kind==='letter') add(eq('first','last'),eq('reps',1));
  if (kind==='pair') {
    for (const [a,b] of [['vs','vs2'],['sw','sw2'],['sl','sl2']] as const) {
      add(eq(a,b),eq('distance',1));
      add({a:'distance',op:'diff',b:a,c:b});
      add(eq(a,b),eq('sm','sm2'));
    }
    add(eq('vs','vs2'),eq('sw','sw2'));
  }
  if (kind==='gap') {
    add(eq('same',1)); add({a:'common',op:'gt',b:2});
    add(eq('w','vs'),{a:'common',op:'gt',b:2});
  }
  if (kind==='cover') {
    add(eq('srcW','vs'),eq('srcK','k'));
    add(eq('need','srcV'),eq('srcK','k'));
    add(...triple('srcW','v','i'));
  }
  return [...new Map(rules.map(group=>[JSON.stringify(group),group])).values()];
}

export const widths = [2,3,4,5,6,7,8,9,10,12,15,20];
export const series: Query[] = [
  ...(['ayah','surah','letter','pair','word','gap','cover'] as const).map(kind=>({kind,rules:[]})),
  ...widths.map(width=>({kind:'window' as const,width,rules:[]})),
];
export interface Batch { findings: Finding[]; tested: number; rows: number }
export const compareRate = (a:Finding,b:Finding) => a.hits*b.total-b.hits*a.total || a.hits-b.hits;
export function survey(rows: Row[], base: Query, count?: CountTrials): Batch {
  const findings: Finding[]=[];
  const trials=hypotheses(base.kind);
  const counts = base.kind==='word' || base.kind==='window' ? count?.(rows,trials) : undefined;
  for (const [i,rules] of trials.entries()) {
    if (counts) {
      const {total,hits,first}=counts[i];
      if (hits && hits<total) findings.push({q:{...base,rules},hits,total,first:rows[first]});
      continue;
    }
    const test=condition(rules);
    let total=0,hits=0,first: Row;
    for (const row of rows) {
      const ok=test(row);
      if (ok===null) continue;
      total++;
      if (ok) { if (!hits) first=row; hits++; }
    }
    if (hits && hits<total) findings.push({q:{...base,rules},hits,total,first});
  }
  return {findings:findings.sort(compareRate),tested:trials.length,rows:rows.length};
}
export function search(d: PassageIndex, q: Query, rows: Row[]) {
  const test=condition(q.rules);
  let total=0;
  const hits: Row[]=[];
  for (const row of rows) {
    if (q.chapter && (q.kind==='cover'?row.src!==q.chapter:row.s!==q.chapter && row.s2!==q.chapter)) continue;
    if (q.letter && d.alphabet[row.code]!==q.letter || q.form && d.forms[row.start]!==q.form) continue;
    const ok=test(row);
    if (ok===null) continue;
    total++;
    if (ok) hits.push(row);
  }
  return {hits,total};
}

export const pageSize=8;
export const identity = (row: Row, q: Query) => {
  switch(q.kind) {
    case 'surah': return String(row.s);
    case 'ayah': return [row.s,row.v].join('/');
    case 'letter': return [row.s,row.code].join('/');
    case 'pair': return [row.s,row.s2].join('/');
    case 'cover': return [row.src,row.s,row.p].join('/');
    case 'gap': return [row.code,row.s,row.p].join('/');
    default: return [row.s,row.p].join('/');
  }
};
export type Request = {q:Query; offset?:number; focus?:string; order?:Metric; descending?:boolean};
export interface Page {
  total:number; hits:number; offset:number; rows:Row[]; focused:number;
  groups: {id:number;length:number;ties:number;offset:number}[];
}
export function createEngine(d: PassageIndex, count?: CountTrials) {
  const table=observations(d);
  let previous='', data: ReturnType<typeof search>;
  function run({q,offset=0,focus,order,descending}: Request): Page {
    const key=JSON.stringify([q,order,descending]);
    if (key!==previous) {
      data=search(d,q,table(q));
      if (order) data.hits.sort((a,b)=>(descending?-1:1)*((a[order]??-1)-(b[order]??-1)));
      previous=key;
    }
    const {hits,total}=data;
    const focused=focus ? hits.findIndex(r=>identity(r,q)===focus) : -1;
    const pos=Math.max(0,Math.min(focused<0?offset:focused,hits.length-1));
    const groups=new Map<number,Page['groups'][0]>();
    if (q.kind==='cover' || q.kind==='gap') hits.forEach((r,i)=>{
      const id=q.kind==='gap'?r.code:r.src;
      if (groups.has(id)) groups.get(id).ties++;
      else groups.set(id,{id,length:r.w,ties:1,offset:i});
    });
    return {total,hits:hits.length,offset:pos,focused,rows:hits.slice(pos,pos+pageSize),
      groups:[...groups.values()].sort((a,b)=>q.kind==='gap'?b.length-a.length:a.length-b.length)};
  }
  return {run, batch:(q:Query)=>survey(table(q),q,count)};
}
