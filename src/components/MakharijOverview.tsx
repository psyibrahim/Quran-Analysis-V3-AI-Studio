import React, { useMemo, useState } from 'react';
import { BookOpen, ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronRight, ScanLine } from 'lucide-react';
import {
  BAYNIYYAH_CONSONANTS, HALQ_CONSONANTS, HAMS_CONSONANTS, ISTIILA_CONSONANTS,
  ITBAQ_CONSONANTS, LISAN_CONSONANTS, QALQALAH_INTRINSIC_CONSONANTS, SAFEER_CONSONANTS,
  SHAFATAN_CONSONANTS, SHIDDAH_CONSONANTS,
  type OperationalConsonant28, type PhoneticRadarAndMakharijViewModel,
  type PhoneticRadarSideMetrics, type PhoneticRadarAxisItem,
} from '../utils/phoneticRadarAdapter';
import type { PhoneticUnitExplorerRecord } from '../utils/phoneticUnitsAdapter';
import { MakharijMap, type Region } from './MakharijMap';

const consonants = { halq: HALQ_CONSONANTS, lisan: LISAN_CONSONANTS, shafatan: SHAFATAN_CONSONANTS };

function traitsOf(letter: OperationalConsonant28) {
  return [
    SHIDDAH_CONSONANTS.includes(letter) ? 'الشدة' : BAYNIYYAH_CONSONANTS.includes(letter) ? 'التوسط' : 'الرخاوة',
    HAMS_CONSONANTS.includes(letter) ? 'الهمس' : 'الجهر',
    ISTIILA_CONSONANTS.includes(letter) ? 'الاستعلاء' : 'الاستفال',
    ITBAQ_CONSONANTS.includes(letter) ? 'الإطباق' : 'الانفتاح',
    SAFEER_CONSONANTS.includes(letter) && 'الصفير',
    QALQALAH_INTRINSIC_CONSONANTS.includes(letter) && 'من حروف القلقلة',
  ].filter(Boolean).join(' · ');
}

function regionLetters(region: Exclude<Region, 'khayshoom'>, metrics: PhoneticRadarSideMetrics) {
  const { jawf, lisan, shafatan } = metrics.makharij;
  if (region === 'jawf') return [
    { glyph: 'ا', count: jawf.alifCount, detail: 'ألف مدية' },
    { glyph: 'و', count: jawf.wawCount, detail: 'واو مدية' },
    { glyph: 'ي', count: jawf.yaaCount, detail: 'ياء مدية' },
  ];
  return consonants[region].map(glyph => {
    const count = metrics.effectiveConsonantCounts[glyph];
    const leen = glyph === 'ي' ? lisan.leenYaaCount : glyph === 'و' ? shafatan.leenWawCount : null;
    return {
      glyph, count: count + (leen ?? 0),
      detail: (leen === null ? '' : `صامتة ${count} · ليّنة ${leen} | صفات الصامتة · `) + traitsOf(glyph),
    };
  });
}

interface EvidenceControls {
  units?: PhoneticUnitExplorerRecord[];
  toggle: () => void;
  open: (verse: number) => void;
}

// Keep repeated words at different positions separate. One word can contain
// several matching units, e.g. both halves of a geminated consonant.
function matchingWords(units: PhoneticUnitExplorerRecord[], region: Region, glyph?: string) {
  const words = new Map<string, { verse: number; text: string; count: number }>();
  for (const unit of units) {
    const { verseNumber, wordIndex, wordText } = unit.position;
    if (!unit.effectiveIsRealized || verseNumber == null) continue;
    if (region === 'khayshoom') {
      if (!unit.nasalOverlay?.hasKhayshoomOverlap) continue;
    } else {
      if (unit.phoneme !== glyph) continue;
      if ((region === 'jawf') !== (unit.effectiveKind === 'long_vowel')) continue;
    }
    const id = verseNumber + '-' + wordIndex;
    const existing = words.get(id);
    if (existing) existing.count++;
    else words.set(id, { verse: verseNumber, text: wordText, count: 1 });
  }
  return [...words.values()];
}

