import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { WHOLE_QURAN_RESULTS_PAGE_SIZE as pageSize } from '../utils/readerWholeQuranSearch';
import { formatSurahName } from '../utils/arabic';
import { Original } from './design/Frame';
import { Verse } from './design/Verse';
import type { Reply, Results, Row } from './search';

type State = Reply['outcome'] | { status: 'pending'; raw: string } | { status: 'idle' };

function useSearch() {
  const [state, setState] = useState<State>({ status: 'idle' });
  const sequence = useRef(0);
  const worker = useRef<Worker | null>(null);

  function clear() {
    ++sequence.current;
    setState({ status: 'idle' });
  }
  function run(raw: string) {
    const id = ++sequence.current;
    setState({ status: 'pending', raw });
    function fail() {
      if (sequence.current !== id) return;
      worker.current?.terminate();
      worker.current = null;
      setState({ status: 'error', raw });
    }
    try {
      const engine = worker.current ??= new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
      engine.onerror = fail;
      engine.onmessageerror = fail;
      engine.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (sequence.current === data.id && data.outcome.raw === raw) setState(data.outcome);
      };
      engine.postMessage({ id, raw });
    } catch {
      fail();
    }
  }
  useEffect(() => () => worker.current?.terminate(), []);
  return { state, run, clear };
}

function Query({ raw }: { raw: string }) {
  return <>«<bdi dir="auto" className="p2-raw">{raw}</bdi>»</>;
}

function Method({ results }: { results?: Results }) {
  const example = results?.rows.find(r => r.spans.length > 1) ?? results?.rows[0];
  return (
    <details className="p2-method">
      <summary>كيف حُسبت النتائج؟</summary>
      <p>يفحص البحث الآيات المرقّمة في مصحف حفص بالعدّ الكوفي. تدخل بسملة الفاتحة ضمن الآيات، ولا تُضاف بسملات افتتاح السور غير المرقّمة.</p>
      <p>يُطبّق المحرّك قواعد البحث الإملائي على النص للمقارنة، ويعرض الشاهد برسمه العثماني الأصلي. يوحّد صور الألف مع إبقاء كراسي الهمزة متميزة، ويفرّق بين التاء المربوطة والهاء، وبين الألف المقصورة والياء. يقيّد الضبط الذي تكتبه المطابقة، ويمكن ترك الحرف بلا ضبط.</p>
      <p>قد تطابق الكلمة جزءًا من كلمة أطول. أضف مسافة في النهاية لاشتراط نهاية الكلمة دون اشتراط بدايتها. تفصل العلامة <bdi>/</bdi> بين بدائل البحث، وتؤثر المسافة في آخر الاستعلام في البديل الأخير وحده.</p>
      <p>يُحسب كل تطابق لكل بديل. تُدمج المجالات المتداخلة داخل الآية في موضع واحد، وتبقى المجالات المتجاورة منفصلة. تُحسب الآية مرة واحدة مهما تكرر اللفظ فيها.</p>
      {example && <p>في الآية {example.number} من {formatSurahName(example.name)} يبلغ عدد المطابقات {example.spans.length}، وتدخل الآية مرة واحدة في مجموع الآيات.</p>}
      <p className="p2-meta">للقواعد التفصيلية والمعادلات والمصادر افتح «المرجع المنهجي» من الشريط العلوي في <Original>الواجهة الحالية</Original>.</p>
    </details>
  );
}

function Totals({ results }: { results: Results }) {
  const { raw, matches, verses, unique, bounded, multiple } = results;
  return (
    <section className="p2-results" aria-label="خلاصة البحث">
      <h2>نتائج <Query raw={raw} /></h2>
      <div className="p2-total p2-row">
        <span>المواضع الفريدة <strong data-total="unique">{unique}</strong></span>
        <span>الآيات <strong data-total="verses">{verses}</strong></span>
        <span>المطابقات <strong data-total="matches">{matches}</strong></span>
        {unique === 1 && <span className="p2-fact">موضع واحد ضمن النطاق المحدد</span>}
      </div>
      <p className="p2-meta">تُدمج المطابقات المتداخلة في موضع واحد داخل الآية. <span className="p2-together">لا استبعادات.</span></p>
      {bounded && <p className="p2-meta">المسافة الأخيرة تشترط نهاية الكلمة {multiple ? 'للبديل الأخير فقط' : ''} عند <Query raw={bounded} />.</p>}
      {matches > unique && <p><span className="p2-note">تداخلت بعض المطابقات، لذا قلّ عدد المواضع عن عدد المطابقات.</span></p>}
      {!verses && <p>لا توجد آيات مطابقة. جرّب تغيير الضبط أو المسافة الأخيرة.</p>}
    </section>
  );
}

