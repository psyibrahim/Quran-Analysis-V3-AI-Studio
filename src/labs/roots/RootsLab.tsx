import { displayNumber as number } from '../../utils/displayNumber';
import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, GitFork, HelpCircle, Search, X } from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useToolGuide } from '../../context/ToolGuideContext';
import { tokenizeAyah } from '../../search/tokenizer';
import { getRawCorpusForRiwayah } from '../wordFrequencies/corpusLoader';
import { getRootIndex, lookupGroups, selectWitnesses, witnessRanges, type RootHit } from './rootIndex';
import './roots.css';

const surahs = getRawCorpusForRiwayah('hafs');
const name = (n: number) => surahs[n-1].name?.replace(/^(?:سُورَةُ|سورة)\s+/, '') ?? String(n);

function verse(hits: RootHit[]) {
  const { surah, ayah } = hits[0].word;
  const raw = surahs[surah-1].ayahs[ayah-1].textUthmani;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const [start, end] of witnessRanges(hits, tokenizeAyah(raw, surah, ayah))) {
    nodes.push(raw.slice(cursor, start), <mark key={start}>{raw.slice(start, end)}</mark>);
    cursor = end;
  }
  nodes.push(raw.slice(cursor));
  return nodes;
}

export default function RootsLab({onOpenInReader}: {onOpenInReader: (surah: number, ayah: number) => void}) {
  const { activeMushaf, setActiveMushaf } = useQuranCorpus();
  const { openGuide } = useToolGuide();
  const index = activeMushaf === 'kufi' ? getRootIndex() : null;
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('كتب');
  const [surah, setSurah] = useState(0);
  const [form, setForm] = useState('');
  const [shown, setShown] = useState(10);
  const [limit, setLimit] = useState(40);
  const [expanded, setExpanded] = useState(false);
  const [alignedOnly, setAlignedOnly] = useState(false);
  const groups = useMemo(() => {
    if (!index) return [];
    const results = lookupGroups(index.groups, query);
    // Keep the initial example visible alongside the frequency-sorted list.
    if (query.trim()) return results;
    const initial = results.find(g => g.name === 'كتب');
    return initial ? [initial, ...results.filter(g => g !== initial)] : results;
  }, [index, query]);
  const group = groups.find(g => g.name === selected) ?? groups[0];
  const data = useMemo(() => group ? selectWitnesses(group, surah, form) : null, [group, surah, form]);
  const special = data?.verses.filter(hits => hits.some(h => h.span)) ?? [];
  const visible = alignedOnly && special.length ? special : data?.verses ?? [];
  function changeForm(next: string) {
    setAlignedOnly(false);
    setForm(next);
    setShown(10);
  }
  function changeSurah(next: number) {
    setSurah(next);
    changeForm('');
    setExpanded(false);
  }
  function choose(next: string) {
    setSelected(next);
    changeSurah(0);
  }
  function search(next: string) {
    setQuery(next);
    setLimit(40);
    choose(next ? '' : 'كتب');
  }

  return <section className="roots" dir="rtl">
    <header>
      <span className="roots-icon"><GitFork size={24}/></span>
      <div><h1>مختبر الجذور</h1><p>تتبّع الصيغ واقرأ كلّ موضع في سياقه</p></div>
      <button onClick={() => openGuide('roots')}><HelpCircle size={17}/> الدليل</button>
    </header>
    {!index ? <div className="roots-box roots-empty">
      {activeMushaf === 'madani' ? <>
        <h2>الشواهد متاحة برواية حفص</h2>
        <p>يختلف تقسيم الآيات والكلمات في ورش، ولم يُربط بها ملف التصنيفات.</p>
        <button onClick={() => setActiveMushaf('kufi')}>التبديل إلى حفص</button>
      </> : <p>تغيّر سجل الكلمات. أُوقف عرض التصنيفات إلى حين التحقق من مواضعها.</p>}
    </div> : <>
      <div className="roots-layout">
        <aside className="roots-box">
          <label htmlFor="root-search">الجذر أو الكلمة</label>
          <div className="roots-input"><Search size={18}/>
            <input id="root-search" placeholder="مثال  كتب، الكتاب" value={query} onChange={e => search(e.target.value)}/>
            {query && <button aria-label="مسح البحث" onClick={() => search('')}><X size={16}/></button>}
          </div>
          <div className="roots-head"><span>{number(groups.length)} تصنيف</span><span>مواضع حفص</span></div>
          <div className="roots-list" key={query}>
            {groups.slice(0,limit).map(g => <button key={g.name} aria-pressed={g === group} onClick={() => choose(g.name)}>
              <b>{g.name}</b><span>{number(g.hits.length)}</span>
            </button>)}
            {groups.length > limit && <button onClick={() => setLimit(limit+60)}>عرض المزيد</button>}
          </div>
        </aside>
        {group && data ? <div className="roots-main">
          <div className="roots-box">
            <div className="roots-summary">
              <div><small>تصنيف المصدر</small><h2>{group.name}</h2></div>
              <select aria-label="نطاق السور" value={surah} onChange={e => changeSurah(Number(e.target.value))}>
                <option value={0}>جميع السور</option>
                {surahs.map(s => <option value={s.number} key={s.number}>{number(s.number)} · {name(s.number)}</option>)}
              </select>
            </div>
            <div className="roots-stats" aria-live="polite">
              {[[data.count,'موضع'],[data.verses.length,'آية'],[data.surahs,'سورة'],[form ? 1 : data.forms.length,'صيغة']].map(([v,label]) =>
                <div key={label}><strong>{number(Number(v))}</strong>{label}</div>)}
            </div>
            {data.count > 0 && <div className="roots-forms">
              <button aria-pressed={!form} onClick={() => changeForm('')}>كل الصيغ</button>
              {data.forms.filter(([key],i) => expanded || i < 9 || key === form).map(([key,n]) =>
                <button key={key} aria-pressed={form === key} onClick={() => changeForm(form === key ? '' : key)}>{key} <span>{number(n)}</span></button>)}
              {data.forms.length > 9 && <button className="roots-more" onClick={() => setExpanded(!expanded)}>{expanded ? 'اختصار' : 'عرض كل الصيغ'}</button>}
            </div>}
          </div>
          <div className="roots-box roots-verses">
            <h2>شواهد {form || group.name}</h2>
            {special.length > 0 && <button aria-pressed={alignedOnly} onClick={() => {
              setAlignedOnly(!alignedOnly);
              setShown(10);
            }}>{alignedOnly ? 'عرض جميع الآيات' : 'آيات اختلاف الفصل والوصل'} · {number(alignedOnly ? data.verses.length : special.length)}</button>}
            {!data.count && <div className="roots-empty"><p>لا توجد شواهد في هذه السورة.</p>
              <button onClick={() => changeSurah(0)}>عرض جميع السور</button></div>}
            {visible.slice(0,shown).map(hits => {
              const { surah: s, ayah, id } = hits[0].word;
              return <article key={id}>
                <button onClick={() => onOpenInReader(s, ayah)} title="فتح الآية في المصحف"><BookOpen size={16}/> {name(s)} · {number(ayah)}</button>
                {hits.some(h => h.span) && <small>{hits.some(h => h.span && h.span.first !== h.span.last)
                  ? 'موضع تصنيف واحد يمتد على كلمتين' : 'التصنيف يخصّ جزءًا من كلمة مكتوبة'}</small>}
                <p>{verse(hits)}</p>
              </article>;
            })}
            {visible.length > shown && <button className="roots-next" onClick={() => setShown(shown+10)}>عرض المزيد من الشواهد</button>}
          </div>
        </div> : <div className="roots-box roots-empty"><h2>لا توجد نتائج</h2><p>جرّب جذرًا مثل «علم» أو لفظًا كاملًا مثل «العالمين».</p>
          <button onClick={() => search('')}>مسح البحث</button></div>}
      </div>
      <details className="roots-box">
        <summary>مطابقة الكلمات مع المصدر · اختلاف الوصل والفصل في {number(index.alignments.length)} آيات</summary>
        <p>رُبطت كلمات حفص وعددها {number(index.totalWords)} بصفوف ملف <bdi>data.json</bdi> وعددها {number(index.totalRows)}. يُحسب كل صف مرة واحدة في تصنيفه، وتبقى حدود الكلمات والحروف في سائر المختبرات كما في المصحف.</p>
        <p>تشمل تصنيفات الملف أسماءً وأدوات. تحتاج دقّتها الصرفية إلى مراجعة لغوية. تبيّن القائمة الرسم المصحفي ثم الصيغ المربوطة وتصنيف كل منها بين قوسين.</p>
        {index.alignments.map(({words,parts}) => {
          const first = words[0];
          return <div key={first.id} className="roots-alignment">
            <button onClick={() => onOpenInReader(first.surah, first.ayah)}><BookOpen size={16}/>{name(first.surah)} {number(first.ayah)}</button>
            <b>{words.map(w => w.rawText).join(' ')}</b>
            <span>{parts.map(p => p.hit.form + ' (' + p.classification + ')').join(' + ')}</span>
          </div>;
        })}
      </details>
    </>}
  </section>;
}
