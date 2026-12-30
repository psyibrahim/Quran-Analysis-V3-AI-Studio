import { displayNumber } from '../utils/displayNumber';
import { labName } from '../data/labCatalog';
import React, { useState, useMemo } from 'react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import {
  getWordTokenizationLabel,
  isAnalyticalSplitActive,
} from '../utils/statisticalStandardsEngine';
import {
  computeGlobalQuranLexicon,
  resolveLexicalProfile,
} from '../utils/lexicalMetrics';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  WordFrequencyItem,
  resolveEffectiveLexicalOptionsForWordRules,
  resolveEffectiveNormLevelForWordRules,
} from '../utils/lexicalFilters';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { WordVersesModal } from './WordVersesModal';
import { LexicalNormalizationExplainer } from './LexicalNormalizationExplainer';
import { LEXICAL_NORMALIZATION_LEVELS } from '../utils/lexicalNormalizationMeta';
import { useLexicalWorker } from '../hooks/useLexicalWorker';
import { ResearchLabShell, LabDrawer, ResearchLabNavItem } from './ui/ResearchLabShell';
import { ExportMenu } from './export/ExportMenu';
import {
  buildLexicalRichnessExportPayload,
  type ExportScopeOption,
} from '../export';
import {
  TrendingDown,
  BarChart2,
  Search,
  HelpCircle,
  Hash,
  Layers,
  Award,
  Filter,
  CheckCircle2,
  SlidersHorizontal,
  Loader2
} from 'lucide-react';

interface LexicalRichnessLabProps {
  onSelectSurah?: (surahNumber: number) => void;
}

export function matchesAtlasTitle(title: string, query: string): boolean {
  const engine = getSharedSearchEngine();
  const matches = (name: string) =>
    engine.isTextMatch(name, query, { mode: 'orthographic', dotlessSearch: false });
  // Some titles use the Uthmani small head of khah for sukun. Offer a
  // search-only alias for unmarked queries, never for explicitly marked ones.
  return matches(title) || (title.includes('\u06e1') && !/\p{M}/u.test(query) &&
    matches(title.replace(/\u06e1/g, '\u0652')));
}

