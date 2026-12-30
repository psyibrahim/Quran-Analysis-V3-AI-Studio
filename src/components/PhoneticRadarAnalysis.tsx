import { displayNumber } from '../utils/displayNumber';
import { useLabWorker, type LabJob } from '../hooks/useLabWorker';
import React, { useState, useMemo } from 'react';
import {
  AudioLines, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ExternalLink,
  Info, Layers, PauseCircle, PlayCircle, Search, SlidersHorizontal
} from 'lucide-react';
import { MakharijOverview } from './MakharijOverview';
import type { Region } from './MakharijMap';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { SurahData, LetterStatsData } from '../types';
import { 
  analyzeSurahTajweed, 
  SurahTajweedAnalysis,
  TajweedEvent,
  RuleCategoryBreakdown,
  TajweedPauseMode,
  TajweedRiwayahInput,
  checkTajweedRiwayahCompatibility
} from '../utils/phonetics';
import {
  buildPhoneticUnitsRadarViewModel,
  formatPhoneticOriginLabel,
  PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
  PhoneticUnitsRadarViewModel
} from '../utils/phoneticUnitsAdapter';
import {
  buildPhoneticRadarAndMakharijAnalysis,
  PhoneticRadarAndMakharijViewModel,
} from '../utils/phoneticRadarAdapter';
import { formatSurahName } from '../utils/arabic';
import {
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { PhoneticUnitsExplorer } from './PhoneticUnitsExplorer';
import { ExportMenu } from './export/ExportMenu';
import {
  buildPhoneticRadarExportPayload,
  type ExportScopeOption,
} from '../export';

interface PhoneticRadarAnalysisProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  selectedSurahNumber?: number;
  onSelectSurah?: (surahNum: number) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  riwayah?: TajweedRiwayahInput;
  isActive?: boolean;
}

export interface TajweedSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export function filterTajweedEvents(
  allEvents: TajweedEvent[],
  selectedEventCategory: string,
  eventSearchQuery: string,
  searchOptions: TajweedSearchOptions
): TajweedEvent[] {
  let list = allEvents;
  if (selectedEventCategory !== 'all') {
    list = list.filter(e => e.category === selectedEventCategory);
  }
  const q = eventSearchQuery.trim();
  if (q) {
    const effectiveQ = eventSearchQuery;
    const parsed = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    list = list.filter(
      e =>
        engine.isTextMatch(e.word, effectiveQ, searchOptions) ||
        engine.isTextMatch(e.nameArabic, effectiveQ, searchOptions) ||
        engine.isTextMatch(e.description, effectiveQ, searchOptions) ||
        parsed.terms.some(t => String(e.verseNumber) === t)
    );
  }
  return list;
}

