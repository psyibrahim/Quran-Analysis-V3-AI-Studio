import { labName } from '../../data/labCatalog';
import { useMemo, useState } from 'react';
import {
  AlignCenter, Bookmark, Check, ChevronLeft, ClipboardList, FolderOpen, GitCompareArrows,
  HelpCircle, LoaderCircle, MinusCircle, Plus, Search, Sigma, SlidersHorizontal,
  Telescope, Trash2, WholeWord, X,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { useToolGuide } from '../../context/ToolGuideContext';
import { getTerminalCategories, isAnalyticalSplitActive } from '../../utils/statisticalStandardsEngine';
import { useDiscoveryIndex } from './useDiscoveryIndex';
import { normalizeSearchWord } from './discoveryIndex';
import { describe, evaluate, examples, inScope, isQuery, issue, rule, type Query, type Result } from './queries';
import { Evidence, shortName } from './Evidence';
import { RuleEditor } from './RuleEditor';
import './discovery.css';

const icons = [AlignCenter, MinusCircle, Sigma, ClipboardList, WholeWord, Search];
const storageKey = 'basma.discovery.queries.v1';
type Saved = { name: string; query: Query };
function savedQueries(): Saved[] {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(data) ? data.filter(v => v && typeof v.name === 'string' && isQuery(v.query)) : [];
  } catch { return []; }
}
const scopes = { all: 'كل السور', meccan: 'مكية', medinan: 'مدنية' } as const;
const orders = { number: 'ترتيب المصحف', words: 'الأقل كلمات', verses: 'الأقل آيات', chars: 'الأقل حروفًا', gap: 'الأقرب للمنتصف' };
type Props = {
  onAnalogues?: (query:import('../relations/model').Query) => void;
  onSelectSurah: (surah: number) => void;
  onOpenInReader: (surah: number, verse?: number) => void;
};

function resultHint({ row, checks }: Result, value: Query, unit: string) {
  if (value.rules.some(r => r.field === 'gap')) {
    const diff = Math.abs(row.center.before - row.center.after);
    return row.center.tokens.join(' ') + (diff ? ' · الفرق ' + diff : '');
  }
  const { field, term } = value.rules[0];
  if (field === 'letter' || field === 'form') {
    return 'تكرار «' + term + '» · ' + checks[0].actual;
  }
  if (field === 'position' || field === 'reverse') {
    return checks[0].actual == null ? 'لم يرد «' + term + '»'
      : '«' + term + '» · الموضع ' + checks[0].actual + (field === 'reverse' ? ' من النهاية' : '');
  }
  return row.verses + ' آية · ' + row.words + ' ' + unit;
}

