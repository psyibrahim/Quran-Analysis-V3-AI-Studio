import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, RotateCcw } from 'lucide-react';
import { locate, type PassageIndex, type Unit } from './passageIndex';
import { address, PassageText, WordAddress, type Reader } from './PassageText';
import { inspectWindow, isShortest, searchWindows, unitOf, usesEndings, type WindowQuery } from './windowSearch';

interface Props {
  onAnalogues?: (query:import('../relations/model').Query)=>void;
  index: PassageIndex;
  q: WindowQuery;
  split: boolean;
  open: Reader;
}

function countText(n: number, unit: Unit, split: boolean) {
  const names = unit === 'letter' ? ['حرفًا','حروف'] : unit === 'verse' ? ['آية','آيات']
    : split ? ['وحدة','وحدات'] : ['كلمة','كلمات'];
  return n + ' ' + names[Number(n % 100 >= 3 && n % 100 <= 10)];
}

export function WindowResults({ index, q, split, open, onAnalogues }: Props) {
  const ranked = useMemo(() => searchWindows(index, q), [index, q]);
  const [rank, setRank] = useState(0);
  const [occurrence, setOccurrence] = useState(0);
  const [manual, setManual] = useState<number | null>(null);
  const best = ranked[rank];
  if (!best) return <div className="pw-empty pw-card" role="status">
    {q.mode === 'diversity' ? 'النافذة أطول من النص المتاح. قلّل عدد الكلمات أو غيّر النطاق.'
      : 'لا يوجد مقطع يحقق هذا الشرط في النطاق المحدد. جرّب نطاقًا أوسع أو شرطًا آخر.'}
  </div>;

  const winner = best.starts[occurrence];
  const unit = unitOf(q);
  const start = manual ?? winner, end = start + best.length;
  const first = locate(index, unit, start);
  const last = locate(index, unit, end - 1, true);
  const view = inspectWindow(index, q, start, end);
  const maximum = best.high - best.length;
  const isDiverse = q.mode === 'diversity';
  const localBest = view.valid && (!isDiverse || view.diversity === best.score);
  const globalBest = localBest && best.score === ranked[0].score;
  // The same optimum can occur repeatedly within one chapter and across chapters.
  const tied = ranked.filter(r => r.score === best.score);
  const count = tied.reduce((sum, r) => sum + r.starts.length, 0);
  const current = tied.slice(0, tied.indexOf(best)).reduce((sum, r) => sum + r.starts.length, occurrence);
  function stepTie(step: number) {
    const next = occurrence + step;
    if (next < 0) {
      setRank(rank - 1);
      setOccurrence(ranked[rank - 1].starts.length - 1);
    } else if (next === best.starts.length) {
      setRank(rank + 1);
      setOccurrence(0);
    } else setOccurrence(next);
    setManual(null);
  }
  const moved = winner !== start;
  const score = isDiverse ? view.diversity : best.length;
  const withUnit = (n: number) => isDiverse ? countText(n, 'letter', split) + (n >= 3 && n <= 10 ? ' مختلفة' : ' مختلفًا')
    : countText(n, unit, split);
  const label = withUnit(score).slice(String(score).length + 1);
  const isShort = isShortest(q.mode);
  const symbol = (i: number) => index.alphabet[i];
  const descriptor = isDiverse ? 'الأكثر تنوعًا' : isShort ? 'الأقصر' : 'الأطول';
  const status = !view.valid ? 'الشرط غير متحقق' : globalBest ? descriptor + ' في النطاق' :
    localBest ? descriptor + ' في السورة' : 'نافذة للمقارنة';
  const step = unit === 'letter' ? 'حرف' : unit === 'verse' ? 'آية' : split ? 'وحدة' : 'كلمة';
  const meter = view.to - view.from;
  const text = (() => {
    if (isShort) {
      if (view.missing.length) return 'الحروف الناقصة: ' + view.missing.map(symbol).join('، ');
      return 'اكتملت الحروف المطلوبة (' + view.target.length + ')';
    }
    if (q.mode === 'absent') return 'تكرار «' + q.excluded + '» في المقطع: ' + view.counts[view.target[0]];
    if (q.mode === 'unique') return view.valid ? 'كل صيغة وردت مرة واحدة' : 'صيغ متكررة: ' + view.repeated.join('، ');
    if (isDiverse) return 'تنوّع الحروف: ' + score + ' من ' + index.alphabet.length + ' · أفضل نتيجة في النطاق ' + ranked[0].score;
    if (!view.valid) return q.mode === 'alternate' ? 'انقطع التناوب بين الفاصلتين' : 'تغيّرت نهاية الآيات';
    return q.mode === 'same' ? 'النهاية المشتركة «' + view.endings[0] + '»'
      : 'تتناوب «' + view.endings[0] + '» و«' + view.endings[1] + '»';
  })();

  return <>
    <section className="pw-card pw-result">
      <div className="pw-row pw-ranking">
        {ranked.length > 1 ?
          <select aria-label="أفضل مقطع في كل سورة" value={rank} onChange={e => {
            setRank(Number(e.target.value)); setOccurrence(0); setManual(null);
          }}>
            {ranked.map((r,i) => <option key={r.chapter} value={i}>
              {i+1}. {index.chapters.find(c => c.number === r.chapter)?.name} · {withUnit(r.score)}{r.starts.length > 1 ? ' × ' + r.starts.length : ''}
            </option>)}
          </select> : <strong>{q.scope === 'joined' ? 'المصحف متصلًا' : 'نتيجة البحث'}</strong>}
        {count > 1 ? <div className="pw-pager">
          <button className="pw-icon" disabled={!current} aria-label="المقطع المتعادل السابق"
            onClick={() => stepTie(-1)}><ChevronRight size={17}/></button>
          <span>الموضع {current + 1} من {count}</span>
          <button className="pw-icon" disabled={current === count - 1} aria-label="المقطع المتعادل التالي"
            onClick={() => stepTie(1)}><ChevronLeft size={17}/></button>
        </div> : <small>{rank === 0 ? 'أفضل نتيجة في موضع واحد' : 'موضع واحد بهذا القياس'}</small>}
      </div>
      <div className="pw-display" data-valid={view.valid}>
        <div className="pw-endpoint">
          <span>البداية</span>
          <b>{address(index,first)}</b>
          <WordAddress point={first} unit={unit} split={split}/>
        </div>
        <div className="pw-score">
          <small>{status}</small>
          <div><b>{score}</b> {label}</div>
          <span>{unit !== 'word' || isDiverse ? countText(last.word-first.word+1,'word',split) : countText(last.verse-first.verse+1,'verse',split)}
            {' · '}{unit === 'letter' ? countText(last.verse-first.verse+1,'verse',split) : countText(meter,'letter',split)}</span>
        </div>
        <div className="pw-endpoint">
          <span>النهاية</span>
          <b>{address(index,last)}</b>
          <WordAddress point={last} unit={unit} split={split}/>
        </div>
      </div>
      <div className="pw-controls">
        <div className="pw-row">
          <strong>حرّك النافذة</strong>
          {moved ? <button className="pw-link" onClick={() => setManual(null)}><RotateCcw size={15}/> العودة للنتيجة</button>
            : <small>خطوة واحدة = {step}</small>}
        </div>
        <div className="pw-slider">
          <button className="pw-icon" aria-label="تحريك النافذة للخلف" title="العودة خطوة" disabled={start <= best.low}
            onClick={() => setManual(start - 1)}><ChevronRight size={19}/></button>
          <div className="pw-rail">
            <span style={{ insetInlineStart: (start - best.low) * 100 / (best.high - best.low) + '%', width: best.length * 100 / (best.high - best.low) + '%' }}/>
            <input type="range" aria-label="بداية النافذة" min={best.low} max={maximum} value={start} disabled={maximum === best.low}
              aria-valuetext={address(index,first) + ' إلى ' + address(index,last)}
              onChange={e => setManual(Number(e.target.value))}/>
          </div>
          <button className="pw-icon" aria-label="تحريك النافذة للأمام" title="التقدّم خطوة" disabled={start >= maximum}
            onClick={() => setManual(start + 1)}><ChevronLeft size={19}/></button>
        </div>
      </div>
      <div className="pw-finding" role="status" data-valid={view.valid}>
        {view.valid ? <CheckCircle2 size={17}/> : <CircleAlert size={17}/>}
        <span>{text}</span>
        {isShort && view.valid && best.length > 1 && !!view.loseFirst.length && !!view.loseLast.length &&
          <small>بحذف أول {step} يغيب «{view.loseFirst.join('، ')}»، وبحذف آخر {step} يغيب «{view.loseLast.join('، ')}».</small>}
      </div>
      <div key={start}><PassageText {...{index, first, last, unit, split, endings:view.endings, open}}/></div>
      {onAnalogues && unit==='word' && q.mode==='absent' && typeof q.scope!=='number' &&
        <button className="pw-link" onClick={()=>onAnalogues({kind:'gap',letter:q.excluded,joined:q.scope==='joined',rules:[]})}>قارن أطول غياب بسائر الحروف</button>}
      {onAnalogues && isDiverse && first.chapter===last.chapter &&
        <button className="pw-link" onClick={()=>onAnalogues({kind:'window',width:q.width,
          rules:first.chapter===first.wordInVerse && first.chapter===view.diversity ?
            [{a:'s',op:'eq',b:'i'},{a:'i',op:'eq',b:'k'}] : [{a:'k',op:'eq',b:view.diversity}]})}>ابحث عن نظائر هذا المقطع</button>}
      {!usesEndings(q.mode) && q.mode !== 'unique' && <details className="pw-stats" open={q.mode === 'initials'}>
        <summary>توزيع الحروف · {view.diversity} من {index.alphabet.length}</summary>
        <div className="pw-chips">{index.alphabet.map((c, i) =>
          <span key={i} data-wanted={view.target.includes(i)} data-zero={view.counts[i] === 0}>
            {c}<small>{view.counts[i]}</small>
          </span>)}</div>
      </details>}
    </section>
    {ranked.length > 1 && <p className="pw-hint">مرتّبة حسب {isDiverse ? 'التنوّع' : 'طول المقطع'} · تحقّق الشرط في {ranked.length} سورة. اختر سورة من قائمة النتائج لعرض أفضل مقطع فيها.</p>}
  </>;
}