function Context({ row, raw, back }: { row: Row; raw: string; back: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    button.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section aria-label="سياق الآية" onKeyDown={e => { if (e.key === 'Escape') back(); }}>
      <button className="p2-return" ref={button} onClick={back}><ArrowRight size={18} aria-hidden="true" />العودة إلى النتائج</button>
      <h1>{formatSurahName(row.name)}</h1>
      <p className="p2-meta">حفص عن عاصم · العدّ الكوفي · سياق <Query raw={raw} /></p>
      <ol className="p2-list p2-results">
        {row.neighbors.map(ayah => {
          const selected = ayah.numberInSurah === row.number;
          return (
            <li key={ayah.numberInSurah} data-verse={ayah.numberInSurah}
              className={selected ? 'p2-verse p2-focus' : 'p2-verse'} aria-current={selected || undefined}>
              <header className="p2-meta p2-row">الآية {ayah.numberInSurah}{selected && <strong>موضع الشاهد</strong>}</header>
              <Verse text={ayah.textUthmani} spans={selected ? row.spans : undefined} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function SearchView() {
  const { state, run, clear } = useSearch();
  const [draft, setDraft] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [selected, setSelected] = useState<Row | null>(null);
  const origin = useRef<{ button: HTMLButtonElement; y: number } | null>(null);
  const results = state.status === 'ready' ? state : undefined;

  useEffect(() => {
    const restore = () => setSelected(null);
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    window.addEventListener('popstate', restore);
    return () => {
      window.removeEventListener('popstate', restore);
      history.scrollRestoration = previous;
    };
  }, []);
  useLayoutEffect(() => {
    if (selected || !origin.current) return;
    const { button, y } = origin.current;
    origin.current = null;
    window.scrollTo(0, y);
    button.focus({ preventScroll: true });
  }, [selected]);

  function execute(raw: string) {
    setDraft(raw);
    setLimit(pageSize);
    run(raw);
  }

  return (
    <>
      {selected && results && <Context row={selected} raw={results.raw} back={() => history.back()} />}
      <div hidden={!!selected}>
        <form role="search" autoComplete="off" onSubmit={event => { event.preventDefault(); execute(draft); }}>
          <h1><label htmlFor="p2-query">البحث في القرآن</label></h1>
          <div className="p2-query">
            <input type="text" id="p2-query" dir="rtl" inputMode="search" enterKeyHint="search" autoComplete="off"
              spellCheck={false} placeholder="اكتب كلمة أو عبارة" value={draft}
              aria-invalid={state.status === 'invalid'} aria-describedby="p2-settings p2-status"
              onChange={e => { setDraft(e.target.value); clear(); }} />
            <button className="p2-primary" type="submit"><Search size={19} aria-hidden="true" />ابحث</button>
          </div>
          <div className="p2-row p2-meta p2-examples">
            جرّب
            {['العسر', 'ذلك الكتاب', 'دكا'].map(term =>
              <button type="button" key={term} onClick={() => execute(term)}>{term}</button>
            )}
          </div>
          <div id="p2-settings" className="p2-settings p2-meta">
            <strong>حفص عن عاصم · العدّ الكوفي · القرآن كاملًا · <span className="p2-together">بحث إملائي جزئي</span></strong>
            <p>تُوحَّد الألفات ويُراعى الضبط المكتوب. المسافة الأخيرة تشترط نهاية الكلمة. افصل بين البدائل بعلامة <bdi>/</bdi></p>
            <p>هذه القواعد ثابتة في المعاينة.</p>
          </div>
        </form>
        <div id="p2-status" role="status" aria-live="polite" aria-atomic="true">
          {state.status === 'pending' && <p className="p2-results">جارٍ البحث عن <Query raw={state.raw} />…</p>}
          {state.status === 'invalid' && <p className="p2-results">{state.message}</p>}
          {state.status === 'error' && <p className="p2-results p2-error">تعذّر إتمام البحث. أعد المحاولة أو افتح الواجهة الحالية.</p>}
          {results && <Totals results={results} />}
        </div>
        <Method results={results} />
        {results && results.verses > 0 && (
          <>
            <ol className="p2-list" aria-label="آيات البحث">
              {results.rows.slice(0, limit).map(row => (
                <li key={row.key} id={`ayah-${row.surah}-${row.number}`} className="p2-verse">
                  <header className="p2-row p2-between p2-meta">
                    <h2 className="p2-ref">{formatSurahName(row.name)} · الآية {row.number}</h2>
                    <button aria-label={`السياق، ${formatSurahName(row.name)}، الآية ${row.number}`}
                      onClick={event => {
                        origin.current = { button: event.currentTarget, y: window.scrollY };
                        history.pushState({ context: true }, '');
                        setSelected(row);
                      }}>السياق</button>
                  </header>
                  <Verse text={row.ayah.textUthmani} spans={row.spans} />
                </li>
              ))}
            </ol>
            {limit < results.verses && <button className="p2-more" onClick={() => setLimit(n => n + pageSize)}>
              عرض المزيد (المعروض {limit} من {results.verses})
            </button>}
          </>
        )}
        <footer className="p2-footer p2-meta">
          للبحث المتقدّم وتغيير الإعدادات افتح «قراءة المصحف» في <Original>الواجهة الحالية</Original>.
        </footer>
      </div>
    </>
  );
}
