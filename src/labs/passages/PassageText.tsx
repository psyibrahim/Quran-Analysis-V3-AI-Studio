import { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { isGenuineArabicWordToken } from '../../utils/statisticalStandardsEngine';
import { locate, type PassageIndex, type Unit } from './passageIndex';

type Point = ReturnType<typeof locate>;
export type Reader = (chapter: number, verse: number) => void;
export function address(index: PassageIndex, point: Point) {
  return index.chapters.find(s => s.number === point.chapter)?.name + ' · ' + point.number;
}
export function WordAddress({ point, unit, split }: { point: Point; unit: Unit; split: boolean }) {
  if (unit === 'verse') return null;
  return <small>{split ? 'الوحدة ' : 'الكلمة '}{point.wordInVerse}
    {unit === 'letter' && ' · الحرف ' + point.letterInWord + ' «' + point.letter + '»'}</small>;
}

interface Props {
  index: PassageIndex;
  first: Point;
  last: Point;
  unit: Unit;
  split: boolean;
  endings: string[];
  open: Reader;
}

export function PassageText({ index, first, last, unit, split, endings, open }: Props) {
  const { corpus } = useQuranCorpus();
  const [showVerses, setShowVerses] = useState(false);
  const [page, setPage] = useState(0);
  const condensed = !!endings.length && !showVerses;
  const perPage = condensed ? 24 : 12;
  const pages = Math.ceil((last.verse - first.verse + 1) / perPage);
  const start = first.verse + page * perPage;
  const stop = Math.min(last.verse + 1, start + perPage);

  return <section className="pw-text">
    <div className="pw-row">
      <h3>{condensed ? 'أواخر الآيات' : 'نص المقطع'}</h3>
      {!!endings.length && <button className="pw-link" onClick={() => {
        setShowVerses(!showVerses); setPage(0);
      }}>{condensed ? 'عرض الآيات كاملة' : 'عرض أواخر الآيات'}</button>}
      <div className="pw-actions">
        <button className="pw-link" onClick={() => open(first.chapter, first.number)}>
          <BookOpen size={16}/>{first.verse === last.verse ? 'فتح في المصحف' : 'فتح البداية'}
        </button>
        {first.verse !== last.verse && <button className="pw-link" onClick={() => open(last.chapter, last.number)}>فتح النهاية</button>}
      </div>
    </div>
    {(unit === 'letter' || split && unit !== 'verse') && <small>
      يعرض الشاهد الكلمات المكتوبة كاملة. تحدّد إحداثيات الطرفين الجزء المحتسب منها.
    </small>}
    <div className={condensed ? 'pw-tails' : 'pw-verse'}>
      {index.verses.slice(start, stop).map((v, i) => {
        const pos = start + i;
        const chapter = corpus.find(s => s.number === v.chapter)!;
        const ayah = chapter.ayahs[v.number - 1];
        const raw = ayah.textUthmani || ayah.textSimple;
        const title = chapter.name + '، الآية ' + v.number;
        const cross = first.chapter !== last.chapter;
        const number = cross ? v.chapter + ' / ' + v.number : v.number;
        const jump = () => open(v.chapter, v.number);
        if (condensed) {
          const key = endings[pos - first.verse];
          return <button key={pos} title={title} onClick={jump}>
            <small>{number}</small><span>{raw.split(/\s+/).filter(isGenuineArabicWordToken).at(-1)}</span>
            <b data-second={key !== endings[0]}>{key || '—'}</b>
          </button>;
        }
        const from = pos === first.verse ? index.writtenPositions[first.word] : 1;
        const to = pos === last.verse ? index.writtenPositions[last.word] : index.writtenPositions[index.verseWords[pos + 1] - 1];
        // Slice at written word boundaries, keeping Quranic signs and internal spaces.
        const pieces = raw.split(/(\s+)/);
        const words: number[] = [];
        pieces.forEach((part, k) => { if (isGenuineArabicWordToken(part)) words.push(k); });
        const a = from === 1 ? 0 : words[from - 1];
        const b = to === words.length ? pieces.length : words[to - 1] + 1;
        return <span key={pos}>
          {pos === first.verse && from > 1 && <small>… </small>}
          {pieces.slice(a, b).map((piece, k) => {
            const token = a + k;
            const edge = endings.length ? token === words[to - 1]
              : (pos === first.verse && token === words[from - 1]) || (pos === last.verse && token === words[to - 1]);
            return edge ? <mark key={k}>{piece}</mark> : piece;
          })}
          {to < words.length && <small> …</small>}
          {' '}<button className="pw-ayah" title={title} aria-label={'فتح ' + title} onClick={jump}>{number}</button>{' '}
        </span>;
      })}
    </div>
    {pages > 1 && <div className="pw-pager">
      <button className="pw-icon" aria-label="صفحة الآيات السابقة" disabled={!page} onClick={() => setPage(page - 1)}><ChevronRight size={17}/></button>
      <span>صفحة {page + 1} من {pages}</span>
      <button className="pw-icon" aria-label="صفحة الآيات التالية" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronLeft size={17}/></button>
    </div>}
  </section>;
}