const LexicalRichnessLabComponent: React.FC<LexicalRichnessLabProps> = ({ onSelectSurah }) => {
  const { corpus, surahs, activeMushaf, activeMeta } = useQuranCorpus();
  const { theme } = useTheme();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();

  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'summary' | 'ttr-atlas' | 'top-words'>('summary');
  const [atlasSearch, setAtlasSearch] = useState<string>('');
  const [excludeStopwords, setExcludeStopwords] = useState<boolean>(false);
  const [unifyLemmas, setUnifyLemmas] = useState<boolean>(true);
  const [selectedWordForModal, setSelectedWordForModal] = useState<string | null>(null);
  const [isFiltersDrawerOpen, setIsFiltersDrawerOpen] = useState<boolean>(false);
  const [isMethodologyDrawerOpen, setIsMethodologyDrawerOpen] = useState<boolean>(false);


  // Current surah corpus
  const currentSurah = useMemo(() => {
    return corpus.find(c => c.number === selectedSurahNumber) || corpus[0];
  }, [corpus, selectedSurahNumber]);

  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const isLemmatizationAllowed = activeProfile.wordRules?.lemmatizationEnabled !== false;
  const effectiveUnifyLemmas = unifyLemmas && isLemmatizationAllowed;
  const tokenizationLabel = getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy);

  // Web Worker offloaded text processing & intensive memoization
  const { 
    surahAnalysis: analysis, 
    globalLexicon, 
    isWorkerCalculating 
  } = useLexicalWorker({
    currentSurah,
    corpus,
    excludeStopwords,
    unifyLemmas: effectiveUnifyLemmas,
    enableGlobalAtlas: activeTab === 'ttr-atlas',
    corpusId: activeMushaf,
    profile: activeProfile,
    tokenizationStrategy: activeProfile.wordRules.tokenizationStrategy
  });

  const atlasSearchParsed = useMemo(() => parseSearchQuery(atlasSearch), [atlasSearch]);

  // Until the worker has resolved this selection there is no result to
  // publish. Keep the selector and filters available for a newer request.
  const analysisPending = isWorkerCalculating || analysis.surahNumber !== currentSurah.number;

  // Filtered rankings
  const filteredRankings = useMemo(() => {
    if (!globalLexicon) return [];
    if (atlasSearch.trim() && atlasSearchParsed.kind === 'invalid') return [];
    return globalLexicon.surahRankings.filter(item => {
      return atlasSearch.trim() === '' ||
        matchesAtlasTitle(item.surahName, atlasSearch) ||
        atlasSearchParsed.terms.some(t => item.surahNumber.toString() === t);
    });
  }, [globalLexicon, atlasSearch, atlasSearchParsed]);


  const effectiveNormLevelForModal = resolveEffectiveNormLevelForWordRules(
    effectiveUnifyLemmas ? 'L5' : 'L3',
    activeProfile.wordRules
  );

  const effectiveLexicalOptionsForModal = useMemo<LexicalFilterOptions>(
    () =>
      resolveEffectiveLexicalOptionsForWordRules(
        {
          ...DEFAULT_LEXICAL_OPTIONS,
          excludePrepositions: excludeStopwords,
          excludeConjunctions: excludeStopwords,
          excludeParticles: excludeStopwords,
          excludePronounsAndNouns: excludeStopwords,
        },
        activeProfile.wordRules
      ),
    [excludeStopwords, activeProfile.wordRules]
  );

  const selectedWordItemForModal = useMemo<WordFrequencyItem | undefined>(() => {
    if (!selectedWordForModal) return undefined;
    const tw = analysis.topWords.find(item => item.word === selectedWordForModal);
    if (!tw) return undefined;
    return {
      word: tw.word,
      count: tw.count,
      percentage: tw.percentage,
      mergedVariants:
        tw.variants && tw.variants.length > 0
          ? tw.variants.map(v => ({ variant: v.variant, count: v.count }))
          : undefined,
    };
  }, [selectedWordForModal, analysis.topWords]);

  const isDark = theme === 'dark';
  const isLight = !isDark;

  const activeFilterCount =
    (excludeStopwords ? 1 : 0) + (isLemmatizationAllowed && !effectiveUnifyLemmas ? 1 : 0);

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeMeta?.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeMeta?.riwayah,
    }),
    [activeMushaf, activeMeta?.name, activeMeta?.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const resolveFreshGlobalLexicon = () => {
      if (
        activeTab === 'ttr-atlas' &&
        !isWorkerCalculating &&
        globalLexicon &&
        globalLexicon.surahRankings.length === corpus.length
      ) {
        return globalLexicon;
      }
      const resolvedProfile = resolveLexicalProfile(
        activeProfile ?? activeProfile.wordRules.tokenizationStrategy
      );
      return computeGlobalQuranLexicon(
        corpus,
        excludeStopwords,
        effectiveUnifyLemmas,
        activeMushaf,
        resolvedProfile
      );
    };

    const buildForScope = (scope: 'all' | 'filtered') => () => {
      const freshGlobal = resolveFreshGlobalLexicon();
      const filteredAtlas =
        activeTab === 'ttr-atlas' && atlasSearch.trim().length > 0
          ? filteredRankings
          : freshGlobal.surahRankings;

      return buildLexicalRichnessExportPayload({
        analysis,
        globalLexicon: freshGlobal,
        filteredAtlasRankings: filteredAtlas,
        activeTab,
        excludeStopwords,
        effectiveUnifyLemmas,
        effectiveNormLevel: effectiveNormLevelForModal,
        tokenizationLabel,
        atlasSearch,
        scope,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
      });
    };

    const hasActiveTabFilter =
      (activeTab === 'ttr-atlas' && atlasSearch.trim().length > 0);

    const scopes: ExportScopeOption[] = [];
    if (hasActiveTabFilter) {
      const filterCount = filteredRankings.length;
      const filterTotal = corpus.length;
      scopes.push({
        scope: 'filtered',
        label: `نتائج بحث الأطلس الحالية (${filterCount})`,
        count: filterCount,
        totalAvailableCount: filterTotal,
        description: 'يحترم التصفية الظاهرة في التبويب النشط مع تضمين بقية الجداول البحثية كاملة.',
        buildPayload: buildForScope('filtered'),
      });
    }

    scopes.push({
      scope: 'all',
      label: `كامل التحليل + أطلس TTR (${corpus.length} سورة)`,
      count: activeTab === 'ttr-atlas' ? corpus.length : analysis.topWords.length,
      totalAvailableCount: activeTab === 'ttr-atlas' ? corpus.length : analysis.topWords.length,
      description: 'الألفاظ الأشيع في السورة والمصحف وأطلس التنوع. يخص العدد صفوف الجدول الأول.',
      buildPayload: buildForScope('all'),
    });

    return scopes;
  }, [
    activeTab,
    isWorkerCalculating,
    globalLexicon,
    corpus,
    activeProfile,
    excludeStopwords,
    effectiveUnifyLemmas,
    activeMushaf,
    atlasSearch,
    filteredRankings,
    analysis,
    effectiveNormLevelForModal,
    tokenizationLabel,
    exportMushafMeta,
    exportStandardMeta,
  ]);

  const lexicalNavItems: ResearchLabNavItem[] = [
    {
      id: 'summary',
      label: 'ملخص السورة',
      icon: <TrendingDown className="w-3.5 h-3.5" />,
    },
    {
      id: 'ttr-atlas',
      label: 'تصنيف السور (TTR)',
      icon: <BarChart2 className="w-3.5 h-3.5" />,
      count: 114,
    },
    {
      id: 'top-words',
      label: 'أعلى المفردات تواتراً',
      icon: <Layers className="w-3.5 h-3.5" />,
      count: analysisPending ? undefined : analysis.topWords.length,
    },
  ];

  const topNoticeNode = !isBaselineActive ? (
    <div className="p-3 rounded-[6px] border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
      <TrendingDown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <div className="font-bold">
          مؤشرات التنوع المعجمي
        </div>
        <div className="text-[11px] leading-relaxed opacity-90">
          المعيار النشط {activeProfile.name} · {tokenizationLabel}. تؤثر التجزئة في عدد الوحدات المحسوبة.
        </div>
      </div>
    </div>
  ) : undefined;

  return (
    <div className="w-full space-y-4 animate-fadeIn">
      <ResearchLabShell
        title={labName('lexical-richness')}
        subtitle="عدد الكلمات والألفاظ المختلفة ونسبة التنوع وشواهد التكرار"
        metaItems={[
          activeMushaf === 'madani' ? 'مصحف المدينة (ورش)' : 'المصحف الكوفي (حفص)',
          `${currentSurah.number}. ${formatSurahName(currentSurah.name)}`,
          tokenizationLabel,
          excludeStopwords ? 'المفردات الدلالية' : 'كافة الكلمات',
          effectiveUnifyLemmas ? LEXICAL_NORMALIZATION_LEVELS.L5.label : LEXICAL_NORMALIZATION_LEVELS.L3.label,
          analysisPending ? (
            <span className="inline-flex items-center gap-1 text-[#8C6B37] dark:text-[#C5A16A]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>معالجة خيطية...</span>
            </span>
          ) : null,
        ]}
        navItems={lexicalNavItems}
        activeNavId={activeTab}
        onSelectNav={id => setActiveTab(id === 'ttr-atlas' || id === 'top-words' ? id : 'summary')}
        sidebarTitle="محاور المختبر"
        headerControls={
          <div className="flex items-center gap-2 flex-wrap">
            <label
              htmlFor="lexical-surah-select"
              className={`text-xs font-medium whitespace-nowrap ${
                isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
              }`}
            >
              السورة:
            </label>
            <select
              id="lexical-surah-select"
              value={selectedSurahNumber}
              onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
              aria-label="اختر السورة لتحليل تنوع الألفاظ وتكرارها"
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold border outline-none cursor-pointer transition-all ${
                isLight
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]'
                  : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
              }`}
            >
              {surahs.map(s => {
                const countVal = isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
                return (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({countVal} {isSplitActive ? 'وحدة' : 'كلمة'})
                  </option>
                );
              })}
            </select>
            <ExportMenu scopes={analysisPending ? [] : exportScopes} disabled={analysisPending} variant="secondary" size="sm" />
          </div>
        }
        drawerActions={[
          {
            id: 'text-filters',
            label: 'معالجة النص والفلاتر',
            icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            activeCount: activeFilterCount,
            isActive: isFiltersDrawerOpen,
            onClick: () => setIsFiltersDrawerOpen(true),
            title: 'ضبط استبعاد حروف المعاني والتوحيد المعجمي',
          },
          {
            id: 'methodology',
            label: 'المنهجية والمعادلات',
            icon: <HelpCircle className="w-3.5 h-3.5" />,
            isActive: isMethodologyDrawerOpen,
            onClick: () => setIsMethodologyDrawerOpen(true),
            title: 'الأسس الرياضية واللسانية المعتمدة في المختبر',
          },
        ]}
        topNotice={topNoticeNode}
      >

      {analysisPending && (
        <p role="status" className="p-3">جارٍ حساب نتائج {formatSurahName(currentSurah.name)}…</p>
      )}
      {!analysisPending && activeTab === 'summary' && (
        <div className="space-y-4">
          <p className="text-sm leading-7">{formatSurahName(analysis.surahName)} · {activeMeta?.riwayah || activeMeta?.name} · {activeProfile.name} · {effectiveNormLevelForModal} · {tokenizationLabel} · {excludeStopwords ? `استبعاد حروف المعاني (${analysis.stopwordsExcludedCount})` : 'دون استبعاد حروف المعاني'}</p>
          <p className="text-xs">تتأثر نسبة التنوع بطول السورة وتجزئة الكلمات وتوحيد صيغها واستبعادها.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))] gap-3">
            <div className="p-3.5 rounded-lg border border-current/15">إجمالي الكلمات<strong className="block text-2xl">{analysis.totalTokens}</strong></div>
            <div className="p-3.5 rounded-lg border border-current/15">الألفاظ المختلفة<strong className="block text-2xl">{analysis.uniqueTypes}</strong></div>
            <div className={`p-3.5 rounded-[8px] border transition-all ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}>
              <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                <span>التنوع المعجمي (TTR)</span>
                <Award className="w-3.5 h-3.5 text-[#1A5C5C]" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold font-mono tabular-nums ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>
                  {analysis.ttr == null ? 'غير متاح' : analysis.ttr.toFixed(2) + '%'}
                </span>
                <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                  {analysis.totalTokens > 0 && <bdi dir="ltr">({analysis.uniqueTypes}/{analysis.totalTokens})</bdi>}
                </span>
              </div>
            </div>

            {/* Hapax Legomena in Surah */}
            <div className={`p-3.5 rounded-[8px] border transition-all ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}>
              <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                <span>ألفاظ وردت مرة واحدة</span>
                <Hash className="w-3.5 h-3.5 text-[#1A5C5C]" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold font-mono tabular-nums ${isLight ? 'text-[#1A5C5C]' : 'text-[#A3E635]'}`}>
                  {analysis.hapaxCount}
                </span>
                <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                  ({analysis.hapaxPercentage == null ? 'غير متاح' : analysis.hapaxPercentage.toFixed(2) + '%'})
                </span>
              </div>
            </div>
          </div>

          <h2 className="font-bold">الألفاظ الأشيع</h2>
          <div className="flex flex-wrap gap-2">
            {analysis.topWords.slice(0, 10).map(item => (
              <button key={item.word} className="rounded-lg border border-current/20 px-3 py-2" onClick={() => setSelectedWordForModal(item.word)}>
                {item.word} · {item.count}
              </button>
            ))}
          </div>
          {analysis.hapaxCount > 0 && <details>
            <summary className="cursor-pointer">عرض الألفاظ التي وردت مرة واحدة ({analysis.hapaxCount})</summary>
            <p className="mt-2 leading-8">{Object.keys(analysis.rawWordCounts ?? {}).filter(word => analysis.rawWordCounts[word] === 1).join('، ')}</p>
          </details>}
        </div>
      )}

      {/* Tab 2: TTR Rankings Across 114 Surahs */}
      {!analysisPending && activeTab === 'ttr-atlas' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span>أطلس التنوع المعجمي لجميع سور القرآن (TTR)</span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono">
                  114 سورة
                </span>
              </h2>
              <p className="text-xs text-ink-600 dark:text-ink-400 mt-0.5">
                ترتيب السور من الأعلى إلى الأدنى في نسبة المفردات الفريدة (تتراوح من السور المكثفة قصيرة الآيات إلى السور التشريعية الطويلة).
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <div className="relative">
                <input
                  type="text"
                  placeholder="ابحث عن سورة..."
                  value={atlasSearch}
                  onChange={(e) => setAtlasSearch(e.target.value)}
                  className={`px-3 py-1.5 pl-8 rounded-lg text-xs border outline-none ${
                    isLight 
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7C8B89] focus:border-[#1A5C5C]' 
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#6B8580] focus:border-[#2B7470]'
                  }`}
                />
                <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`} />
              </div>
              {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' && (
                <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                  {atlasSearchParsed.error}
                </p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b ${isLight ? 'border-[#DED8C9] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'}`}>
                  <th className="py-2.5 px-3">الترتيب</th>
                  <th className="py-2.5 px-3">السورة</th>
                  <th className="py-2.5 px-3">إجمالي الكلمات (Tokens)</th>
                  <th className="py-2.5 px-3">المفردات الفريدة (Types)</th>
                  <th className="py-2.5 px-3">نسبة التنوع (TTR)</th>
                  <th className="py-2.5 px-3">معامل جيراود (Guiraud)</th>
                  <th className="py-2.5 px-3 text-center">الإجراء</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${isLight ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {filteredRankings.map((item, idx) => (
                  <tr 
                    key={item.surahNumber}
                    className={`transition-colors cursor-pointer ${
                      item.surahNumber === selectedSurahNumber
                        ? isLight ? 'bg-[#1A5C5C]/10 font-bold' : 'bg-[#1A5C5C]/20 font-bold'
                        : isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                    }`}
                    onClick={() => {
                      setSelectedSurahNumber(item.surahNumber);
                      setActiveTab('summary');
                    }}
                  >
                    <td className={`py-2.5 px-3 font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>{idx + 1}</td>
                    <td className={`py-2.5 px-3 font-serif font-bold text-sm ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                      {formatSurahName(item.surahName)}
                    </td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>{displayNumber(item.totalTokens)}</td>
                    <td className={`py-2.5 px-3 font-semibold ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>{displayNumber(item.uniqueTypes)}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-16 h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#EDE8D8]' : 'bg-[#183431]'}`}>
                          <div 
                            className="h-full rounded-full bg-[#1A5C5C]" 
                            style={{ width: `${Math.min(100, item.ttr)}%` }}
                          ></div>
                        </div>
                        <span className={`font-bold ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>{item.ttr == null ? 'غير متاح' : item.ttr.toFixed(2) + '%'}</span>
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#1A5C5C]' : 'text-[#C5A16A]'}`}>{item.guiraudIndex == null ? 'غير متاح' : item.guiraudIndex.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSurahNumber(item.surahNumber);
                          setActiveTab('summary');
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-sans transition-all border ${
                          isLight 
                            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:bg-[#1A5C5C] hover:text-white' 
                            : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:bg-[#1A5C5C] hover:text-white'
                        }`}
                      >
                        ملخص السورة
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Top Words Frequency */}
      {!analysisPending && activeTab === 'top-words' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                أعلى {analysis.topWords.length} مفردة تواتراً في {formatSurahName(analysis.surahName)}
                {effectiveUnifyLemmas && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/20">
                    أصل معجمي موحد
                  </span>
                )}
              </h2>
              <p className="text-xs text-ink-600 dark:text-ink-400">
                توزيع المفردات الأكثر تكراراً ونسبتها من إجمالي كلمات السورة ({analysis.totalTokens} كلمة). انقر على أي كلمة لعرض كافة آياتها وتفرعاتها اللفظية في نافذة الآيات.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {analysis.topWords.map((tw) => (
              <div 
                key={`${tw.word}-${tw.rank}`}
                onClick={() => setSelectedWordForModal(tw.word)}
                className={`p-3 rounded-[8px] border flex flex-col justify-between transition-all cursor-pointer group ${
                  isDark 
                    ? 'bg-ink-800/40 border-ink-800 hover:border-[#2B7470]/50 hover:bg-ink-800/70' 
                    : 'bg-ink-50 border-ink-200 hover:border-[#1A5C5C] hover:bg-white shadow-xs'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {tw.rank}
                    </span>
                    <div>
                      <div className={`text-base font-bold font-serif group-hover:text-[#2B7470] transition-colors ${isDark ? 'text-ink-800 dark:text-ink-200' : 'text-ink-800'}`}>
                        {tw.word}
                      </div>
                      <div className="text-[10px] text-ink-600 dark:text-ink-400">
                        النسبة: {tw.percentage}%
                      </div>
                    </div>
                  </div>

                  <div className="text-left font-mono font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                    {tw.count} <span className="text-[10px] text-ink-500 font-sans">مرة</span>
                  </div>
                </div>

                {/* Unified Variants Pill Display */}
                {tw.variants && tw.variants.length > 1 && (
                  <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] text-[var(--color-text-secondary)] font-bold">التنويعات:</span>
                    {tw.variants.slice(0, 4).map(v => (
                      <span 
                        key={v.variant} 
                        className="px-2 py-0.5 rounded text-xs font-mono bg-[var(--color-primary-soft)] text-[var(--color-primary)] dark:bg-[#183130] dark:text-[#79A9A0] border border-[var(--color-primary)]/30 dark:border-[#2B7470]/30 font-semibold"
                      >
                        {v.variant} <span className="opacity-75">({v.count})</span>
                      </span>
                    ))}
                    {tw.variants.length > 4 && (
                      <span className="text-[11px] text-[var(--color-text-secondary)] font-mono">
                        +{tw.variants.length - 4} أخرى
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      </ResearchLabShell>

      {/* Drawer 1: Text Processing & Lexical Filters */}
      <LabDrawer
        isOpen={isFiltersDrawerOpen}
        onClose={() => setIsFiltersDrawerOpen(false)}
        title="معالجة النص وفلاتر التحليل المعجمي"
        subtitle="التحكم في استبعاد حروف المعاني وتوحيد السوابق المعجمية"
        icon={<SlidersHorizontal className="w-4 h-4" />}
        widthClassName="w-full sm:w-[480px] max-w-full"
      >
        <div className="space-y-5">
          {/* 1. Stopwords Filter */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              1. نطاق المفردات (Stopwords Filter):
            </label>
            <div className={`grid grid-cols-2 p-1 rounded-[8px] border text-xs font-medium transition-all ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setExcludeStopwords(false)}
                className={`px-2.5 py-2 rounded-[6px] transition-all font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  !excludeStopwords
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
              >
                <span>كافة الكلمات</span>
                <span className="text-[10px] opacity-80 font-mono tabular-nums">{analysisPending ? "…" : `(${analysis.totalTokens + (analysis.stopwordsExcludedCount || 0)})`}</span>
              </button>

              <button
                type="button"
                onClick={() => setExcludeStopwords(true)}
                className={`px-2.5 py-2 rounded-[6px] transition-all font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  excludeStopwords
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
              >
                <Filter className="w-3 h-3 text-[#C5A16A]" />
                <span>المفردات الدلالية</span>
                <span className="text-[10px] opacity-80 font-mono tabular-nums">{analysisPending ? "…" : `(${analysis.totalTokens})`}</span>
              </button>
            </div>
            <p className={`text-[11px] leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              «كافة الكلمات» يشمل حروف المعاني والجر والضمائر، بينما «المفردات الدلالية» يستبعد الأدوات الوظيفية (في، من، إلى، ما، لا...) لإبراز الأسماء والأفعال المحورية.
            </p>
          </div>

          {/* 2. Lemma Unification */}
          <div className="space-y-2 pt-4 border-t border-[#DED8C9] dark:border-[#33433F]">
            <label className="block text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              2. ضبط السوابق وتوحيد الأصل المعجمي:
            </label>
            <div className={`grid grid-cols-2 p-1 rounded-[8px] border text-xs font-medium transition-all ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                disabled={!isLemmatizationAllowed}
                onClick={() => isLemmatizationAllowed && setUnifyLemmas(true)}
                title={
                  isLemmatizationAllowed
                    ? LEXICAL_NORMALIZATION_LEVELS.L5.shortDefinition
                    : `${LEXICAL_NORMALIZATION_LEVELS.L5.label} معطّل في قواعد الكلمات للمعيار النشط`
                }
                className={`px-2.5 py-2 rounded-[6px] transition-all font-semibold flex items-center justify-center gap-1.5 ${
                  !isLemmatizationAllowed
                    ? 'opacity-45 cursor-not-allowed text-[#7B8885]'
                    : effectiveUnifyLemmas
                      ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold cursor-pointer'
                      : isLight
                        ? 'text-[#53605E] hover:text-[#0F1419] cursor-pointer'
                        : 'text-[#A8BCB9] hover:text-[#F4F0E7] cursor-pointer'
                }`}
              >
                <CheckCircle2 className="w-3 h-3 text-[#C5A16A]" />
                <span>{LEXICAL_NORMALIZATION_LEVELS.L5.label}</span>
              </button>

              <button
                type="button"
                onClick={() => setUnifyLemmas(false)}
                title={LEXICAL_NORMALIZATION_LEVELS.L3.shortDefinition}
                className={`px-2.5 py-2 rounded-[6px] transition-all font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  !effectiveUnifyLemmas
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
              >
                <span>{LEXICAL_NORMALIZATION_LEVELS.L3.label}</span>
              </button>
            </div>
            {!isLemmatizationAllowed && (
              <p className="text-[11px] font-semibold text-[#8C6B37] dark:text-[#C5A16A]">
                {LEXICAL_NORMALIZATION_LEVELS.L5.label} معطّل في قواعد الكلمات للمعيار النشط، لذا يلتزم التحليل بـ {LEXICAL_NORMALIZATION_LEVELS.L3.label}.
              </p>
            )}
            <LexicalNormalizationExplainer activeLevel={effectiveUnifyLemmas ? 'L5' : 'L3'} />
          </div>

          {activeFilterCount > 0 && (
            <div className="pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
              <button
                type="button"
                onClick={() => {
                  setExcludeStopwords(false);
                  if (isLemmatizationAllowed) {
                    setUnifyLemmas(true);
                  }
                }}
                className="w-full py-2 rounded-[6px] text-xs font-bold border border-[#1A5C5C]/40 text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#1A5C5C]/10 transition-colors cursor-pointer"
              >
                استعادة الإعدادات الافتراضية (كافة الكلمات + {isLemmatizationAllowed ? LEXICAL_NORMALIZATION_LEVELS.L5.label : LEXICAL_NORMALIZATION_LEVELS.L3.label})
              </button>
            </div>
          )}
        </div>
      </LabDrawer>

      {/* Drawer 2: Methodology & Equations */}
      <LabDrawer
        isOpen={isMethodologyDrawerOpen}
        onClose={() => setIsMethodologyDrawerOpen(false)}
        title="الأسس الرياضية واللسانية المعتمدة"
        subtitle="طريقة احتساب التنوع المعجمي"
        icon={<HelpCircle className="w-4 h-4" />}
        widthClassName="w-full sm:w-[580px] max-w-full"
      >
        <div className="space-y-4 text-xs leading-relaxed font-sans">

          <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
            <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>1. نسبة التنوع المعجمي (Type-Token Ratio - TTR)</h3>
            <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
              مقياس معتمد عالمياً لقياس الثراء المعجمي في النصوص:
            </p>
            <div className={`my-2 p-2 rounded font-mono text-center border ${
              isLight ? 'bg-white border-[#DED8C9] text-[#1A5C5C]' : 'bg-[#172322] border-[#33433F] text-[#C5A16A]'
            }`}>
              TTR = (V / N) × 100
            </div>
            <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
              حيث V هو عدد المفردات الفريدة دون تكرار (Types)، و N هو إجمالي الكلمات الواردة (Tokens). قد ترتفع النسبة في النصوص القصيرة بفعل طول العينة.
            </p>
          </div>


          <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
            <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>2. مستويا التطبيع الإملائي القياسي والتوحيد المعجمي المحدود</h3>
            <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
              يحوّل «{LEXICAL_NORMALIZATION_LEVELS.L3.label}» الرسم العثماني إلى الإملاء القياسي الحديث فقط مع إبقاء كل كلمة بسوابقها نوعاً مستقلاً، بينما يضيف «{LEXICAL_NORMALIZATION_LEVELS.L5.label}» تجميع تنويعات فئات مغلقة محددة (مثل لفظ الجلالة: الله، والله، بالله، تالله، لله، ولله، وأسماء الموصول والإشارة والضمائر والأدوات) مع صيانة الفروق التشكيلية كالفصل بين الفعل (هَمَّ/وَهَمَّ) والضمير (هم) دون المساس بالأسماء والأفعال العامة أو استخراج الجذور.
            </p>
          </div>
        </div>
      </LabDrawer>

      {/* Word Verses Modal */}
      {!analysisPending && selectedWordForModal && currentSurah && (
        <WordVersesModal
          isOpen={!!selectedWordForModal}
          onClose={() => setSelectedWordForModal(null)}
          word={selectedWordForModal}
          wordItem={selectedWordItemForModal}
          surahName={analysis.surahName}
          surahNumber={analysis.surahNumber}
          totalSurahAyahs={currentSurah.totalAyahs || 0}
          corpusSurah={currentSurah}
          lexicalOptions={effectiveLexicalOptionsForModal}
          normalizationLevel={effectiveNormLevelForModal}
          activeProfile={activeProfile}
          onOpenInReader={onSelectSurah}
        />
      )}
    </div>
  );
};

export const LexicalRichnessLab = React.memo(LexicalRichnessLabComponent);
export default LexicalRichnessLab;
