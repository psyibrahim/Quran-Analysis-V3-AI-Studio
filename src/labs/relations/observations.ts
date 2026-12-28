import type { PassageIndex } from '../passages/passageIndex';
import { defaults, searchWindows } from '../passages/windowSearch';
import type { Query, Row } from './model';

export function counts(d: PassageIndex, start: number, end: number) {
  const result = new Uint32Array(d.alphabet.length);
  for (let i = d.wordLetters[start]; i < d.wordLetters[end]; i++) result[d.letters[i]]++;
  return result;
}

function positions(d: PassageIndex, low: number, high: number) {
  const map = new Map<string, number[]>();
  for (let i = low; i < high; i++) {
    const form = d.forms[i];
    const list = map.get(form);
    if (list) list.push(i);
    else map.set(form,[i]);
  }
  return map;
}

// Each table is derived from the same immutable passage index. No text or counts
// from a different reading are substituted when coordinates change.
export function observations(d: PassageIndex) {
  const { verseWords: vw, wordLetters: wl, letters, alphabet, verses } = d;
  const verseOf = new Uint32Array(d.tokens.length);
  const ayahs: Partial<Row>[] = [];
  const chapters = d.chapters.map(ch => {
    const start = vw[ch.start], end = vw[ch.end], sw = end-start, half = Math.floor(sw/2);
    const totals = counts(d,start,end);
    const absent = alphabet.filter((_,id) => !totals[id]);
    const endings = new Map<string,number>();
    let shortest = Infinity, longest = 0;
    for (let v=ch.start; v<ch.end; v++) {
      const key = verses[v].pattern;
      if (key) endings.set(key,(endings.get(key) ?? 0)+1);
    }
    let run = 0;
    for (let v=ch.start; v<ch.end; v++) {
      const a=vw[v], b=vw[v+1], aw=b-a, key=verses[v].pattern;
      verseOf.fill(v,a,b);
      shortest = Math.min(shortest,aw);
      longest = Math.max(longest,aw);
      run = !key ? 0 : v > ch.start && key === verses[v-1].pattern ? run+1 : 1;
      const ac=counts(d,a,b).filter(n => n>0).length;
      ayahs[v] = {v:verses[v].number, back:ch.end-v, aw, al:wl[b]-wl[a], ac, am:alphabet.length-ac,
        au:new Set(d.forms.slice(a,b)).size, rhyme:endings.get(key), run:run || undefined};
    }
    const row: Row = {s:ch.number,start,end,vs:ch.end-ch.start,sw,sl:wl[end]-wl[start],
      sm:absent.length,sc:alphabet.length-absent.length,ends:endings.size,shortest,longest,
      vocab:new Set(d.forms.slice(start,end)).size, before:wl[start+half]-wl[start],after:wl[end]-wl[end-half]};
    return {ch,row,totals,absent};
  });
  const byNumber = new Map(chapters.map(c => [c.row.s,c]));

  function span(start: number, end: number, k: number) {
    const v=verseOf[start], last=verseOf[end-1];
    const row=byNumber.get(verses[v].chapter).row;
    const side=byNumber.get(verses[last].chapter).row;
    const {s,vs,sw,sl,sc,sm,ends,vocab,before,after,longest,shortest}=row;
    const {v:number,back,aw,al,ac,am,au,rhyme,run}=ayahs[v];
    return {s,vs,sw,sl,sc,sm,ends,vocab,before,after,longest,shortest,
      v:number,back,aw,al,ac,am,au,rhyme,run,start,end,i:start-vw[v]+1,j:end-vw[last]+1,tail:verses[last].number,
      p:start-row.start+1,r:side.end-end+1,w:end-start,l:wl[end]-wl[start],k,m:alphabet.length-k};
  }
  function measure(a: number,b: number) {
    return span(a,b,counts(d,a,b).filter(n=>n>0).length);
  }

  function pairs() {
    const rows: Row[] = [];
    for (let i=0; i<chapters.length; i++) {
      const a=chapters[i];
      for (const b of chapters.slice(i+1)) {
        const {s,vs,sw,sl,sc,sm}=b.row;
        const missing=a.absent.filter(c=>b.absent.includes(c)).length;
        rows.push({...a.row,s2:s,vs2:vs,sw2:sw,sl2:sl,sc2:sc,sm2:sm,
          distance:s-a.row.s,missing,overlap:a.row.sc+sc-alphabet.length+missing});
      }
    }
    return rows;
  }

  function perLetter() {
    const rows: Row[] = [];
    for (const {row,totals} of chapters) {
      const first = new Int32Array(alphabet.length), last = first.slice();
      const a=wl[row.start], b=wl[row.end];
      for (let i=a; i<b; i++) {
        const id=letters[i];
        if (!first[id]) first[id]=i-a+1;
        last[id]=b-i;
      }
      totals.forEach((reps,code) => rows.push({...row,code,reps,first:first[code]||undefined,last:last[code]||undefined}));
    }
    return rows;
  }
  function words() {
    const rows: Row[] = [];
    for (const {row} of chapters) {
      const hits=positions(d,row.start,row.end);
      for (const list of hits.values()) list.forEach((pos,i) => {
        const word:Row=measure(pos,pos+1);
        word.freq=list.length;
        word.rank=i+1;
        word.between=i+1<list.length ? list[i+1]-pos-1 : undefined;
        rows.push(word);
      });
    }
    return rows.sort((a,b)=>a.start-b.start);
  }

  // Slide by one word. Letter totals are updated only at the two boundaries.
  function windows(width: number, inside: boolean) {
    const rows: Row[] = [];
    for (const {row} of chapters) {
      if (width>row.sw) continue;
      const tally = new Int32Array(alphabet.length);
      let k=0;
      for (let j=row.start; j<row.end; j++) {
        for (let x=wl[j]; x<wl[j+1]; x++) if (!tally[letters[x]]++) k++;
        const a=j+1-width;
        if (a<row.start) continue;
        if (!inside || verseOf[a]===verseOf[j]) rows.push(span(a,j+1,k));
        for (let x=wl[a]; x<wl[a+1]; x++) if (!--tally[letters[x]]) k--;
      }
    }
    return rows;
  }

  function gaps(joined: boolean) {
    const rows: Row[] = [];
    alphabet.forEach((excluded,code) => {
      const groups=searchWindows(d,{...defaults,mode:'absent',excluded,scope:joined?'joined':'separate'});
      for (const group of groups) {
        if (group.score!==groups[0].score) break;
        for (const a of group.starts) {
          const b=a+group.length;
          const row=measure(a,b);
          const bounds=byNumber.get(row.s).row;
          const bounded=joined ? a>0 && b<d.tokens.length : a>bounds.start && b<bounds.end;
          const left=bounded && counts(d,a-1,a);
          const right=bounded && counts(d,b,b+1);
          rows.push({...row,code,common:bounded ? left.filter((n,i)=>n>0 && right[i]>0).length : undefined,
            same:bounded ? Number(d.forms[a-1]===d.forms[b]) : undefined});
        }
      }
    });
    return rows;
  }

  function covers() {
    const rows: Row[] = [];
    const cache=new Map<string,ReturnType<typeof searchWindows>>();
    for (const {row,absent} of chapters) {
      if (!absent.length) continue;
      const key=JSON.stringify(absent);
      if (!cache.has(key)) cache.set(key, searchWindows(d,{...defaults,custom:absent}));
      // A chapter lacking these letters cannot itself contain the target.
      const groups=cache.get(key);
      for (const group of groups) {
        if (group.score!==groups[0].score) break;
        for (const a of group.starts) {
          const span=measure(a,a+group.length);
          rows.push({...span,src:row.s,srcV:row.vs,srcW:row.sw,srcK:row.sc,need:absent.length,
            distance:Math.abs(row.s-span.s)});
        }
      }
    }
    return rows;
  }

  // Retain the expensive extrema but only one sliding-window width.
  const tables=new Map<string,Row[]>();
  let recent: {width:number;inside:boolean;rows:Row[]};
  return (q:Query) => {
    if (q.kind==='window') {
      if (!recent || recent.width!==q.width || recent.inside!==!!q.inside) {
        recent={width:q.width,inside:!!q.inside,rows:windows(q.width,!!q.inside)};
      }
      return recent.rows;
    }
    const key=q.kind+(q.joined?'+':'');
    if (!tables.has(key)) {
      const build = {
        ayah:()=>ayahs.map((a,i)=>({...byNumber.get(verses[i].chapter).row,...a,start:vw[i],end:vw[i+1]})),
        surah:()=>chapters.map(c=>c.row),word:words,letter:perLetter,pair:pairs,cover:covers,gap:()=>gaps(!!q.joined),
      };
      tables.set(key,build[q.kind]());
    }
    return tables.get(key);
  };
}
