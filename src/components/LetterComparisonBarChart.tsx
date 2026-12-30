import { displayNumber } from '../utils/displayNumber';
import { ResearchLabShell } from './ui/ResearchLabShell';
import React, { useState, useMemo, useEffect } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  ReferenceLine,
  Cell 
} from 'recharts';
import { 
  ArrowLeftRight, 
  BarChart3, 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  Table, 
  ChevronDown
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { ARABIC_LETTER_NAMES, ARABIC_LETTERS, ABJAD_HAWWAZ_LETTERS, getCleanSurahName, formatSurahName } from '../utils/arabic';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { COMPARATOR_PALETTE, ComparatorPaletteEntry } from '../utils/comparatorHelpers';
import type { LettersComparatorExportSnapshot } from '../export/phase11Adapters';

export interface LetterComparisonBarChartProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah?: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  initialSurahA?: number;
  initialSurahB?: number;
  surahANum?: number;
  surahBNum?: number;
  onSurahAChange?: (num: number) => void;
  onSurahBChange?: (num: number) => void;
  onPairChange?: (surahA: number, surahB: number) => void;
  paletteA?: ComparatorPaletteEntry;
  paletteB?: ComparatorPaletteEntry;
  headerControls?: React.ReactNode;
  hideSurahSelectors?: boolean;
  onExportStateChange?: (snapshot: LettersComparatorExportSnapshot) => void;
}

export type ComparisonMetric = 'percentage' | 'count' | 'difference';
export type ComparisonSort = 'hijai' | 'abjadi' | 'diff_desc' | 'surahA_desc' | 'surahB_desc';

/**
 * Calculates Cosine Similarity between two active-category plain percentage vectors
 */