function WordEvidence({ region, glyph, evidence }: {
  region: Region; glyph?: string; evidence: EvidenceControls;
}) {
  const { units, toggle, open } = evidence;
  const words = useMemo(() => units ? matchingWords(units, region, glyph) : [], [units, region, glyph]);
  const [page, setPage] = useState(0);
  React.useEffect(() => setPage(0), [words]);
  const pages = Math.ceil(words.length / 8);
  return <div className="mk-examples">
    <div className="mk-example-head">
      <button type="button" className="mk-action" aria-expanded={!!units} onClick={toggle}>
        <BookOpen size={16}/>{units ? 'إخفاء الشواهد' : 'عرض الشواهد'}<ChevronDown size={15}/>
      </button>
      {units && <span>{words.length} كلمة · اختر كلمة لفتح آيتها في المصحف</span>}
      {units && pages > 1 && <div className="mk-pager">
        <button className="mk-action" type="button" disabled={!page} aria-label="الشواهد السابقة"
          onClick={() => setPage(page - 1)}><ChevronRight size={16}/></button>
        <bdi dir="ltr" aria-live="polite">{page + 1} / {pages}</bdi>
        <button className="mk-action" type="button" disabled={page + 1 >= pages} aria-label="الشواهد التالية"
          onClick={() => setPage(page + 1)}><ChevronLeft size={16}/></button>
      </div>}
    </div>
    {units && <div className="mk-examples-list">
      {words.slice(page * 8, page * 8 + 8).map((word, index) =>
        <button key={index} type="button" onClick={() => open(word.verse)}>
          <span>{word.text}</span>
          <small>آية {word.verse}{word.count > 1 && ` · ×${word.count}`}</small>
        </button>)}
    </div>}
  </div>;
}

interface InspectorControls {
  letter?: string;
  selectLetter: (letter: string) => void;
  evidence: EvidenceControls;
}

function LetterInspector({ region, metrics, name, letter, selectLetter, evidence }: InspectorControls & {
  region: Exclude<Region, 'khayshoom'>; metrics: PhoneticRadarSideMetrics; name: string;
}) {
  const letters = regionLetters(region, metrics);
  const current = letters.find(item => item.glyph === letter) ??
    letters.reduce((best, item) => item.count > best.count ? item : best);
  return <section className="mk-panel mk-inspector">
    <header>
      <h3>حروف {name}</h3>
      <span>اختر حرفًا لعرض تفاصيله</span>
      <span className="mk-total">{metrics.makharij[region].count} وحدة</span>
    </header>
    <div className="mk-letters">
      {letters.map(item => <button type="button" key={item.glyph} aria-pressed={item === current}
        onClick={() => selectLetter(item.glyph)}>
        <strong>{item.glyph}</strong><bdi>{item.count}</bdi>
      </button>)}
    </div>
    <p aria-live="polite"><strong>«{current.glyph}»</strong> {current.detail}
      {current.count === 0 && <span> · لم يُسجّل بهذا المخرج في السورة</span>}
    </p>
    {current.count > 0 && <WordEvidence region={region} glyph={current.glyph} evidence={evidence}/>}
  </section>;
}

// All axes use the same 0–100 scale, including when changing surah or reading mode.
function TraitsPlot({ axes, compare }: { axes: PhoneticRadarAxisItem[]; compare: boolean }) {
  function point(index: number, radius: number) {
    const angle = index * 2 * Math.PI / axes.length;
    return [200 + radius * Math.sin(angle), 174 - radius * Math.cos(angle)];
  }
  const polygon = (radius: (a: PhoneticRadarAxisItem) => number) =>
    axes.map((a, i) => point(i, radius(a)).join(',')).join(' ');
  return <svg viewBox="0 0 400 350" className="mk-plot" aria-hidden="true">
    {[25, 50, 75, 100].map(r => <polygon key={r} points={polygon(() => r * 1.32)}
      stroke="var(--color-border)" fill="none"/>)}
    {axes.map((axis, i) => {
      const [x, y] = point(i, 132);
      const [tx, ty] = point(i, 155);
      return <g key={axis.id}>
        <path d={`M200 174L${x} ${y}`} stroke="var(--color-border)" />
        <text x={tx} y={ty} dy=".35em" textAnchor="middle" fill="currentColor">{axis.labelArabic}</text>
      </g>;
    })}
    <polygon points={polygon(a => a.surahExactPct * 1.32)} fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="2.5"/>
    {compare && <polygon points={polygon(a => (a.quranExactPct ?? 0) * 1.32)} fill="none" stroke="var(--mk-gold)" strokeWidth="2.5" strokeDasharray="5 4"/>}
    {axes.map((axis, i) => {
      const [x, y] = point(i, axis.surahExactPct * 1.32);
      return <circle key={axis.id} cx={x} cy={y} r={4} fill="currentColor" stroke="var(--color-surface)" />;
    })}
  </svg>;
}

