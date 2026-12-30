import { labName } from '../../data/labCatalog';
import { useMemo, useState } from 'react';
import {
  ArrowLeftRight, AudioLines, BookOpenText, Check, ChevronLeft, CircleHelp,
  CircleMinus, Layers3, LoaderCircle, ScanLine, WholeWord,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { useToolGuide } from '../../context/ToolGuideContext';
import { getTerminalCategories, isAnalyticalSplitActive } from '../../utils/statisticalStandardsEngine';
import { defaults, modes, unitOf, usesEndings, type Mode, type WindowQuery } from './windowSearch';
import { usePassageIndex } from './usePassageIndex';
import { WindowResults } from './WindowResults';
import type { Reader } from './PassageText';
import type { Ending, Unit } from './passageIndex';
import './passages.css';

const icons = { all: ScanLine, absent: CircleMinus, unique: WholeWord, initials: BookOpenText,
  diversity: Layers3, same: AudioLines, alternate: ArrowLeftRight };
const entries = Object.entries(modes) as [Mode, string][];
const endings: Record<Ending,string> = {
  written: 'آخر حرف في العدّ', rhyme: 'حرف الرويّ عند الوقف', pattern: 'الفاصلة الصوتية الدقيقة',
};
const title = (q: WindowQuery, split: boolean, size: number) => ({
  all: q.custom ? 'ما أقصر مقطع يجمع الحروف المختارة؟' : 'ما أقصر مقطع يجمع الحروف الـ' + size + '؟',
  absent: 'ما أطول مقطع يخلو من حرف «' + q.excluded + '»؟',
  unique: split ? 'ما أطول سلسلة وحدات بلا تكرار؟' : 'ما أطول سلسلة كلمات بلا تكرار؟',
  initials: 'ما أقصر مقطع يجمع الحروف المقطّعة المختلفة؟',
  diversity: 'أيّ ' + (split ? 'وحدات متتالية' : 'كلمات متتالية') + ' تجمع أكبر عدد من الحروف المختلفة؟',
  same: q.ending === 'pattern' ? 'ما أطول سلسلة آيات تتفق فواصلها؟' : 'ما أطول سلسلة آيات تنتهي بالحرف نفسه؟',
  alternate: q.ending === 'pattern' ? 'أين يطول التناوب بين فاصلتين مختلفتين؟' : 'أين يطول التناوب بين حرفين في أواخر الآيات؟',
})[q.mode];

export function PassagesLab({ onOpenInReader, onAnalogues }: { onOpenInReader: Reader; onAnalogues?: (query:import('../relations/model').Query)=>void }) {
  const { activeProfile } = useStatisticalStandards();
  const { corpus, activeMushaf } = useQuranCorpus();
  const { openGuide } = useToolGuide();
  const split = isAnalyticalSplitActive(activeProfile);
  const { index, failed, retry } = usePassageIndex(corpus, activeProfile);
  const alphabet = useMemo(() => getTerminalCategories(activeProfile).map(c => c.symbol), [activeProfile]);
  const [settings, setSettings] = useState(defaults);
  const [picking, setPicking] = useState(false);
  const q = useMemo(() => ({
    ...settings,
    excluded: alphabet.includes(settings.excluded) ? settings.excluded : alphabet[0],
    custom: settings.custom?.filter(c => alphabet.includes(c)),
  }), [settings, alphabet]);
  const change = (values: Partial<WindowQuery>) => setSettings({ ...q, ...values });
  const select = (mode: Mode) => {
    setPicking(false);
    change({ mode, ending: mode === 'alternate' ? 'pattern' : 'written' });
  };
  const unit = unitOf(q);
  const units = { word: split ? 'وحدات' : 'كلمات', letter: 'حروف', verse: 'آيات' };
  const noun = split ? 'وحدة' : 'كلمة';
  const selected = q.custom ?? alphabet;
  const badWidth = q.mode === 'diversity' && (!Number.isSafeInteger(q.width) || q.width < 1);

  return <section className="pw" dir="rtl" aria-label={labName('passages')}>
    <header className="pw-row pw-title">
      <div className="pw-actions">
        <span className="pw-logo"><ScanLine size={26}/></span>
        <div><h1>{labName('passages')}</h1>
          <small>مصحف {activeMushaf === 'kufi' ? 'حفص' : 'ورش'} · {alphabet.length} فئة حرفية · {split ? 'وحدات تحليلية' : 'كلمات متصلة'}</small>
        </div>
      </div>
      <button className="pw-link" onClick={() => openGuide('passages')}><CircleHelp size={17}/> الدليل</button>
    </header>
    <div className="pw-layout">
      <nav className="pw-card pw-nav" aria-label="أسئلة المقاطع">
        <h3>اختر سؤالًا</h3>
        {entries.map(([id,label]) => {
          const Icon = icons[id];
          return <button key={id} aria-pressed={q.mode === id} onClick={() => select(id)}>
            <Icon size={18}/>{id === 'all' && q.custom ? 'حروف مختارة' : label}<ChevronLeft size={15}/>
          </button>;
        })}
        <select aria-label="اختر سؤالًا" value={q.mode} onChange={e => select(e.target.value as Mode)}>
          {entries.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </nav>
      <div className="pw-main">
        <div className="pw-query">
          <h2>{title(q, split, alphabet.length)}</h2>
          <div className="pw-row pw-config">
            <div className="pw-actions">
              {(q.mode === 'all' || q.mode === 'initials' || q.mode === 'absent') &&
                <div className="pw-segments" role="group" aria-label="وحدة قياس المقطع">
                  {(Object.keys(units) as Unit[]).map(k => <button key={k} aria-pressed={unit === k}
                    onClick={() => change({ unit: k })}>{units[k]}</button>)}
                </div>}
              {q.mode === 'absent' && <label>دون
                <select value={q.excluded} aria-label="الحرف المستبعد" onChange={e => change({ excluded: e.target.value })}>
                  {alphabet.map(c => <option key={c}>{c}</option>)}
                </select>
              </label>}
              {q.mode === 'all' && <button className="pw-link" aria-expanded={picking} onClick={() => setPicking(!picking)}>
                {picking && <Check size={15}/>}{picking ? 'تمّ الاختيار' : 'تخصيص الحروف'}
              </button>}
              {q.mode === 'diversity' && <label>طول النافذة
                <input type="text" inputMode="numeric" aria-label="طول النافذة" value={q.width || ''}
                  onChange={e => {
                    const raw = e.target.value.replace(/[٠-٩۰-۹]/g, x => String(x.charCodeAt(0) & 15));
                    if (/^\d{0,6}$/.test(raw)) change({ width: Number(raw) });
                  }}/>
                {noun}
              </label>}
              {usesEndings(q.mode) && <select aria-label="معيار نهاية الآية" value={q.ending}
                onChange={e => change({ ending: e.target.value as Ending })}>
                {Object.entries(endings).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>}
              {q.mode === 'unique' && <small>نقارن صيغ الكلمات وفق التطبيع المعجمي L3</small>}
            </div>
            <select className="pw-scope" aria-label="نطاق البحث" value={q.scope} onChange={e => {
              const s = e.target.value;
              change({ scope: s === 'separate' || s === 'joined' ? s : Number(s) });
            }}>
              <option value="separate">كل السور دون وصل</option>
              <option value="joined">المصحف مع وصل السور</option>
              <optgroup label="سورة محددة">{corpus.map(s => <option value={s.number} key={s.number}>{s.number} · {s.name}</option>)}</optgroup>
            </select>
          </div>
          {picking && <div className="pw-pick pw-card">
            <div className="pw-row">
              <strong>الحروف المطلوبة ({selected.length})</strong>
              <button className="pw-link" onClick={() => change({custom: selected.length ? [] : undefined})}>
                {selected.length ? 'مسح الاختيار' : 'اختيار الكل'}
              </button>
            </div>
            <div className="pw-chips">
              {alphabet.map(c => <button key={c} aria-pressed={selected.includes(c)} onClick={() => {
                const custom = selected.includes(c) ? selected.filter(a => a !== c) : [...selected,c];
                change({ custom: custom.length === alphabet.length ? undefined : custom });
              }}>{c}</button>)}
            </div>
          </div>}
        </div>
        {badWidth || (q.mode === 'all' && !selected.length) ?
          <p className="pw-card pw-empty" role="alert">{badWidth ? 'أدخل عددًا صحيحًا موجبًا.' : 'اختر حرفًا واحدًا على الأقل من تخصيص الحروف.'}</p>
          : !index ? <div className="pw-card pw-empty" role="status">
            {failed ? <button className="pw-link" onClick={retry}>تعذّر إعداد الفهرس. أعد المحاولة</button>
              : <><LoaderCircle size={22} className="animate-spin"/> تجهيز فهرس المقاطع للمصحف والمعيار الحاليين…</>}
          </div> :
          <div key={JSON.stringify([q,activeMushaf,activeProfile.hash])}>
            <WindowResults index={index} q={q} split={split} open={onOpenInReader} onAnalogues={onAnalogues}/>
          </div>}
        <details className="pw-method"><summary>كيف حُسبت هذه النتيجة؟</summary>
          <p>{activeProfile.name} · نقرأ الآيات المرقّمة بترتيب المصحف دون إضافة بسملات مستقلة.
            {q.scope === 'joined' ? ' يمكن أن ينتهي المقطع في سورة أخرى.' : ' يتوقف البحث عند نهاية كل سورة.'}</p>
          <p>تبدأ النافذة وتنتهي عند حدود الوحدة المختارة. في قياس الحروف يمكن أن يقع الطرف داخل كلمة.
            يعاد البحث عند تغيير المعيار أو المصحف، وتُحفظ جميع المواضع المتعادلة ولو تداخلت.</p>
          {q.mode === 'unique' && <p>يتكرر اللفظ عندما تتطابق صيغته بعد تطبيع L3، دون إرجاع الكلمات إلى جذورها.</p>}
          {q.mode === 'initials' && <p>نبحث عن حروف الفواتح في أي كلمة من المقطع، وفق فئات الحروف في المعيار الحالي، دون اشتراط ورود الفواتح نفسها.</p>}
          {usesEndings(q.mode) && <p>نميّز آخر حرف محسوب في الرسم عن حرف الروي عند الوقف وعن النمط الصوتي الدقيق.
            نطلب آيتين على الأقل للاتفاق وأربعًا للتناوب (أ ب أ ب)، ويجوز أن يمتد التناوب بعد ذلك بعدد فردي.
            تقطع النهاية غير المصنفة السلسلة.</p>}
        </details>
      </div>
    </div>
  </section>;
}