function calculateVectorCosineSimilarity(
  vecA: Record<string, number>,
  vecB: Record<string, number>,
  letters: string[]
): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (const letter of letters) {
    const a = vecA[letter] || 0;
    const b = vecB[letter] || 0;
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return Number((dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
}

export const LetterComparisonBarChart: React.FC<LetterComparisonBarChartProps> = ({
  surahs,
  letterStats,
  initialSurahA = 1,
  initialSurahB = 112,
  surahANum: propSurahANum,
  surahBNum: propSurahBNum,
  onSurahAChange,
  onSurahBChange,
  onPairChange,
  paletteA,
  paletteB,
  headerControls,
  hideSurahSelectors = false,
  onSelectSurah,
  onOpenInReader,
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();

  const [internalSurahA, setInternalSurahA] = useState<number>(initialSurahA);
  const [internalSurahB, setInternalSurahB] = useState<number>(initialSurahB);

  useEffect(() => {
    if (initialSurahA) setInternalSurahA(initialSurahA);
  }, [initialSurahA]);

  useEffect(() => {
    if (initialSurahB) setInternalSurahB(initialSurahB);
  }, [initialSurahB]);

  const surahANum = propSurahANum !== undefined ? propSurahANum : internalSurahA;
  const surahBNum = propSurahBNum !== undefined ? propSurahBNum : internalSurahB;

  const handleSelectPair = (nextA: number, nextB: number) => {
    if (nextA === nextB) return;
    if (onPairChange) {
      onPairChange(nextA, nextB);
      if (propSurahANum === undefined) setInternalSurahA(nextA);
      if (propSurahBNum === undefined) setInternalSurahB(nextB);
      return;
    }
    setInternalSurahA(nextA);
    setInternalSurahB(nextB);
    if (onSurahAChange) onSurahAChange(nextA);
    if (onSurahBChange) onSurahBChange(nextB);
  };

  const handleUpdateA = (num: number) => {
    if (num === surahBNum) {
      handleSelectPair(surahBNum, surahANum);
      return;
    }
    if (onPairChange) {
      onPairChange(num, surahBNum);
      if (propSurahANum === undefined) setInternalSurahA(num);
      return;
    }
    setInternalSurahA(num);
    if (onSurahAChange) onSurahAChange(num);
  };

  const handleUpdateB = (num: number) => {
    if (num === surahANum) {
      handleSelectPair(surahBNum, surahANum);
      return;
    }
    if (onPairChange) {
      onPairChange(surahANum, num);
      if (propSurahBNum === undefined) setInternalSurahB(num);
      return;
    }
    setInternalSurahB(num);
    if (onSurahBChange) onSurahBChange(num);
  };

  const [selectedMetric, setMetric] = useState<ComparisonMetric>('percentage');
  const [sortOrder, setSortOrder] = useState<ComparisonSort>('hijai');
  const [view, setView] = useState('chart');
  const metric = view === 'delta' ? 'difference' : selectedMetric;
  const [showTable, setShowTable] = useState<boolean>(true);

  // Palette-coordinated colors for Surah A and Surah B (falls back to default pair when standalone)
  const palA = paletteA || COMPARATOR_PALETTE[0];
  const palB = paletteB || COMPARATOR_PALETTE[1];
  const colorA = isLight ? palA.hexLight : paletteA ? palA.hexDark : '#69B9B0';
  const colorB = isLight ? palB.hexLight : palB.hexDark;
  const textClassA = isLight ? palA.textLight : palA.textSub;
  const textClassB = isLight ? palB.textLight : palB.textSub;
  const badgeClassA = isLight ? palA.bgBadgeLight : `border ${palA.bgBadge}`;
  const badgeClassB = isLight ? palB.bgBadgeLight : `border ${palB.bgBadge}`;

  // Quick preset pairs
  const PRESET_PAIRS = [
    { label: 'الفاتحة vs الإخلاص', a: 1, b: 112, desc: 'أم الكتاب مع سورة التوحيد الخالص' },
    { label: 'البقرة vs آل عمران', a: 2, b: 3, desc: 'الزهراوان وأطول سور القرآن' },
    { label: 'الفلق vs الناس', a: 113, b: 114, desc: 'المعوذتان' },
    { label: 'يوسف vs الكهف', a: 12, b: 18, desc: 'درر القصص القرآني' },
    { label: 'الرحمن vs الواقعة', a: 55, b: 56, desc: 'سور الإيقاع والجزاء والنعيم' },
    { label: 'القدر vs العلق', a: 97, b: 96, desc: 'نزول الوحي وليلة القدر' }
  ];

  // Resolve Surah objects
  const surahA = useMemo(() => {
    return surahs.find(s => s.number === surahANum) || surahs[0];
  }, [surahs, surahANum]);

  const surahB = useMemo(() => {
    return surahs.find(s => s.number === surahBNum) || surahs[1] || surahs[0];
  }, [surahs, surahBNum]);

  // Swap function (atomic when onPairChange is provided)
  const handleSwap = () => {
    handleSelectPair(surahBNum, surahANum);
  };

  const letters = useMemo(() => {
    if (letterStats?.letters && letterStats.letters.length > 0) {
      return letterStats.letters;
    }
    const terminalCats = getTerminalCategories(activeProfile);
    return terminalCats.length > 0 ? terminalCats.map(c => c.symbol) : ARABIC_LETTERS;
  }, [letterStats, activeProfile]);

  // Cosine Similarity between the two surahs
  const similarityScore = useMemo(() => {
    if (!surahA || !surahB) return 0;
    return calculateVectorCosineSimilarity(
      surahA.letters.plainPercentages,
      surahB.letters.plainPercentages,
      letters
    );
  }, [surahA, surahB, letters]);

  // Comparison items across active terminal categories
  const comparisonData = useMemo(() => {
    if (!surahA || !surahB) return [];

    const items = letters.map(letter => {
      const name = ARABIC_LETTER_NAMES[letter] || letter;
      const countA = surahA.letters.plainCounts[letter] || 0;
      const pctA = Number((surahA.letters.plainPercentages[letter] || 0).toFixed(2));
      const countB = surahB.letters.plainCounts[letter] || 0;
      const pctB = Number((surahB.letters.plainPercentages[letter] || 0).toFixed(2));
      
      const countDiff = countA - countB;
      const pctDiff = Number((pctA - pctB).toFixed(2));
      const absPctDiff = Math.abs(pctDiff);

      return {
        letter,
        letterName: name,
        letterDisplay: `${letter} (${name})`,
        countA,
        pctA,
        countB,
        pctB,
        countDiff,
        pctDiff,
        absPctDiff,
        favorsSurahA: pctDiff > 0,
        favorsSurahB: pctDiff < 0,
        isEqual: pctDiff === 0,
        // Chart values based on current metric
        valA: metric === 'percentage' ? pctA : countA,
        valB: metric === 'percentage' ? pctB : countB,
        valDiff: pctDiff
      };
    });

    // Apply sorting
    if (sortOrder === 'hijai') {
      return items;
    }
    if (sortOrder === 'abjadi') {
      return [...items].sort((a, b) => {
        const iA = ABJAD_HAWWAZ_LETTERS.indexOf(a.letter);
        const iB = ABJAD_HAWWAZ_LETTERS.indexOf(b.letter);
        const rankA = iA === -1 ? Number.MAX_SAFE_INTEGER : iA;
        const rankB = iB === -1 ? Number.MAX_SAFE_INTEGER : iB;
        if (rankA !== rankB) return rankA - rankB;
        return letters.indexOf(a.letter) - letters.indexOf(b.letter);
      });
    }
    if (sortOrder === 'diff_desc') {
      return [...items].sort((a, b) => b.absPctDiff - a.absPctDiff);
    }
    if (sortOrder === 'surahA_desc') {
      return [...items].sort((a, b) => b.pctA - a.pctA);
    }
    if (sortOrder === 'surahB_desc') {
      return [...items].sort((a, b) => b.pctB - a.pctB);
    }

    return items;
  }, [surahA, surahB, letters, sortOrder, metric]);

  // Statistical extremes
  const statsHighlights = useMemo(() => {
    if (comparisonData.length === 0) return null;

    // Largest deviation favoring Surah A
    const sortedFavorsA = [...comparisonData].sort((a, b) => b.pctDiff - a.pctDiff);
    const topA = sortedFavorsA[0];

    // Largest deviation favoring Surah B
    const sortedFavorsB = [...comparisonData].sort((a, b) => a.pctDiff - b.pctDiff);
    const topB = sortedFavorsB[0];

    // Absent letters in A vs B
    const absentInA = comparisonData.filter(d => d.countA === 0).map(d => d.letter);
    const absentInB = comparisonData.filter(d => d.countB === 0).map(d => d.letter);
    const sharedAbsent = absentInA.filter(l => absentInB.includes(l));

    return {
      topA,
      topB,
      absentInA,
      absentInB,
      sharedAbsent
    };
  }, [comparisonData]);

  // Emit exact live comparison snapshot for unified ExportMenu
  useEffect(() => {
    if (!onExportStateChange || !surahA || !surahB) return;
    onExportStateChange({
      surahA: {
        number: surahA.number,
        name: surahA.name,
        revelationType: surahA.revelationType,
        totalAyahs: surahA.totalAyahs,
        totalWords: surahA.totalWords,
        totalChars: surahA.totalChars,
      },
      surahB: {
        number: surahB.number,
        name: surahB.name,
        revelationType: surahB.revelationType,
        totalAyahs: surahB.totalAyahs,
        totalWords: surahB.totalWords,
        totalChars: surahB.totalChars,
      },
      metric,
      sortOrder,
      similarityScore,
      lettersCount: letters.length,
      rows: comparisonData.map(d => ({
        letter: d.letter,
        letterName: d.letterName,
        countA: d.countA,
        pctA: d.pctA,
        countB: d.countB,
        pctB: d.pctB,
        countDiff: d.countDiff,
        pctDiff: d.pctDiff,
        absPctDiff: d.absPctDiff,
        favorsSurahA: d.favorsSurahA,
        favorsSurahB: d.favorsSurahB,
        isEqual: d.isEqual,
      })),
      highlights: statsHighlights
        ? {
            topA: statsHighlights.topA
              ? {
                  letter: statsHighlights.topA.letter,
                  letterName: statsHighlights.topA.letterName,
                  countA: statsHighlights.topA.countA,
                  pctA: statsHighlights.topA.pctA,
                  countB: statsHighlights.topA.countB,
                  pctB: statsHighlights.topA.pctB,
                  countDiff: statsHighlights.topA.countDiff,
                  pctDiff: statsHighlights.topA.pctDiff,
                  absPctDiff: statsHighlights.topA.absPctDiff,
                  favorsSurahA: statsHighlights.topA.favorsSurahA,
                  favorsSurahB: statsHighlights.topA.favorsSurahB,
                  isEqual: statsHighlights.topA.isEqual,
                }
              : null,
            topB: statsHighlights.topB
              ? {
                  letter: statsHighlights.topB.letter,
                  letterName: statsHighlights.topB.letterName,
                  countA: statsHighlights.topB.countA,
                  pctA: statsHighlights.topB.pctA,
                  countB: statsHighlights.topB.countB,
                  pctB: statsHighlights.topB.pctB,
                  countDiff: statsHighlights.topB.countDiff,
                  pctDiff: statsHighlights.topB.pctDiff,
                  absPctDiff: statsHighlights.topB.absPctDiff,
                  favorsSurahA: statsHighlights.topB.favorsSurahA,
                  favorsSurahB: statsHighlights.topB.favorsSurahB,
                  isEqual: statsHighlights.topB.isEqual,
                }
              : null,
            absentInA: statsHighlights.absentInA,
            absentInB: statsHighlights.absentInB,
            sharedAbsent: statsHighlights.sharedAbsent,
          }
        : null,
    });
  }, [onExportStateChange, surahA, surahB, metric, sortOrder, similarityScore, letters.length, comparisonData, statsHighlights]);

  // Custom Tooltip for Clustered Bar Chart
  const CustomChartTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;

    const data = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className={`p-3.5 rounded-[8px] border shadow-md text-right min-w-[220px] ${
        isLight 
          ? 'bg-[#FAF8F2] text-[#0F1419] border-[#DED8C9]' 
          : 'bg-[#121C1B] text-[#F4F0E7] border-[#33433F]'
      }`}>
        <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2 mb-2">
          <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] text-sm">
            حرف «{data.letter}» — {data.letterName}
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885] dark:text-[#8B9B96]">
            مقارنة تكرار
          </span>
        </div>

        <div className="space-y-1.5 text-xs font-mono">
          <div className={`flex items-center justify-between gap-3 ${textClassA}`}>
            <span className="flex items-center gap-1.5 font-bold">
              <span className={`w-2.5 h-2.5 rounded-full ${palA.dot}`}></span>
              <span>{formatSurahName(surahA.name)} (#{surahA.number}):</span>
            </span>
            <span className="font-bold tabular-nums">
              {metric !== 'count' ? `${data.pctA}%` : `${data.countA} حرف`}
              <span className="text-[10px] text-[#7B8885] mr-1">
                ({metric !== 'count' ? `${data.countA} تكرار` : `${data.pctA}%`})
              </span>
            </span>
          </div>

          <div className={`flex items-center justify-between gap-3 ${textClassB}`}>
            <span className="flex items-center gap-1.5 font-bold">
              <span className={`w-2.5 h-2.5 rounded-full ${palB.dot}`}></span>
              <span>{formatSurahName(surahB.name)} (#{surahB.number}):</span>
            </span>
            <span className="font-bold tabular-nums">
              {metric !== 'count' ? `${data.pctB}%` : `${data.countB} حرف`}
              <span className="text-[10px] text-[#7B8885] mr-1">
                ({metric !== 'count' ? `${data.countB} تكرار` : `${data.pctB}%`})
              </span>
            </span>
          </div>

          <div className="border-t border-[#DED8C9] dark:border-[#33433F] pt-1.5 mt-1.5 flex items-center justify-between text-[11px]">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-bold">الفرق بالنقاط المئوية:</span>
            <span className={`font-bold tabular-nums ${
              data.pctDiff > 0 ? textClassA : data.pctDiff < 0 ? textClassB : 'text-[#7B8885]'
            }`}>
              {data.pctDiff > 0 ? `+${data.pctDiff} لصالح ${formatSurahName(surahA.name)}` :
               data.pctDiff < 0 ? `${data.pctDiff} لصالح ${formatSurahName(surahB.name)}` : 'تساوٍ في النسبة'}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const chart = (
    <div className="overflow-x-auto">
      <div className="w-full h-[290px] sm:h-[340px] select-none" dir="ltr" style={{ minWidth: letters.length * 17 + 64 }}>
        <ResponsiveContainer width="100%" height="100%">
          {metric === 'difference' ? (
            // Difference Delta Bar Chart (Positive/Negative Divergence)
            <BarChart
              data={comparisonData}
              margin={{ top: 12, right: 8, left: 8, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" opacity={isLight ? 0.25 : 0.08} stroke={isLight ? '#DED8C9' : '#33433F'} />
              <XAxis
                reversed interval={0} dataKey="letter"
                tick={{ fill: isLight ? '#0F1419' : '#D1D5DB', fontSize: 13, fontFamily: 'Amiri, Traditional Arabic, serif', fontWeight: 'bold' }}
                dy={5}
              />
              <YAxis width={46} orientation="right"
                tick={{ fill: isLight ? '#53605E' : '#9CA3AF', fontSize: 11, fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
                tickFormatter={(val) => String(val)}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <ReferenceLine y={0} stroke={isLight ? '#B3A897' : '#53605E'} />
              <Bar
                dataKey="valDiff"
                name="الفرق بالنقاط المئوية"
                radius={[3, 3, 0, 0]}
              >
                {comparisonData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.valDiff >= 0 ? colorA : colorB}
                  />
                ))}
              </Bar>
            </BarChart>
          ) : (
            // Standard Clustered Bar Chart (Two bars side-by-side per letter)
            <BarChart
              data={comparisonData}
              margin={{ top: 12, right: 8, left: 8, bottom: 10 }}
              barGap={2}
              barCategoryGap="20%"
            >
              <CartesianGrid strokeDasharray="3 3" opacity={isLight ? 0.25 : 0.08} stroke={isLight ? '#DED8C9' : '#33433F'} />
              <XAxis
                reversed interval={0} dataKey="letter"
                tick={{ fill: isLight ? '#0F1419' : '#D1D5DB', fontSize: 13, fontFamily: 'Amiri, Traditional Arabic, serif', fontWeight: 'bold' }}
                dy={5}
              />
              <YAxis width={46} orientation="right"
                tick={{ fill: isLight ? '#53605E' : '#9CA3AF', fontSize: 11, fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
                tickFormatter={(val) => metric !== 'count' ? `${val}%` : `${val}`}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar
                dataKey="valA"
                name={formatSurahName(surahA.name)}
                fill={colorA}
                radius={[3, 3, 0, 0]}
              />
              <Bar
                dataKey="valB"
                name={formatSurahName(surahB.name)}
                fill={colorB}
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );

  const table = (
    <div className="@container max-h-[60vh] overflow-auto rounded-md border border-[var(--color-border)]">
      <table className="w-full text-center text-xs tabular-nums [&_th]:p-1 [&_td]:py-2">
        <thead className="sticky top-0 z-10 bg-[var(--color-surface)] text-[var(--color-text-secondary)]">
          <tr>
            <th>الحرف</th>
            <th className="hidden @min-[32rem]:table-cell">الاسم</th>
            <th className={textClassA}>{getCleanSurahName(surahA.name)}</th>
            <th className={textClassB}>{getCleanSurahName(surahB.name)}</th>
            <th>الفرق</th>
            <th className="hidden @min-[32rem]:table-cell">النسبة الأعلى</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {comparisonData.map(d => (
            <tr key={d.letter} className="hover:bg-[var(--color-primary-soft)]">
              <th scope="row" title={d.letterName} className="font-serif text-lg">{d.letter}</th>
              <td className="hidden @min-[32rem]:table-cell">{d.letterName}</td>
              <td className={textClassA}>
                <b>{d.countA}</b> <bdi className="block @min-[32rem]:inline" dir="ltr">{d.pctA.toFixed(2)}%</bdi>
              </td>
              <td className={textClassB}>
                <b>{d.countB}</b> <bdi className="block @min-[32rem]:inline" dir="ltr">{d.pctB.toFixed(2)}%</bdi>
              </td>
              <td className={d.pctDiff > 0 ? textClassA : d.pctDiff < 0 ? textClassB : ''}>
                <bdi dir="ltr">{d.pctDiff > 0 ? '+' : ''}{d.pctDiff.toFixed(2)}</bdi>
              </td>
              <td className="hidden @min-[32rem]:table-cell">
                {d.isEqual ? 'متساويتان' : getCleanSurahName(d.favorsSurahA ? surahA.name : surahB.name)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (!hideSurahSelectors) {
    const nameA = formatSurahName(surahA.name);
    const nameB = formatSurahName(surahB.name);
    const panel = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]';
    const muted = 'text-xs text-[var(--color-text-secondary)]';
    const select = panel + ' cursor-pointer px-2 py-2 text-sm font-bold max-w-full';
    const sides = [
      { surah: surahA, name: nameA, label: 'الأولى', dot: palA.dot, color: colorA, update: handleUpdateA, peak: statsHighlights?.topA },
      { surah: surahB, name: nameB, label: 'الثانية', dot: palB.dot, color: colorB, update: handleUpdateB, peak: statsHighlights?.topB },
    ];
    const maxValue = Math.max(0.01, ...comparisonData.map(d =>
      metric === 'difference' ? d.absPctDiff : Math.max(d.valA, d.valB)
    ));
    const picker = (side: typeof sides[number]) => (
      <label className="min-w-0 flex flex-col gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold flex-wrap">
          <span style={{ backgroundColor: side.color }} className={`h-2.5 w-2.5 rounded-full ${side.dot}`} />
          السورة {side.label}
          <span className={muted + ' ms-auto font-normal'}>
            <span className="hidden md:inline">{side.surah.isMeccan ? 'مكية' : 'مدنية'} · {side.surah.totalAyahs} آية · </span>{displayNumber(side.surah.totalChars)} حرف
          </span>
        </span>
        <select className={select + " min-w-0 w-full"} value={side.surah.number} onChange={e => side.update(Number(e.target.value))}>
          {surahs.map(s => <option key={s.number} value={s.number}>{s.number}. {getCleanSurahName(s.name)}</option>)}
        </select>
      </label>
    );
    const nav = [
      { id: 'chart', label: 'توزيع الحروف', icon: <BarChart3 size={16} /> },
      { id: 'delta', label: 'فروق النسب', icon: <TrendingUp size={16} /> },
      { id: 'presence', label: 'الحضور والغياب', icon: <Layers size={16} /> },
      { id: 'table', label: 'الجدول التفصيلي', icon: <Table size={16} /> },
    ];
    const activeView = nav.find(item => item.id === view) ?? nav[0];
    const groups = [
      { label: 'مشتركة بين السورتين', rows: comparisonData.filter(d => d.countA && d.countB) },
      { label: 'غائبة عن السورتين', rows: comparisonData.filter(d => !d.countA && !d.countB) },
      { label: 'في ' + nameA + ' فقط', color: colorA, rows: comparisonData.filter(d => d.countA && !d.countB) },
      { label: 'في ' + nameB + ' فقط', color: colorB, rows: comparisonData.filter(d => !d.countA && d.countB) },
    ];
    return (
      <ResearchLabShell
        title="مقارنة الحروف"
        headerTitleClassName="text-lg font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] whitespace-normal"
        subtitle="قارن تكرار كل حرف ونسبته في سورتين، وتعرّف على الحروف التي تنفرد بها كلّ منهما."
        metaItems={[activeProfile.name, activeProfile.id !== 'preset_baseline_28' && letters.length + ' فئة حرفية', activeProfile.id !== 'preset_baseline_28' && activeProfile.hash]}
        headerControls={headerControls}
        compactNavGrid
        sidebarTitle="أوجه المقارنة"
        navItems={nav}
        activeNavId={view}
        onSelectNav={setView}
        sidebarFooter={
          <div className="space-y-2">
            <div className={muted}>التشابه بجيب التمام</div>
            <b className="text-2xl tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">{(similarityScore * 100).toFixed(1)}%</b>
            <div className="h-1.5 rounded-full bg-[var(--color-border)]">
              <div className="h-full rounded-full bg-[var(--color-primary)]" style={{ width: similarityScore * 100 + '%' }} />
            </div>
            <p className={muted}>يقيس مدى تقارب توزيع الحروف في السورتين بصرف النظر عن طولهما.</p>
          </div>
        }
        subBar={
          <section className={panel + ' p-3 sm:p-4 space-y-3'}>
            <div className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5">
              {picker(sides[0])}
              <button type="button" title="تبديل السورتين (أ ⇄ ب)" onClick={handleSwap}
                className={panel + ' max-sm:row-span-2 max-sm:col-start-2 max-sm:row-start-1 max-sm:rotate-90 sm:mt-5 p-2.5 cursor-pointer text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[var(--color-primary-soft)]'}>
                <ArrowLeftRight size={18} />
              </button>
              {picker(sides[1])}
            </div>
            <select aria-label="أزواج مقترحة" className={select + ' w-full sm:hidden'} value=""
              onChange={event => {
                const pair = PRESET_PAIRS.find(item => item.a === Number(event.target.value));
                if (pair) handleSelectPair(pair.a, pair.b);
              }}>
              <option value="" disabled>أزواج مقترحة</option>
              {PRESET_PAIRS.map(pair => <option key={pair.a} value={pair.a}>{pair.label.replace(' vs ', ' و')}</option>)}
            </select>
            <div className="flex flex-wrap gap-1.5 items-center text-xs max-sm:hidden">
              <span className={muted}>أزواج مقترحة</span>
              {PRESET_PAIRS.map(pair => (
                <button key={pair.a} type="button" title={pair.desc} onClick={() => handleSelectPair(pair.a, pair.b)}
                  aria-pressed={surahANum === pair.a && surahBNum === pair.b}
                  className="rounded-md px-2.5 py-1.5 cursor-pointer hover:bg-[var(--color-primary-soft)] aria-pressed:bg-[#1A5C5C] aria-pressed:text-white">
                  {pair.label.replace(' vs ', ' و')}
                </button>
              ))}
            </div>
          </section>
        }
      >
        <section className={panel + ' p-3 sm:p-4 space-y-4'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <span className="text-[#1A5C5C] dark:text-[#79A9A0]">{activeView.icon}</span>
              {activeView.label}
            </h2>
            <div className="flex flex-wrap gap-2 max-w-full">
              {view === 'chart' && (
                <div className="flex rounded-lg p-1 bg-[var(--color-primary-soft)]">
                  {(['percentage', 'count'] as const).map(value => (
                    <button type="button" key={value} aria-pressed={metric === value} onClick={() => setMetric(value)}
                      className="cursor-pointer text-xs font-bold px-3 py-1.5 rounded-md aria-pressed:bg-[#1A5C5C] aria-pressed:text-white">
                      {value === 'percentage' ? 'النسبة المئوية' : 'عدد التكرارات'}
                    </button>
                  ))}
                </div>
              )}
              <select className={select} aria-label="ترتيب الحروف" value={sortOrder} onChange={e => setSortOrder(e.target.value as ComparisonSort)}>
                <option value="hijai">ترتيب هجائي</option>
                <option value="abjadi">ترتيب أبجدي</option>
                <option value="diff_desc">أكبر فرق في النسبة</option>
                <option value="surahA_desc">الأكثر في {nameA}</option>
                <option value="surahB_desc">الأكثر في {nameB}</option>
              </select>
            </div>
          </div>
          <div className={muted + ' lg:hidden'}>التشابه بجيب التمام · <bdi dir="ltr">{(similarityScore * 100).toFixed(1)}%</bdi></div>
          {view === 'table' ? (
            <>
              <p className={muted}>تحت كل سورة عدد التكرارات والنسبة. الفرق بالنقاط المئوية بين نسبة الحرف في {nameA} ونسبته في {nameB}، بهذا الترتيب.</p>
              {table}
            </>
          ) : view === 'presence' ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {groups.map(group => (
                <section key={group.label} className={panel + ' p-3'}>
                  <h3 className="flex justify-between font-bold text-sm mb-3" style={{ color: group.color }}>
                    {group.label}<span>{group.rows.length}</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {group.rows.map(d => (
                      <span key={d.letter} className="text-xl font-serif font-bold rounded-md min-w-10 text-center p-1.5 bg-[var(--color-primary-soft)]"
                        title={nameA + ' · ' + d.countA + ' / ' + nameB + ' · ' + d.countB}>{d.letter}</span>
                    ))}
                    {!group.rows.length && <span className={muted}>لا توجد حروف</span>}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-4 flex-wrap border-t border-[var(--color-border)] pt-3">
                {sides.map(side => (
                  <span key={side.label} className="inline-flex items-center gap-2 text-sm font-bold">
                    <span style={{ backgroundColor: side.color }} className={`w-3 h-3 rounded-sm ${side.dot}`} />{side.name}
                  </span>
                ))}
                <span className={muted + ' sm:ms-auto'}>
                  {view === 'delta' ? 'الفرق بالنقاط المئوية · الموجب لصالح ' + nameA + ' والسالب لصالح ' + nameB
                    : metric === 'count' ? 'عدد مرات ورود كل حرف' : 'نسبة كل حرف من مجموع حروف سورته'}
                </span>
              </div>
              <div className="@container">
                <div className="hidden @min-[34rem]:block">{chart}</div>
                <div className="@min-[34rem]:hidden max-h-[52vh] overflow-y-auto pe-1 divide-y divide-[var(--color-border)]">
                  {comparisonData.map(d => (
                    <div key={d.letter} className="flex items-center gap-2 py-2 text-xs tabular-nums">
                      <b className="text-xl font-serif w-8 text-center">{d.letter}</b>
                      <div className="flex-1 space-y-1">
                        {metric === 'difference' ? (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 relative h-3" dir="ltr">
                              <div className="absolute inset-y-0 left-1/2 border-l border-current" />
                              <div className="absolute h-full rounded-sm" style={{
                                backgroundColor: d.favorsSurahA ? colorA : colorB,
                                width: d.absPctDiff / maxValue * 50 + '%',
                                left: d.pctDiff >= 0 ? '50%' : (1 + d.pctDiff / maxValue) * 50 + '%',
                              }} />
                            </div>
                            <bdi dir="ltr" className="w-16 text-left">{d.pctDiff > 0 ? '+' : ''}{d.pctDiff.toFixed(2)}</bdi>
                          </div>
                        ) : sides.map((side, index) => {
                          const value = index ? d.valB : d.valA;
                          return (
                            <div key={side.label} className="flex items-center gap-2">
                              <span className="sr-only">{side.name}</span>
                              <div className="flex-1 rounded-sm bg-[var(--color-primary-soft)]">
                                <div className="rounded-sm h-2" style={{ width: value / maxValue * 100 + '%', backgroundColor: side.color }} />
                              </div>
                              <bdi dir="ltr" className="w-16 text-left">{metric === 'count' ? value : value.toFixed(2) + '%'}</bdi>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {sides.map(({ name, color, peak }, index) => (
                  <div key={index} className="flex items-center gap-3 rounded-md p-3 bg-[var(--color-primary-soft)]">
                    {peak && (index ? peak.favorsSurahB : peak.favorsSurahA) ? (
                      <>
                        <b className="text-3xl font-serif min-w-9 text-center" style={{ color }}>{peak.letter}</b>
                        <div>
                          <div className={muted}>أكبر فرق في النسبة لصالح {name}</div>
                          <b className="text-sm">{peak.absPctDiff.toFixed(2)} نقطة مئوية</b>
                        </div>
                      </>
                    ) : <span className={muted}>لا فرق في النسب لصالح {name}</span>}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </ResearchLabShell>
    );
  }

  return (
    <div className="space-y-4">
      {/* Surah Selectors & Control Panel */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        {/* Row 1: Surah A and Surah B Pair Header / Dropdowns */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-[6px] bg-[#EFECE2]/70 dark:bg-[#0E201E]/70 border border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] font-bold">
              السورتان قيد المقارنة الشريطية:
            </span>
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-bold font-mono ${badgeClassA}`}>
              <span className={`w-2 h-2 rounded-full ${palA.dot}`}></span>
              <span>(أ) {formatSurahName(surahA.name)} (#{surahA.number})</span>
              <span className="text-[10px] opacity-80">({displayNumber(surahA.totalChars)} حرف)</span>
            </div>
            <button
              type="button"
              onClick={handleSwap}
              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] hover:bg-[#DED8C9]/40 dark:hover:bg-[#1A3836] text-[#7B8885] dark:text-[#8B9B96] transition-colors cursor-pointer"
              title="تبديل السورتين (أ ⇄ ب)"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-bold font-mono ${badgeClassB}`}>
              <span className={`w-2 h-2 rounded-full ${palB.dot}`}></span>
              <span>(ب) {formatSurahName(surahB.name)} (#{surahB.number})</span>
              <span className="text-[10px] opacity-80">({displayNumber(surahB.totalChars)} حرف)</span>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
            يتم التحكم في السورتين من شريط المقارنة العلوي
          </span>
        </div>

        {/* Row 2: Preset Quick Pair Buttons */}
        <div className="mt-3 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center gap-1.5 flex-wrap text-xs">
          <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">مقارنات مقترحة:</span>
          {PRESET_PAIRS.map((pair, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectPair(pair.a, pair.b)}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-mono transition-colors cursor-pointer border ${
                surahANum === pair.a && surahBNum === pair.b
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold dark:bg-[#2B7470]'
                  : isLight
                  ? 'bg-[#EFECE2] hover:bg-[#DED8C9] text-[#53605E] border-[#DED8C9]'
                  : 'bg-[#122B2A] hover:bg-[#1A3836] text-[#A8BCB9] border-[#33433F]'
              }`}
              title={pair.desc}
            >
              {pair.label}
            </button>
          ))}
        </div>

        {/* Row 3: Metric and Sort Controls */}
        <div className="mt-3 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          {/* Metric Selector */}
          <div className="flex items-center gap-2">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">المقياس الإحصائي:</span>
            <div className="inline-flex p-0.5 rounded-[6px] bg-[#EFECE2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251]">
              <button
                type="button"
                onClick={() => setMetric('percentage')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'percentage'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="النسبة المئوية لكل حرف من إجمالي حروف السورة (أدق للمقارنة العلمية بين السور مختلفة الطول)"
              >
                النسبة المئوية (%)
              </button>
              <button
                type="button"
                onClick={() => setMetric('count')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'count'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="التعداد الحقيقي الخام للحروف"
              >
                التكرار المطلق (العدد)
              </button>
              <button
                type="button"
                onClick={() => setMetric('difference')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'difference'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="فارق التباين المباشر (السورة الأولى - السورة الثانية)"
              >
                فرق النسب (نقطة مئوية)
              </button>
            </div>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">ترتيب الحروف:</span>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as ComparisonSort)}
              className={`rounded-[6px] px-2.5 py-1 text-xs font-mono font-bold border transition-colors focus:outline-none focus:border-[#1A5C5C] cursor-pointer ${
                isLight 
                  ? 'bg-white border-[#DED8C9] text-[#0F1419]' 
                  : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
              }`}
            >
              <option value="hijai">الترتيب الهجائي القياسي (أ، ب، ت...)</option>
              <option value="abjadi">الترتيب الأبجدي المشرقي (أبجد، هوز...)</option>
              <option value="diff_desc">الأعلى تبايناً واختلافاً (الفرق الأكبر أولاً)</option>
              <option value="surahA_desc">الأكثر تكراراً في {formatSurahName(surahA.name)}</option>
              <option value="surahB_desc">الأكثر تكراراً في {formatSurahName(surahB.name)}</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards: Similarity and Key Extrema */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Cosine Similarity Score */}
        <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
          isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex items-center justify-between text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
            <span>التوافق الهجائي لتوزيع الحروف:</span>
            <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
              {(similarityScore * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] text-[#7B8885] font-mono">جيب التمام ({letters.length} فئة)</span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate">
            {similarityScore >= 0.98 ? 'توافق هجائي مرتفع جداً' : similarityScore >= 0.90 ? 'توافق هجائي مرتفع' : 'توافق هجائي أقل'}
          </div>
        </div>

        {/* Highest Advantage for Surah A */}
        {statsHighlights?.topA && (
          <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`flex items-center justify-between text-xs font-mono ${textClassA}`}>
              <span className="truncate">أعلى تفوق لـ {formatSurahName(surahA.name)}:</span>
              <TrendingUp className={`w-3.5 h-3.5 shrink-0 ${textClassA}`} />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-xl font-bold font-mono ${textClassA}`}>
                حرف «{statsHighlights.topA.letter}»
              </span>
              <span className={`text-xs font-mono font-bold tabular-nums ${textClassA}`}>
                +{statsHighlights.topA.pctDiff}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate tabular-nums">
              {statsHighlights.topA.pctA}% مقابل {statsHighlights.topA.pctB}%
            </div>
          </div>
        )}

        {/* Highest Advantage for Surah B */}
        {statsHighlights?.topB && (
          <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`flex items-center justify-between text-xs font-mono ${textClassB}`}>
              <span className="truncate">أعلى تفوق لـ {formatSurahName(surahB.name)}:</span>
              <TrendingDown className={`w-3.5 h-3.5 shrink-0 ${textClassB}`} />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-xl font-bold font-mono ${textClassB}`}>
                حرف «{statsHighlights.topB.letter}»
              </span>
              <span className={`text-xs font-mono font-bold tabular-nums ${textClassB}`}>
                +{Math.abs(statsHighlights.topB.pctDiff)}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate tabular-nums">
              {statsHighlights.topB.pctB}% مقابل {statsHighlights.topB.pctA}%
            </div>
          </div>
        )}

        {/* Absent Letters Comparison */}
        <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
          isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex items-center justify-between text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
            <span>الحروف الغائبة:</span>
            <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2 text-xs font-mono">
            <span className="text-[#53605E] dark:text-[#A8BCB9]">
              {formatSurahName(surahA.name)}: <strong className={`${textClassA} tabular-nums`}>{statsHighlights?.absentInA.length || 0}</strong>
            </span>
            <span>•</span>
            <span className="text-[#53605E] dark:text-[#A8BCB9]">
              {formatSurahName(surahB.name)}: <strong className={`${textClassB} tabular-nums`}>{statsHighlights?.absentInB.length || 0}</strong>
            </span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate">
            {statsHighlights?.sharedAbsent.length 
              ? `المشتركة غياباً: ${statsHighlights.sharedAbsent.join('، ')}`
              : 'لا توجد حروف غائبة مشتركة'}
          </div>
        </div>
      </div>

      {/* CLUSTERED BAR CHART (المخطط الشريطي المتداخل) */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-3 mb-4">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
              <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>المخطط الشريطي المتداخل لتباين تكرار الفئات ({letters.length})</span>
            </h3>
            <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
              مقارنة شريطية متجاورة لكل حرف تبين الحجم النسبي وتكشف الفوارق الإيقاعية واللفظية بين السورتين
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-[3px] ${palA.dot}`}></span>
              <span className={`${textClassA} font-bold`}>{formatSurahName(surahA.name)} (#{surahA.number})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-[3px] ${palB.dot}`}></span>
              <span className={`${textClassB} font-bold`}>{formatSurahName(surahB.name)} (#{surahB.number})</span>
            </div>
          </div>
        </div>

        {chart}
      </div>

      {/* DETAILED DATA TABLE (قابل للطي) */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        <div 
          onClick={() => setShowTable(!showTable)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <Table className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              جدول المقارنة الرقمية التفصيلية ({letters.length} فئة — النسب والتكرارات والفروق)
            </h4>
          </div>
          <ChevronDown className={`w-4 h-4 text-[#7B8885] transition-transform duration-200 ${showTable ? 'rotate-180' : ''}`} />
        </div>

        {showTable && <div className="mt-4">{table}</div>}
      </div>
    </div>
  );
};
