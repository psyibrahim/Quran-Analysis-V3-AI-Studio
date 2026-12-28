import { ArrowUpLeft, BookOpen, Check, Fingerprint, X } from 'lucide-react';
import type { QuranSurahCorpus } from '../../types';
import { normalizeSearchWord, verseAt, witnessParts, type DiscoveryRow } from './discoveryIndex';
import { describe, type Query, type Result } from './queries';

export const shortName = (name: string) => name.replace(/^(?:سُورَةُ|سورة)\s+/, '');

function Center({ row, unit }: { row: DiscoveryRow; unit: string }) {
  const { first, last, tokens, before, after, start, end } = row.center;
  const half = Math.floor(row.words / 2);
  const width = Math.max(before, after, 1);
  const even = first !== last;
  return <section className="fd-center" aria-label="ميزان نصفي السورة">
    <div className="fd-center-title">{even ? 'بين ' + (unit === 'كلمة' ? 'الكلمتين' : 'الوحدتين') + ' ' + first + ' و' + last
      : 'في ' + (unit === 'كلمة' ? 'الكلمة' : 'الوحدة') + ' رقم ' + first}</div>
    <div className="fd-axis">
      {even ? <><b>{tokens[0]}</b><i/><b>{tokens[1]}</b></> : <b>{tokens[0]}</b>}
    </div>
    <div className="fd-sides">
      {[before, after].map((letters, i) => <div key={i}>
        <span className="fd-track"><i style={{ width: (100 * letters / width) + '%' }}/></span>
        <span>{even ? (i === 0 ? 'النصف الأول' : 'النصف الثاني') : (i === 0 ? 'قبلها' : 'بعدها')}</span>
        <strong>{half} {unit} · {letters} حرفًا</strong>
      </div>)}
    </div>
    <p>{before === after ? 'يتطابق المنتصفان' : 'فرق الجانبين ' + Math.abs(before - after) + ' من الحروف'}
      {' · '}{even ? 'الحد بعد الحرف ' + before : 'حروف الوسط من ' + start + ' إلى ' + end}</p>
  </section>;
}

interface Props {
  onAnalogues?: (query:import('../relations/model').Query) => void;
  result: Result;
  peer?: Result;
  peerTitle: string;
  query: Query;
  split: boolean;
  chapter: QuranSurahCorpus;
  onOpenInReader: (surah: number, verse?: number) => void;
  onSelectSurah: (surah: number) => void;
}

export function Evidence({ result, peer, peerTitle, query, split, chapter, onOpenInReader, onSelectSurah, onAnalogues }: Props) {
  const { row, checks } = result;
  const unit = split ? 'وحدة' : 'كلمة';
  const has = (field: string) => query.rules.some(r => r.field === field || r.compare === field);
  const middle = has('gap');
  const position = checks.find(c => c.passed && c.word)?.word ?? checks.find(c => c.word)?.word;
  const verse = position ? verseAt(row, position) : middle ? verseAt(row, row.center.first) : 1;
  const lastVerse = !position && middle ? verseAt(row, row.center.last) : verse;
  const axisOnly = middle && checks.length === 1 && query.rules[0].op === 'eq' &&
    !query.rules[0].compare && Number(query.rules[0].value) === 0;
  return <article className="fd-proof fd-panel">
    <header className="fd-line">
      <div className="fd-row-title"><span className="fd-seal">{row.number}</span>
        <h3>{row.name}</h3><small>{row.meccan ? 'مكية' : 'مدنية'}</small></div>
      <span className={'fd-badge ' + (result.matches ? '' : 'fd-miss')}>
        {result.matches ? <Check size={16}/> : <X size={16}/>}
        {result.matches ? 'مطابقة' : 'غير مطابقة'}
      </span>
    </header>
    <div className="fd-metrics">
      <span><b>{row.verses}</b> آية</span>
      <span><b>{row.words}</b> {unit}</span>
      <span><b>{row.chars}</b> حرفًا</span>
    </div>
    {middle && <Center row={row} unit={unit}/>}
    {!axisOnly && <div className="fd-checks">
      {checks.map((test, i) => {
        const r = query.rules[i];
        const positions = r.field === 'form' ? row.forms.get(normalizeSearchWord(r.term)) : undefined;
        return <div key={i}>
          <div className="fd-check">
            {test.passed ? <Check aria-label="تحقق" size={18}/> : <X aria-label="لم يتحقق" size={18} className="fd-cross"/>}
            <span>{describe(r, split)}{r.compare && ' (' + test.target + ')'}</span>
            <b>{test.actual ?? 'لم يرد'}</b>
          </div>
          {positions && <small>المواضع {positions.slice(0, 10).join('، ')}{positions.length > 10 && ' …'}</small>}
        </div>;
      })}
    </div>}
    {(has('absent') || has('letter')) && <div className="fd-letters">
      <strong>{row.absent.length ? 'الحروف الغائبة' : 'جميع فئات الحروف حاضرة'}</strong>
      {row.absent.map(l => <span key={l}>{l}</span>)}
    </div>}
    {has('endings') && <p className="fd-hint">النهايات الصوتية الدقيقة　{row.endings.join('، ')}</p>}
    {(has('unique') || has('repeated')) && <p className="fd-hint">الصيغ المختلفة {row.unique}　·　الصيغ التي وردت أكثر من مرة {row.repeated}</p>}
    {peer && <div className="fd-peer">
      <b>{peerTitle}　·　{peer.matches ? 'مطابقة' : 'غير مطابقة'}</b>
      <span>{peer.row.verses} آية · {peer.row.words} {unit} · {peer.row.chars} حرفًا</span>
      {middle && <span>{peer.row.center.tokens.join(' ')}　·　{peer.row.center.before} مقابل {peer.row.center.after} حرفًا</span>}
      {!axisOnly && <span>قيم الشروط بالترتيب　{peer.checks.map(c => c.actual ?? 'لم يرد').join('، ')}</span>}
    </div>}
    {(middle || position !== undefined) && <div className="fd-witness">
      {chapter.ayahs.slice(verse - 1, lastVerse).map(a => <div key={a.numberInSurah}>
        <small>الآية {a.numberInSurah}{position && '　·　الموضع ' + position + ' من بداية السورة'}</small>
        <p>{witnessParts(a.textUthmani || a.textSimple, row, a.numberInSurah,
          position ? [position] : [row.center.first, row.center.last]
        ).map(({ token, marked }, i) => marked ? <mark key={i}>{token}</mark> : token)}</p>
      </div>)}
    </div>}
    <div className="fd-line fd-foot">
      {onAnalogues && !!row.absent.length && <button className="fd-text" onClick={()=>onAnalogues({kind:'cover',chapter:row.number,rules:[]})}>أين تجتمع حروفها الغائبة؟</button>}
      <button className="fd-action" onClick={() => onOpenInReader(row.number, verse)}><BookOpen size={17}/> قراءة في المصحف <ArrowUpLeft size={15}/></button>
      <button className="fd-text" onClick={() => onSelectSurah(row.number)}><Fingerprint size={18}/> بصمة السورة</button>
    </div>
  </article>;
}