export const PhoneticRadarAnalysis: React.FC<PhoneticRadarAnalysisProps> = ({
  surahs,
  letterStats: _letterStats,
  selectedSurahNumber = 1,
  onSelectSurah,
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch,
  riwayah: explicitRiwayah,
  isActive = true
}) => {

  // Quran Context for corpus access
  const { corpus, activeMushaf, activeMeta, jumpToReaderVerse } = useQuranCorpus();

  const resolvedRiwayah: TajweedRiwayahInput =
    explicitRiwayah ??
    (activeMushaf === 'kufi' ? 'hafs' : activeMushaf === 'madani' ? 'warsh' : 'unspecified');

  const riwayahCompatibility = useMemo(
    () => checkTajweedRiwayahCompatibility(resolvedRiwayah),
    [resolvedRiwayah]
  );

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);

  const [activeSurahNum, setActiveSurahNum] = useState<number>(selectedSurahNumber);
  const [activeTab, setActiveTab] = useState<'traits' | 'phonetic_units' | 'tajweed'>('traits');
  const [region, selectRegion] = useState<Region>('lisan');
  const [letter, selectLetter] = useState<string>();
  const [showWords, setShowWords] = useState(false);
  const [pauseMode, setPauseMode] = useState<TajweedPauseMode>('verse_endings');
  const [selectedEventCategory, setSelectedEventCategory] = useState<string>('all');
  const [eventSearchQuery, setEventSearchQuery] = useState<string>('');
  const [showExplanation, setShowExplanation] = useState<boolean>(false);

  // Sync state if selectedSurahNumber changes externally
  React.useEffect(() => {
    if (selectedSurahNumber && selectedSurahNumber !== activeSurahNum) {
      setActiveSurahNum(selectedSurahNumber);
    }
  }, [selectedSurahNumber]);

  const currentSurah = useMemo(() => {
    return surahs.find(s => s.number === activeSurahNum) || surahs[0];
  }, [surahs, activeSurahNum]);

  // Ayahs from corpus for real vocalized text analysis
  const currentSurahAyahs = useMemo(() => {
    const foundCorpusSurah = corpus?.find(s => s.number === activeSurahNum);
    return foundCorpusSurah?.ayahs || [];
  }, [corpus, activeSurahNum]);

  // 1. Phonetic Radar & Makharij Analysis powered solely by phoneticRadarAdapter (Hafs-only, Waqf/Wasl aware)
  const radarJob = useMemo<Extract<LabJob, { type: 'radar' }> | null>(() =>
    isActive && activeTab === 'traits' ? {
      type: 'radar',
      options: { surahNumber: activeSurahNum, riwayah: resolvedRiwayah, radarPauseMode: pauseMode },
    } : null, [isActive, activeTab, activeSurahNum, resolvedRiwayah, pauseMode]);
  const localRadar = React.useCallback(() => buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: activeSurahNum, hafsCorpus: corpus, riwayah: resolvedRiwayah, radarPauseMode: pauseMode,
  }), [activeSurahNum, corpus, resolvedRiwayah, pauseMode]);
  const radarAnalysis = useLabWorker<PhoneticRadarAndMakharijViewModel>(corpus, radarJob, localRadar);
  const radarPending = radarJob !== null && !radarAnalysis;

  // 2. Calculate Real Contextual Tajweed Events (only when Riwayah is supported)
  const tajweedAnalysis = useMemo<SurahTajweedAnalysis>(() => {
    return analyzeSurahTajweed(currentSurahAyahs, activeSurahNum, {
      pauseMode,
      riwayah: resolvedRiwayah
    });
  }, [currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

  const [hasVisitedPhoneticUnits, setHasVisitedPhoneticUnits] = useState<boolean>(false);
  React.useEffect(() => {
    if (isActive && activeTab === 'phonetic_units') {
      setHasVisitedPhoneticUnits(true);
    }
  }, [isActive, activeTab]);

  const lastPhoneticUnitsCacheRef = React.useRef<{
    ayahs: typeof currentSurahAyahs;
    surahNumber: number;
    pauseMode: TajweedPauseMode;
    riwayah: TajweedRiwayahInput;
    viewModel: PhoneticUnitsRadarViewModel;
  } | null>(null);

  // The map and the explorer share the same lazy, context-specific word analysis.
  const needsUnits = isActive && (activeTab === 'phonetic_units' || (activeTab === 'traits' && showWords && !!radarAnalysis?.isSupported));
  const phoneticUnitsView = useMemo<PhoneticUnitsRadarViewModel | null>(() => {
    if (!needsUnits) {
      return lastPhoneticUnitsCacheRef.current?.viewModel ?? null;
    }
    const cached = lastPhoneticUnitsCacheRef.current;
    if (
      cached &&
      cached.ayahs === currentSurahAyahs &&
      cached.surahNumber === activeSurahNum &&
      cached.pauseMode === pauseMode &&
      cached.riwayah === resolvedRiwayah
    ) {
      return cached.viewModel;
    }
    const vm = buildPhoneticUnitsRadarViewModel(currentSurahAyahs, activeSurahNum, {
      riwayah: resolvedRiwayah,
      radarPauseMode: pauseMode,
    });
    lastPhoneticUnitsCacheRef.current = {
      ayahs: currentSurahAyahs,
      surahNumber: activeSurahNum,
      pauseMode,
      riwayah: resolvedRiwayah,
      viewModel: vm,
    };
    return vm;
  }, [needsUnits, currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

  const handleOpenAyahInReader = React.useCallback(
    (surahNum: number, verseNum?: number) => {
      if (onOpenInReader) {
        onOpenInReader(surahNum, verseNum);
      } else {
        jumpToReaderVerse(surahNum, verseNum);
      }
    },
    [onOpenInReader, jumpToReaderVerse]
  );

  const activeSearchOptions = useMemo<TajweedSearchOptions>(
    () => ({
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    }),
    [
      unifiedSearch.searchMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const eventSearchParsed = useMemo(
    () => parseSearchQuery(eventSearchQuery, { mode: unifiedSearch.searchMode }),
    [eventSearchQuery, unifiedSearch.searchMode]
  );

  // Filtered Tajweed Events for interactive explorer
  const filteredEvents = useMemo(() => {
    if (!tajweedAnalysis.isSupported) return [];
    return filterTajweedEvents(
      tajweedAnalysis.allEvents,
      selectedEventCategory,
      eventSearchQuery,
      activeSearchOptions
    );
  }, [tajweedAnalysis, selectedEventCategory, eventSearchQuery, activeSearchOptions]);

  const hasTajweedFilters =
    activeTab === 'tajweed' &&
    (selectedEventCategory !== 'all' || eventSearchQuery.trim().length > 0);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (activeTab === 'phonetic_units' || !currentSurah) return [];

    const makeRadar = () =>
      radarAnalysis &&
      radarAnalysis.surahNumber === activeSurahNum &&
      radarAnalysis.riwayah === resolvedRiwayah &&
      radarAnalysis.appliedContext.radarPauseMode === pauseMode
        ? radarAnalysis
        : buildPhoneticRadarAndMakharijAnalysis({
            surahNumber: activeSurahNum,
            hafsCorpus: corpus,
            riwayah: resolvedRiwayah,
            radarPauseMode: pauseMode,
          });

    const totalEvents = tajweedAnalysis.isSupported ? tajweedAnalysis.allEvents.length : 0;
    const baseCountForScope = (eventsLen: number) => {
      if (activeTab === 'tajweed') return eventsLen;
      const radarCount = radarAnalysis?.isSupported
        ? radarAnalysis.radarAxes.length + radarAnalysis.makharijBars.length
        : 0;
      return radarCount + eventsLen;
    };

    const buildPayloadFor = (scope: ExportScopeOption['scope']) => {
      const exportRadar = makeRadar();
      const events =
        scope === 'filtered'
          ? filteredEvents
          : tajweedAnalysis.isSupported
          ? tajweedAnalysis.allEvents
          : [];

      return buildPhoneticRadarExportPayload({
        surahNumber: currentSurah.number,
        surahName: currentSurah.name,
        radarAnalysis: exportRadar,
        tajweedAnalysis,
        tajweedEvents: events,
        totalTajweedEventsCount: totalEvents,
        scope,
        pauseMode,
        activeTab: activeTab === 'tajweed' ? 'tajweed' : 'traits',
        mushaf: {
          id: activeMushaf,
          name: activeMeta.name,
          riwayah: activeMeta.riwayah,
        },
        riwayahLabel: exportRadar.riwayahLabelArabic || riwayahCompatibility.labelArabic,
        selectedEventCategory: scope === 'all' ? 'all' : selectedEventCategory,
        eventSearchQuery: scope === 'all' ? undefined : eventSearchQuery,
        searchMode: scope === 'all' ? undefined : activeSearchOptions.mode,
        unsupportedMessage: PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
      });
    };

    const list: ExportScopeOption[] = [];
    const totalAllCount = baseCountForScope(totalEvents);

    if (hasTajweedFilters) {
      list.push({
        scope: 'filtered',
        label: 'الشواهد المطابقة للتصفية الحالية',
        count: baseCountForScope(filteredEvents.length),
        totalAvailableCount: totalAllCount,
        buildPayload: () => buildPayloadFor('filtered'),
      });
    }

    list.push({
      scope: 'all',
      label:
        activeTab === 'tajweed'
          ? 'جميع شواهد وأحكام التجويد بالسورة'
          : 'التقرير الصوتي والتجويدي الكامل للسورة',
      count: totalAllCount,
      totalAvailableCount: totalAllCount,
      buildPayload: () => buildPayloadFor('all'),
    });

    return list;
  }, [
    activeTab,
    activeSurahNum,
    activeMushaf,
    activeMeta.name,
    activeMeta.riwayah,
    currentSurah,
    corpus,
    resolvedRiwayah,
    pauseMode,
    radarAnalysis,
    tajweedAnalysis,
    filteredEvents,
    hasTajweedFilters,
    riwayahCompatibility.labelArabic,
    selectedEventCategory,
    eventSearchQuery,
    activeSearchOptions.mode,
  ]);

  const currentIndex = surahs.indexOf(currentSurah);
  const tabs = [
    { id: 'traits', label: 'الصفات والمخارج الذاتية للحروف', compact: 'المخارج والصفات', icon: AudioLines },
    { id: 'phonetic_units', label: 'الوحدات الصوتية', compact: '', icon: Layers },
    { id: 'tajweed', label: 'مختبر الأحداث التجويدية السياقية', compact: 'التجويد', icon: BookOpen },
  ] as const;

  return (
    <div className="mk-lab" dir="rtl">
      <div className="mk-toolbar">
        <div className="mk-title">
          <div><AudioLines size={26} /></div>
          <div>
            <h2>مختبر مخارج الحروف</h2>
            <span>{riwayahCompatibility.labelArabic}<span className="mk-source"> · تحليل من النص المشكول</span></span>
          </div>
        </div>
        <div className="mk-choose">
          <button type="button" disabled={currentIndex <= 0} aria-label="السورة السابقة"
            onClick={() => setActiveSurahNum(surahs[currentIndex - 1].number)}><ChevronRight size={18}/></button>
          <select aria-label="اختر السورة" value={activeSurahNum} onChange={event => setActiveSurahNum(Number(event.target.value))}>
            {surahs.map(s => <option key={s.number} value={s.number}>{s.number}. {formatSurahName(s.name)}</option>)}
          </select>
          <button type="button" disabled={currentIndex >= surahs.length - 1} aria-label="السورة التالية"
            onClick={() => setActiveSurahNum(surahs[currentIndex + 1].number)}><ChevronLeft size={18}/></button>
        </div>
        <span className="mk-meta">{currentSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {currentSurahAyahs.length} آية
          {tajweedAnalysis.isSupported && ` · ${tajweedAnalysis.totalWords} كلمة`}</span>
        <div className="mk-actions">
          <button type="button" className="mk-action" aria-expanded={showExplanation}
            onClick={() => setShowExplanation(value => !value)}><Info size={16}/> المنهج</button>
          {onSelectSurah && <button type="button" className="mk-action"
            onClick={() => onSelectSurah(activeSurahNum)}><ExternalLink size={16}/> بطاقة السورة</button>}
          {activeTab !== 'phonetic_units' && <ExportMenu scopes={exportScopes}
            defaultScope={hasTajweedFilters ? 'filtered' : 'all'} disabled={radarPending}
            buttonLabel="تصدير"
            fileName={`الصوتيات_والتجويد_سورة_${currentSurah.number}_${currentSurah.name}_${pauseMode}`} />}
        </div>
      </div>
      {showExplanation && <section className="mk-panel mk-guide">
        <div><h3>من الرسم إلى النطق</h3>
          <p>يستنتج المختبر الوحدات الصوتية من ضبط النص برواية حفص، ويحسب الحرف المشدّد وحدتين. لا يقيس أداء قارئ أو تسجيلًا صوتيًا.</p></div>
        <div><h3>المخرج والصفة</h3>
          <p>المخرج موضع النطق بالحرف، والصفة تصف كيفية نطقه. اختر مخرجًا على الخريطة التخطيطية، ثم حرفًا لقراءة صفاته. تُحسب نسب الصفات من الصوامت وحدها.</p></div>
        <div><h3>الوقف والوصل</h3>
          <p>يُسكّن الوقف أواخر الآيات، ويصل الوصل التام آخر كل آية بأول التالية. تتغير بعض الأحكام تبعًا لذلك، ومنها القلقلة والمد العارض للسكون.</p></div>
        <div><h3>الأحكام في سياقها</h3>
          <p>لا يلزم من ظهور حرف من «قطب جد» وقوع القلقلة. تتطلب القلقلة سكونًا، وتتغيّر مرتبتها عند الوقف بحسب التشديد. افتح التجويد لفحص الشواهد.</p></div>
      </section>}
      <div className="mk-nav">
        <div role="group" aria-label="أقسام المختبر" className="mk-tabs">
          {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}>
            <tab.icon size={17}/><span className={tab.id === 'phonetic_units' ? '' : 'mk-long'}>{tab.label}</span>
            <span className="mk-compact">{tab.compact}</span>
          </button>)}
        </div>
        {riwayahCompatibility.supported && <div className="mk-mode" role="group" aria-label="فرضية القراءة">
          <button type="button" onClick={() => setPauseMode('verse_endings')} aria-pressed={pauseMode === 'verse_endings'}>
            <PauseCircle size={16}/> الوقف على رؤوس الآي</button>
          <button type="button" onClick={() => setPauseMode('continuous')} aria-pressed={pauseMode === 'continuous'}>
            <PlayCircle size={16}/> الوصل التام</button>
        </div>}
      </div>
      {radarPending && <div data-worker-pending role="status" className="mk-panel mk-loading">
        <AudioLines size={28}/> جارٍ حساب مخارج الحروف والمتوسط القرآني…
      </div>}
      {activeTab === 'traits' && !radarPending && radarAnalysis && (!radarAnalysis.isSupported || !radarAnalysis.surah) &&
        <div className="mk-panel mk-notice" data-testid="traits-unsupported-riwayah-notice">
          <h3>تحليل المخارج غير متاح حاليًا لرواية {radarAnalysis.riwayahLabelArabic || riwayahCompatibility.labelArabic}</h3>
          <p>{radarAnalysis.unsupportedReason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE}</p>
        </div>}
      {activeTab === 'traits' && radarAnalysis?.isSupported && radarAnalysis.surah && (() => {
        const { coverage } = radarAnalysis.surah;
        const quranMetrics = radarAnalysis.quranAverage;
        const hasQuranAverage = radarAnalysis.corpusStatus.isAvailable && !!quranMetrics;
        return (
          <div className="mk-content" data-testid="traits-supported-content">
            <MakharijOverview analysis={radarAnalysis} metrics={radarAnalysis.surah} name={formatSurahName(currentSurah.name)}
              region={region} select={id => {
                if (id !== region) selectLetter(undefined);
                selectRegion(id);
              }}
              letter={letter} selectLetter={selectLetter}
              evidence={{
                units: showWords && needsUnits ? phoneticUnitsView?.units : undefined,
                toggle: () => setShowWords(value => !value),
                open: verse => handleOpenAyahInReader(activeSurahNum, verse),
              }}/>
            <details data-testid="traits-coverage-panel" className="mk-panel mk-fold">
              <summary><strong>التغطية وحدود التحليل</strong>
                <span>المصنّف في المخارج {coverage.classifiedMakharijPctOfEmitted}% · الصوامت {coverage.classifiedConsonantsPctOfEmitted}% من مجموع الوحدات</span>
                <ChevronDown size={17}/>
              </summary>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-[11px] tabular-nums">
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الوحدات المحللة (المصدرة)</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{displayNumber(coverage.totalUnitsEmitted)}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">محققة: {displayNumber(coverage.totalRealizedUnits)}</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الحركات القصيرة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{displayNumber(coverage.shortVowelsCount)}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">غير داخلة بمقام المخارج</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الساقطة / غير المنطوقة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{displayNumber((coverage.silentCount + coverage.hamzatWaslDroppedCount))}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">صامتة: {displayNumber(coverage.silentCount)} · وصل: {displayNumber(coverage.hamzatWaslDroppedCount)}</div>
                </div>
                <div className="p-2 rounded-[5px] border border-amber-500/35 bg-amber-500/10">
                  <div className="text-amber-900 dark:text-amber-200 font-sans-arabic text-[10.5px]">الوحدات غير المحسومة</div>
                  <div className="font-bold text-amber-950 dark:text-amber-100">{displayNumber(coverage.unresolvedCount)}</div>
                  <div className="text-[10px] text-amber-800 dark:text-amber-300">{coverage.unresolvedPctOfEmitted}% من المصدرة</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الوحدات المستبعدة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{displayNumber(coverage.excludedCount)}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">فواتح السور المقطعة</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">حالات الرجوع الاحتياطي</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{displayNumber(coverage.adapterFallbackCount)}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">Adapter Fallback</div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
                لا يحسم المحرك الحالي جميع الظواهر التجويدية السياقية أو القرائية (مثل الإخفاء الحقيقي أو الإدغام الناقص)، لذا تُعزل الوحدات غير المحسومة والمستبعدة صراحةً ولا تُدمج في نسب الصفات أو المخارج. كما يظل مختبر الأحداث التجويدية السياقية في التبويب المجاور مستقلاً بمقاماته عن هذا التوزيع.
                {hasQuranAverage && quranMetrics
                  ? ` (المصحف الكامل: ${displayNumber(quranMetrics.coverage.unresolvedCount)} وحدة غير محسومة، و${displayNumber(quranMetrics.coverage.excludedCount)} مستبعدة، و${displayNumber(quranMetrics.coverage.adapterFallbackCount)} رجوع احتياطي).`
                  : ''}
              </p>

              {(coverage.unresolvedBreakdown.length > 0 || coverage.excludedBreakdown.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {coverage.unresolvedBreakdown.length > 0 && (
                    <div
                      data-testid="traits-unresolved-breakdown"
                      className="p-3 rounded-[6px] border border-amber-500/35 bg-amber-500/5 space-y-2"
                    >
                      <div className="font-bold text-amber-900 dark:text-amber-200">
                        تفصيل الوحدات غير المحسومة ({displayNumber(coverage.unresolvedCount)}):
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {coverage.unresolvedBreakdown.map((item) => (
                          <div
                            key={`${item.origin}::${item.reason}`}
                            className="p-2 rounded-[5px] border border-amber-500/25 bg-white/70 dark:bg-black/20 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              <span>{formatPhoneticOriginLabel(item.origin)}</span>
                              <span className="font-mono tabular-nums">{displayNumber(item.count)}</span>
                            </div>
                            <p className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC]">{item.reason}</p>
                            {item.samples.length > 0 && (
                              <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] font-heading">
                                أمثلة: {item.samples.join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {coverage.excludedBreakdown.length > 0 && (
                    <div
                      data-testid="traits-excluded-breakdown"
                      className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2"
                    >
                      <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        تفصيل الوحدات المستبعدة ({displayNumber(coverage.excludedCount)}):
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {coverage.excludedBreakdown.map((item) => (
                          <div
                            key={`${item.origin}::${item.reason}`}
                            className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              <span>{formatPhoneticOriginLabel(item.origin)}</span>
                              <span className="font-mono tabular-nums">{displayNumber(item.count)}</span>
                            </div>
                            <p className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC]">{item.reason}</p>
                            {item.samples.length > 0 && (
                              <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] font-heading">
                                أمثلة: {item.samples.join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </details>
          </div>
        );
      })()}

      {activeTab === 'tajweed' && !tajweedAnalysis.isSupported && (
        <div className="mk-panel mk-notice" data-testid="tajweed-unsupported-riwayah-notice">
          <h3>الأحكام التجويدية غير متاحة لرواية {riwayahCompatibility.labelArabic}</h3>
          <p>{tajweedAnalysis.unsupportedReason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE}</p>
          <p>اختر المصحف الكوفي برواية حفص عن عاصم من شريط التطبيق لعرض التحليل.</p>
        </div>
      )}
      {activeTab === 'tajweed' && tajweedAnalysis.isSupported && (
        <div className="mk-content">
          <TajweedGroups analysis={tajweedAnalysis} selected={selectedEventCategory} select={setSelectedEventCategory}/>
          <div className="mk-panel mk-evidence">
            <div className="mb-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3>مستكشف شواهد وأمثلة الأحداث التجويدية بالسورة</h3>
                  <p role="status">{filteredEvents.length} من {tajweedAnalysis.allEvents.length} · اضغط على رقم الآية لفتحها في المصحف</p>
                </div>
                <div className="mk-filters">
                  <div>
                    <div className="relative">
                      <Search className="w-4 h-4 absolute right-2.5 top-2.5" />
                      <input type="search" aria-label="البحث في الشواهد" placeholder="كلمة أو حكم أو رقم آية"
                        value={eventSearchQuery} onChange={e => setEventSearchQuery(e.target.value)}/>
                    </div>
                    {eventSearchQuery.trim() && eventSearchParsed.kind === 'invalid' && <p>{eventSearchParsed.error}</p>}
                  </div>
                  <button type="button" className="mk-action" aria-expanded={showSearchOptions}
                    onClick={() => setShowSearchOptions(v => !v)}><SlidersHorizontal size={16}/> خيارات البحث</button>
                  {hasTajweedFilters && <button type="button" className="mk-action"
                    onClick={() => {setEventSearchQuery(''); setSelectedEventCategory('all');}}>مسح التصفية</button>}
                </div>
              </div>

              {showSearchOptions && (
                <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
                  <SearchModeControl
                    compact
                    mode={unifiedSearch.searchMode}
                    onModeChange={unifiedSearch.setSearchMode}
                    rules={unifiedSearch.orthographicRules}
                    presets={unifiedSearch.presets}
                    activePresetId={unifiedSearch.activePresetId}
                    isCustomModified={unifiedSearch.isCustomModified}
                    isSettingsOpen={unifiedSearch.isSettingsOpen}
                    onToggleSettings={() => unifiedSearch.setIsSettingsOpen(v => !v)}
                    onUpdateRule={unifiedSearch.updateRule}
                    onApplyPreset={unifiedSearch.applyPreset}
                    onSavePreset={unifiedSearch.savePreset}
                    onDeletePreset={unifiedSearch.deletePreset}
                    onResetDefaults={unifiedSearch.resetDefaultRules}
                    mushafRasmRules={unifiedSearch.mushafRasmRules}
                    isRasmCustomModified={unifiedSearch.isRasmCustomModified}
                    isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
                    onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(v => !v)}
                    onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
                    onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
                    onInsertRasmChar={ch => setEventSearchQuery(prev => prev + ch)}
                  />
                </div>
              )}
            </div>
            <TajweedEvidence events={filteredEvents} open={verse => handleOpenAyahInReader(activeSurahNum, verse)}/>
          </div>
        </div>
      )}

      {(hasVisitedPhoneticUnits || activeTab === 'phonetic_units') && phoneticUnitsView && (
        <div style={{ display: activeTab === 'phonetic_units' ? 'block' : 'none' }}>
          <PhoneticUnitsExplorer
            viewModel={phoneticUnitsView}
            surah={currentSurah}
            ayahs={currentSurahAyahs}
            pauseMode={pauseMode}
            unifiedSearch={unifiedSearch}
            corpus={corpus}
            onOpenInReader={handleOpenAyahInReader}
          />
        </div>
      )}

    </div>
  );
};

function TajweedGroups({ analysis: a, selected, select }: {
  analysis: SurahTajweedAnalysis; selected: string; select: (category: string) => void;
}) {
  const { qalqalah: q, noonTanween: n, meemSakinah: m, madd, tafkheemTarqeeq: t } = a;
  const groups: { id: TajweedEvent['category']; title: string; rules: [string, RuleCategoryBreakdown][] }[] = [
    { id: 'qalqalah', title: 'أحداث القلقلة الفعلية', rules: [['صغرى', q.sughra], ['كبرى', q.kubra], ['أكبر', q.akbar]] },
    { id: 'noon_tanween', title: 'النون الساكنة والتنوين', rules: [
      ['إظهار حلقي', n.izharHalqi], ['إدغام بغنة', n.idghamWithGhunnah], ['إدغام بغير غنة', n.idghamWithoutGhunnah],
      ['إقلاب', n.iqlab], ['إخفاء حقيقي', n.ikhfaHaqiqi],
    ] },
    { id: 'meem_sakinah', title: 'الميم الساكنة', rules: [['إخفاء شفوي', m.ikhfaShafawi], ['إدغام شفوي', m.idghamShafawi], ['إظهار شفوي', m.izharShafawi]] },
    { id: 'mushaddad_ghunnah', title: 'الغنّة المشدّدة', rules: [['النون', a.mushaddadGhunnah.noon], ['الميم', a.mushaddadGhunnah.meem]] },
    { id: 'madd', title: 'المدود', rules: [
      ['طبيعي', madd.maddTabii], ['متصل', madd.maddMuttasil], ['منفصل', madd.maddMunfasil], ['لازم', madd.maddLazim],
      ['عارض للسكون', madd.maddAarid], ['عوض', madd.maddIwad], ['بدل', madd.maddBadal],
    ] },
    { id: 'tafkheem_tarqeeq', title: 'التفخيم والترقيق', rules: [
      ['راء مفخمة', t.raMufakhkhamah], ['راء مرققة', t.raMuraqqaqah],
      ['لام الجلالة المفخمة', t.lamLafzJalalahMufakhkhamah], ['لام الجلالة المرققة', t.lamLafzJalalahMuraqqaqah],
    ] },
    { id: 'leen', title: 'حرفا اللين', rules: [['واو اللين', a.leen.wawLeen], ['ياء اللين', a.leen.yaLeen]] },
  ];
  const active = groups.find(group => group.id === selected);
  return <section className="mk-panel mk-groups">
    <header><h3>أبواب التجويد</h3><span>اختر بابًا لعرض أحكامه وشواهده</span>
      <span className="mk-total">{a.densities.totalTajweedEventsPerAyah} حدث لكل آية</span>
    </header>
    <div className="mk-categories">
      <button type="button" aria-pressed={selected === 'all'} onClick={() => select('all')}>جميع الشواهد<b>{a.allEvents.length}</b></button>
      {groups.map(group => <button type="button" key={group.id} onClick={() => select(group.id)} aria-pressed={group.id === selected}>
        {group.title}<b>{group.rules.reduce((sum, [, rule]) => sum + rule.count, 0)}</b>
      </button>)}
    </div>
    {active ? <div className="mk-breakdown">
      {active.rules.map(([label, rule]) => <span key={label}>{label} <b>{rule.count}</b>
        {selected === 'qalqalah' && ` (${rule.percentage}%)`}</span>)}
    </div> : <p>{a.pauseMode === 'verse_endings'
      ? 'يفترض التحليل الوقف على آخر كل آية، فيراعي القلقلة عند الوقف والمد العارض للسكون ومد العوض.'
      : 'يصل التحليل آخر كل آية بأول الآية التالية، فتُحسب أحكام الوصل عبر فواصل الآيات.'}</p>}
  </section>;
}

function TajweedEvidence({ events, open }: { events: TajweedEvent[]; open: (verse: number) => void }) {
  const [page, setPage] = useState(0);
  const size = 25;
  React.useEffect(() => setPage(0), [events]);
  const pages = Math.ceil(events.length / size);
  if (!pages) return <p className="mk-empty">لا توجد أحداث تجويدية مطابقة للتصفية الحالية في هذه السورة.</p>;
  return <>
    {pages > 1 && <div className="mk-pager">
      <button type="button" className="mk-action" disabled={!page} onClick={() => setPage(page - 1)}>السابق</button>
      صفحة {page + 1} من {pages}
      <button type="button" className="mk-action" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>التالي</button>
    </div>}
    <div className="mk-witnesses" key={page}>
      {events.slice(page * size, (page + 1) * size).map(ev => <article key={ev.id}>
        <button type="button" onClick={() => open(ev.verseNumber)} className="mk-action" aria-label={`فتح الآية ${ev.verseNumber} في المصحف`}>
          <BookOpen size={15}/> {ev.verseNumber}
        </button>
        <strong>{ev.word}</strong>
        <b>{ev.nameArabic}</b>
        <p>{ev.description}</p>
      </article>)}
    </div>
  </>;
}