export function DiscoveryLab(props: Props) {
  const { corpus, activeMushaf, madaniDataset, kufiDataset } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const { openGuide } = useToolGuide();
  const [query, setQuery] = useState<Query>({ rules: examples[0].rules, join: 'all', scope: 'all' });
  const [example, setExample] = useState<number | null>(0);
  const [editor, setEditor] = useState(false);
  const [selected, setSelected] = useState<number | undefined>(examples[0].focus);
  const [order, setOrder] = useState<keyof typeof orders>('number');
  const [showMisses, setShowMisses] = useState(false);
  const [compare, setCompare] = useState(false);
  const [drawer, setDrawer] = useState<'saved' | 'save' | null>(null);
  const [saved, setSaved] = useState(savedQueries);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const split = isAnalyticalSplitActive(activeProfile);
  const unit = split ? 'وحدة' : 'كلمة';
  const alphabet = useMemo(() => getTerminalCategories(activeProfile).map(c => c.symbol), [activeProfile]);
  const active = useDiscoveryIndex(corpus, activeProfile);
  const kufi = activeMushaf === 'kufi';
  const other = useDiscoveryIndex(kufi ? madaniDataset.corpus : kufiDataset.corpus, activeProfile, compare);
  const error = query.rules.map(r => issue(r, alphabet, normalizeSearchWord)).find(Boolean);
  const current = example === null ? undefined : examples[example];
  const description = query.rules.map(r => describe(r, split)).join(query.join === 'all' ? '، و' : '، أو ');
  const analysis = useMemo(() => {
    const words = new Map<string, string>();
    function normalize(value: string) {
      if (!words.has(value)) words.set(value, normalizeSearchWord(value));
      return words.get(value)!;
    }
    const rows = error ? [] : (active.rows ?? []).filter(row => inScope(row, query.scope)).map(row => evaluate(row, query, normalize));
    const matches = rows.filter(r => r.matches);
    const misses = rows.filter(r => !r.matches);
    const peers = new Map<number, Result>();
    if (!error && other.rows) {
      for (const row of other.rows) if (inScope(row, query.scope)) peers.set(row.number, evaluate(row, query, normalize));
    }
    const common = matches.filter(r => peers.get(r.row.number)?.matches).length;
    const peerCount = [...peers.values()].filter(r => r.matches).length;
    return { rows, matches, misses, peers, common, peerCount };
  }, [active.rows, other.rows, query, error]);

  const { rows, matches, misses, peers, common, peerCount } = analysis;
  const results = useMemo(() => [...(showMisses ? misses : matches)].sort((a, b) => {
    if (order === 'gap') return Math.abs(a.row.center.before - a.row.center.after) - Math.abs(b.row.center.before - b.row.center.after);
    return a.row[order] - b.row[order];
  }), [showMisses, matches, misses, order]);
  const focused = results.find(r => r.row.number === selected) ?? results[0];
  const activeTitle = kufi ? 'حفص' : 'ورش';
  const peerTitle = kufi ? 'ورش' : 'حفص';

  function apply(value: Query, preset: number | null = null) {
    setQuery(value);
    setExample(preset);
    setShowMisses(false);
    setSelected(preset === null ? undefined : examples[preset].focus);
    setNotice('');
  }
  function chooseExample(index: number) {
    apply({ rules: examples[index].rules, join: 'all', scope: 'all' }, index);
    setEditor(false);
    setDrawer(null);
    setOrder('number');
  }
  function persist(list: Saved[], message: string) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list));
      setSaved(list);
      setNotice(message);
      return true;
    } catch {
      setNotice('لم يتوفر التخزين المحلي. بقي السؤال مفتوحًا.');
      return false;
    }
  }

  return <section className="fd" dir="rtl" aria-label={labName('discovery')}>
    <header className="fd-header fd-line">
      <div className="fd-row-title">
        <span className="fd-logo"><Telescope size={25}/></span>
        <div>
          <h1>{labName('discovery')}</h1>
          <small>{activeTitle} · {alphabet.length} فئة حرفية · {split ? 'وحدات تحليلية' : 'كلمات متصلة'}</small>
        </div>
      </div>
      <div className="fd-tools">
        <button className="fd-text" onClick={() => openGuide('discovery')}><HelpCircle size={17}/> الدليل</button>
        <button className="fd-action" aria-expanded={drawer === 'saved'} onClick={() => {
          setDrawer(drawer === 'saved' ? null : 'saved'); setNotice('');
        }}><FolderOpen size={17}/> أسئلتي {saved.length > 0 && '(' + saved.length + ')'}</button>
      </div>
    </header>
    {drawer === 'saved' && <div className="fd-panel fd-saved">
      {!saved.length && <p>احفظ سؤالًا بالضغط على علامة الحفظ بجانب السؤال. ستجده هنا على هذا الجهاز.</p>}
      {saved.map((s, i) => <div className="fd-line" key={i}>
        <button className="fd-text" onClick={() => { apply(s.query); setDrawer(null); setEditor(true); }}>
          <Bookmark size={16}/>{s.name}<ChevronLeft size={16}/>
        </button>
        <button className="fd-icon" aria-label={'حذف ' + s.name} onClick={() => persist(saved.filter((_, k) => k !== i), 'حُذف السؤال')}><Trash2 size={16}/></button>
      </div>)}
    </div>}
    <div className="fd-panel fd-composer">
      <div className="fd-presets" aria-label="أسئلة جاهزة">
        <select aria-label="اختر سؤالًا جاهزًا" value={example ?? ''} onChange={e => chooseExample(Number(e.target.value))}>
          <option value="" disabled>أسئلة جاهزة</option>
          {examples.map((e, i) => <option key={e.label} value={i}>{e.label}</option>)}
        </select>
        {examples.map((e, i) => {
          const Icon = icons[i];
          return <button key={e.label} aria-pressed={i === example} onClick={() => chooseExample(i)}><Icon size={16}/>{e.label}</button>;
        })}
        <button className="fd-new" onClick={() => {
          apply({ scope: 'all', join: 'all', rules: [rule('words', 'lte', '30')] });
          setDrawer(null); setEditor(true); setOrder('number');
        }}><Plus size={16}/> سؤال جديد</button>
      </div>
      <div className="fd-question">
        <div><h2>{current?.title ?? 'سؤالك الخاص'}</h2>
          {!editor && <p>{description}</p>}
        </div>
        <div className="fd-tools">
          <button className="fd-primary" aria-expanded={editor} onClick={() => setEditor(!editor)}>
            {editor ? <Check size={17}/> : <SlidersHorizontal size={17}/>}
            {editor ? 'تمّ التعديل' : 'تعديل الشروط'}
          </button>
          <button className="fd-icon" title="حفظ السؤال" aria-label="حفظ السؤال" aria-expanded={drawer === 'save'} disabled={!!error}
            onClick={() => { setName(current?.title ?? ''); setDrawer(drawer === 'save' ? null : 'save'); setNotice(''); }}><Bookmark size={18}/></button>
        </div>
      </div>
      {editor && <RuleEditor value={query} change={q => apply(q)} alphabet={alphabet} split={split}/>}
      {drawer === 'save' && <form className="fd-save" onSubmit={e => {
        e.preventDefault();
        if (name.trim() && !error && persist([...saved, { name: name.trim(), query }], 'حُفظ في أسئلتي على هذا الجهاز')) setDrawer(null);
      }}>
        <input aria-label="اسم السؤال" placeholder="سمِّ السؤال" value={name} onChange={e => setName(e.target.value)} />
        <button className="fd-primary" type="submit" disabled={!name.trim() || !!error}>حفظ الشروط</button>
        <button className="fd-icon" type="button" aria-label="إلغاء الحفظ" onClick={() => setDrawer(null)}><X size={17}/></button>
      </form>}
      {notice && <p className="fd-hint" role="status">{notice}</p>}
      <div className="fd-controls fd-line">
        <div className="fd-segments">
          {Object.entries(scopes).map(([key, label]) => <button key={key} aria-pressed={query.scope === key}
            onClick={() => apply({ ...query, scope: key as Query['scope'] }, example)}>{label}</button>)}
        </div>
        <button className="fd-compare" aria-pressed={compare} onClick={() => setCompare(!compare)}>
          <GitCompareArrows size={17}/> مقارنة مع {peerTitle}
          <span aria-hidden="true"><i/></span>
        </button>
      </div>
    </div>

    {error ? <div className="fd-panel fd-empty" role="alert">{error}
      {!editor && <button className="fd-action" onClick={() => setEditor(true)}>تعديل الشروط</button>}
    </div> : !active.rows ? <div className="fd-panel fd-empty" role="status">
      {active.failed ? <button className="fd-action" onClick={active.retry}>تعذّر إعداد الفهرس. إعادة المحاولة</button>
        : <><LoaderCircle className="animate-spin" size={21}/> تجهيز فهرس {activeTitle} وفق معيار العدّ الحالي…</>}
    </div> : <>
      {compare && <div className="fd-compare-summary" role="status">
        {other.failed ? <button onClick={other.retry}>تعذر تحميل {peerTitle}. إعادة المحاولة</button> :
          !other.rows ? 'تجهيز مقارنة المصحفين…' : <>
            <span>مطابقة في المصحفين <b>{common}</b></span>
            <span>في {activeTitle} فقط <b>{matches.length - common}</b></span>
            <span>في {peerTitle} فقط <b>{peerCount - common}</b></span>
          </>}
      </div>}
      <div className="fd-results">
        <section className="fd-panel fd-list">
          <header>
            <div className="fd-line">
              <h3 aria-live="polite">النتائج <b>{matches.length}</b> <small>من {rows.length}</small></h3>
              <select aria-label="ترتيب النتائج" value={order} onChange={e => setOrder(e.target.value as keyof typeof orders)}>
                {Object.entries(orders).map(([k, label]) => <option key={k} value={k}>{split ? label.replace('كلمات', 'وحدات') : label}</option>)}
              </select>
            </div>
            <div className="fd-segments">
              <button aria-pressed={!showMisses} onClick={() => setShowMisses(false)}>مطابقة ({matches.length})</button>
              <button aria-pressed={showMisses} onClick={() => setShowMisses(true)}>غير مطابقة ({misses.length})</button>
            </div>
          </header>
          <div className="fd-scroll" key={String(showMisses) + order + JSON.stringify(query)}>
            {results.map(r => <button className="fd-result" key={r.row.number} aria-pressed={r === focused}
              onClick={() => setSelected(r.row.number)}>
              <span className="fd-n">{r.row.number}</span>
              <span><strong>{shortName(r.row.name)}</strong><small>{resultHint(r, query, unit)}</small></span>
              {peers.has(r.row.number) && <small>{peers.get(r.row.number)?.matches ? peerTitle + ' ✓' : peerTitle + ' ×'}</small>}
              <ChevronLeft size={17}/>
            </button>)}
          </div>
          {!results.length && <p className="fd-hint">لا توجد سور في هذه القائمة.</p>}
        </section>
        {focused ? <Evidence {...props} result={focused} query={query} split={split}
          chapter={corpus.find(s => s.number === focused.row.number)!}
          peerTitle={peerTitle} peer={peers.get(focused.row.number)}/>
          : <div className="fd-panel fd-empty">
            <Search size={26}/>
            <strong>{showMisses ? 'تحققت الشروط في جميع السور المعروضة' : 'لم تطابق أيّ سورة هذه الشروط'}</strong>
            <button className="fd-action" onClick={() => setShowMisses(!showMisses)}>
              {showMisses ? 'عرض المطابقات' : 'فحص السور غير المطابقة'}
            </button>
          </div>}
      </div>
    </>}
    <details className="fd-method">
      <summary>كيف حُسبت النتائج؟</summary>
      <p>{activeProfile.name} · {activeTitle} · {split ? 'تقطيع تحليلي حسب المعيار' : 'الكلمة بلواصقها'}.
        نستخدم الآيات المرقمة في الفهرس، من دون إضافة بسملة مستقلة. تُعاد تجربة الأسئلة المحفوظة على الضبط الحالي.</p>
      <p>إذا كان العدد زوجيًا نقارن حروف النصفين. وإذا كان فرديًا نستبعد اللفظ الأوسط ونقارن ما قبله بما بعده.
        الفرق هو القيمة المطلقة، والصفر يعني أن الحدين يتطابقان أو أن مركز اللفظ الأوسط يقع في مركز السورة.</p>
      <p>تنوّع الصيغ يتبع التطبيع المعجمي L3. البحث عن لفظ يطابق الوحدة كاملة بإملاء الفهرس مع توحيد ى وي.
        فواصل الآيات تتبع التصنيف الصوتي الدقيق. النتائج تصف النص تحت هذه القواعد، ويحتاج تفسيرها إلى مراجعة السياق.</p>
    </details>
  </section>;
}