export function MakharijOverview({ analysis, metrics, name, region, select, letter, selectLetter, evidence }: InspectorControls & {
  analysis: PhoneticRadarAndMakharijViewModel; metrics: PhoneticRadarSideMetrics;
  name: string; region: Region; select: (id: Region) => void;
}) {
  const { denominators: d, hamzaBreakdown: hamza, makharij: { jawf }, separateIndicators: { leen, khayshoom: nasal } } = metrics;
  const quran = analysis.corpusStatus.isAvailable ? analysis.quranAverage : null;
  const waqf = analysis.appliedContext.radarPauseMode === 'verse_endings';
  const strength = analysis.radarAxes.filter(a => a.id === 'shiddah' || a.id === 'bayniyyah' || a.id === 'rakhawah');
  const active = analysis.makharijBars.find(bar => bar.id === region);
  const inspector = React.useRef<HTMLDivElement>(null);
  return <>
    <div className="mk-board">
      <MakharijMap region={region} select={select} inspect={() => {
        inspector.current?.scrollIntoView({ block: 'start' });
        inspector.current?.focus({ preventScroll: true });
      }} summary={active
        ? `${active.labelArabic} · ${active.surahCount} من ${active.surahDenominator} وحدة`
        : `الخيشوم · ${nasal.realizedUnitsCount} من ${nasal.denominatorConsonants} صامتًا`}/>
      <section className="mk-panel mk-distribution" data-testid="makharij-distribution-card">
        <header>
          <h3><ChartNoAxesColumn size={21}/> توزيع المخارج</h3>
          <span className="mk-total">{d.makharijUnits} وحدة نطقية</span>
        </header>
        <div className="mk-key"><span>{name}</span>{quran && <span>متوسط القرآن</span>}</div>
        {analysis.makharijBars.map(bar => <button type="button" key={bar.id}
          data-testid={`makhraj-stat-${bar.id}`} className="mk-row"
          aria-pressed={bar.id === region} onClick={() => select(bar.id)}>
          <strong>{bar.labelArabic}</strong>
          <span className="mk-track" aria-hidden="true">
            <i style={{ width: bar.surahExactPct + '%' }}/>
            {bar.quranPct !== null && <em style={{ insetInlineStart: bar.quranPct + '%' }}/>}
          </span>
          <bdi dir="ltr">{bar.surahPct}%</bdi>
          <small><bdi dir="ltr">{bar.surahCount} / {bar.surahDenominator}</bdi></small>
          <small>{bar.quranPct !== null ? `القرآن: ${bar.quranPct}%` : 'القرآن: غير متاح'}</small>
        </button>)}
        <button type="button" className="mk-nasal" onClick={() => select('khayshoom')}
          data-testid="khayshoom-separate-indicator" aria-pressed={region === 'khayshoom'}>
          <strong>الخيشوم</strong><span>مؤشر متداخل غير حصري</span>
          <bdi dir="ltr">{nasal.realizedUnitsCount} / {nasal.denominatorConsonants}</bdi>
          <strong><bdi dir="ltr">{nasal.overlapPctOfConsonants}%</bdi> من الصوامت</strong>
        </button>
      </section>
    </div>
    <div ref={inspector} tabIndex={-1} className="mk-inspector-anchor">
    {region === 'khayshoom' ?
      <section className="mk-panel mk-inspector" aria-live="polite">
        <h3>الغنّة في النون والميم</h3>
        <p>{nasal.noteArabic}</p>
        <p>{nasal.realizedEventsCount} حدثًا محققًا، منها {nasal.inherentEventsCount} ذاتية و{nasal.contextualRealizedEventsCount} سياقية. عدد الحالات المعلّقة {nasal.pendingContextualCount}.</p>
        <p>تمثّل وحدات الغنّة {nasal.overlapPctOfMakharij}% من وحدات المخارج.
          {quran && ` وفي القرآن تبلغ نسبتها ${quran.separateIndicators.khayshoom.overlapPctOfMakharij}% من المخارج و${quran.separateIndicators.khayshoom.overlapPctOfConsonants}% من الصوامت.`}</p>
        {nasal.realizedUnitsCount > 0 && <WordEvidence region={region} evidence={evidence}/>}
      </section> :
      <LetterInspector region={region} name={active?.labelArabic ?? ''} metrics={metrics}
        letter={letter} selectLetter={selectLetter} evidence={evidence}/>}
    </div>
    <details className="mk-panel mk-fold" data-testid="jawf-leen-breakdown">
      <summary><strong>كيف تُحسب المخارج؟</strong><span>{d.consonantUnits} صامتًا · {jawf.count} مدًّا · {leen.total} لينًا</span><ChevronDown size={17}/></summary>
      <p>حروف المد من الجوف · ألف {jawf.alifCount} · واو مدية {jawf.wawCount} · ياء مدية {jawf.yaaCount}</p>
      <p>حروف اللين · واو {leen.waw} · ياء {leen.yaa} · {leen.percentageOfMakharij}% من المخارج، بمعدل {leen.per100Words} لكل مئة كلمة.</p>
      <p>{leen.noteArabic} {nasal.noteArabic}</p>
      <p data-testid="traits-reading-context-banner">{analysis.riwayahLabelArabic} · {waqf ? 'الوقف على رؤوس الآي (waqf)' : 'الوصل التام (wasl)'} · {analysis.methodologyNotice}</p>
    </details>
    <section className="mk-panel mk-radar" data-testid="traits-radar-card">
      <header>
        <h3><ScanLine size={20}/> رادار صفات ومخارج الحروف الذاتية</h3>
        <div className="mk-key"><span>{name}</span>{quran && <span>متوسط القرآن</span>}</div>
      </header>
      <p>تُحسب الصفات من {d.consonantUnits} وحدة صامتة محققة في السورة
        {quran && ` مقابل ${quran.denominators.consonantUnits} وحدة في المصحف بوضع ${waqf ? 'الوقف' : 'الوصل'}`}.
      </p>
      {!quran && <p data-testid="traits-quran-average-unavailable">المتوسط القرآني غير متاح. {analysis.corpusStatus.unavailableReason}</p>}
      <div className="mk-compare">
        <TraitsPlot axes={analysis.radarAxes} compare={!!quran} />
        <div data-testid="traits-summary-cards">
          {analysis.radarAxes.map(axis => <details key={axis.id} data-testid={`radar-axis-stat-${axis.id}`}>
            <summary><strong>{axis.labelArabic}</strong><bdi dir="ltr">{axis.surahPct}%</bdi>
              <bdi dir="ltr">{axis.surahCount} / {axis.surahDenominator}</bdi>
              <span>{axis.quranPct !== null ? `القرآن: ${axis.quranPct}%` : 'القرآن: غير متاح'}</span><ChevronDown size={15}/>
            </summary>
            <p>{axis.sublabelArabic} · {axis.lettersSummaryArabic}
              {axis.quranCount !== null && <span> · في القرآن <bdi dir="ltr">{axis.quranCount} / {axis.quranDenominator}</bdi></span>}</p>
          </details>)}
        </div>
      </div>
      <div className="mk-strength" data-testid="traits-strength-flow">
        <strong>جريان الصوت</strong>
        <div>{strength.map(a => <i key={a.id} style={{ width: a.surahExactPct + '%' }}/>)}</div>
        {strength.map(a => <span key={a.id}>{a.labelArabic} <bdi dir="ltr">{a.surahPct}%</bdi></span>)}
      </div>
      <p>الأصول الصامتة: {d.sourceConsonantLetters}، منها {d.geminatedSourceLetters} مشدّدًا. بعد فكّ التشديد تصبح {d.engineConsonantUnits} وحدة تضاف إليها همزات الوصل المنطوقة.</p>
      <p>الهمزة المحققة: {hamza.effectiveHamzaCount} ({hamza.standaloneAndChairCount} قطع و{hamza.hamzatWaslRealizedCount} وصل). سقطت {hamza.hamzatWaslDroppedCount} همزة وصل.</p>
    </section>
  </>;
}
