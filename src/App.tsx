import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AppearanceProvider } from './context/AppearanceContext';
import { AppearanceModal } from './components/AppearanceModal';
import { QuranCorpusProvider, useQuranCorpus } from './context/QuranCorpusContext';
import { LabPanel } from './components/LabPanel';
import { Navbar } from './components/Navbar';
import type { SurahDetailTabId } from './components/SurahDetailModal';
import { WORD_FREQUENCIES_LEGACY_STORAGE_KEYS } from './labs/wordFrequencies/labState';
import { StatisticalStandardsProvider, useStatisticalStandards } from './context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats, getEffectiveSimilarityMatrix } from './utils/statisticalStandardsIntegration';
import { ActiveTab, SurahData } from './types';
import { formatSurahName } from './utils/arabic';
import { ArrowRight, X } from 'lucide-react';
import { ToolGuideProvider } from './context/ToolGuideContext';
import { ToolGuideModal } from './components/toolGuide/ToolGuideModal';
import { OverlayProvider } from './components/overlay/OverlayContext';
import { HomeView, ToolPath } from './components/HomeView';
import { DisplayModePicker } from './components/DisplayModePicker';
import './components/launcher.css';
import type { HomeLabGroupDefinition } from './data/labCatalog';
import type { Query as RelationQuery } from './labs/relations/model';

import { labLoaders, preloadLab } from './labLoaders';

const QuranReader = lazy(labLoaders['quran-reader']);
const SurahExplorer = lazy(labLoaders['explorer']);
const LettersLab = lazy(labLoaders['letters-heatmap']);
const SurahComparator = lazy(labLoaders['comparator']);
const SimilarityClusters = lazy(labLoaders['similarity-closest']);
const MeccanMedinanLab = lazy(labLoaders['meccan-medinan']);
const MushafComparisonLab = lazy(labLoaders['mushaf-direct']);
const MushafDiffTable = lazy(labLoaders['mushaf-diff-table']);
const VerseEndingsLab = lazy(labLoaders['verse-endings']);
const LexicalRichnessLab = lazy(labLoaders['lexical-richness']);
const WordComparatorLab = lazy(labLoaders['word-comparator']);
const OpeningsAndFamiliesLab = lazy(labLoaders['openings-families']);
const QuranicPositionExplorer = lazy(labLoaders['position-explorer']);
const PrimePositionsLab = lazy(labLoaders['prime-positions']);
const DiscoveryLab = lazy(labLoaders.discovery);
const PassagesLab = lazy(labLoaders.passages);
const RelationsLab = lazy(labLoaders.relations);
const StatisticalStandardsLab = lazy(labLoaders['statistical-standards']);
const SurahDetailModal = lazy(labLoaders['surah-detail']);
const Dashboard = lazy(labLoaders['dashboard']);
const MutashabihatLab = lazy(labLoaders['mutashabihat-lab']);
const WordFrequenciesLab = lazy(labLoaders['word-frequencies']);
const MethodologyReferencePage = lazy(labLoaders['methodology-reference']);

const LabLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="w-full min-h-[280px] flex flex-col items-center justify-center rounded-[8px] border border-[#DED8C9]/80 dark:border-[#243633] bg-[#FBF9F2]/70 dark:bg-[#14201F]/70 p-8 text-center"
  >
    <p className="text-sm font-medium text-[#53605E] dark:text-[#A8BCB9]">
      جاري تهيئة بيئة المختبر...
    </p>
  </div>
);
import {
  UiExperienceMode,
  loadUiExperienceMode,
  saveUiExperienceMode,
} from './utils/uiExperienceMode';

interface AppContentProps {
  uiExperienceMode: UiExperienceMode;
  onChangeMode: (mode: UiExperienceMode) => void;
}

function AppContent({ uiExperienceMode, onChangeMode }: AppContentProps) {
  const isClassicReader = uiExperienceMode === 'classic-reader';
  const [activeView, setActiveView] = useState<'home' | 'lab'>('home');
  const [activeTab, setActiveTab] = useState<ActiveTab>('quran-reader');
  const [hasEnteredLab, setHasEnteredLab] = useState<boolean>(false);
  const [homeResetNonce, setHomeResetNonce] = useState<number>(0);
  const [homeGroup, setHomeGroup] = useState<HomeLabGroupDefinition | null>(null);

  // Clear any legacy preference keys from localStorage so the application always starts clean
  useEffect(() => {
    try {
      const keysToRemove = [
        'quran_active_mushaf',
        'quran_fatihah_basmalah',
        'quran_app_active_tab',
        'quran_mushaf_view_mode',
        'quran_letters_subtab',
        'quran_alphabet_sort_mode',
        'quran_letters_heatmap_filter',
        'quran_letters_heatmap_metric',
        'quran_letters_alphabet_metric',
        'quran_cumulative_chart_mode',
        'quran_cumulative_surah_ids',
        'quran_cumulative_metric_mode',
        'quran_cumulative_order_mode',
        'quran_cumulative_letter',
        'quran_preferred_surah_metrics',
        ...WORD_FREQUENCIES_LEGACY_STORAGE_KEYS
      ];
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch {}
  }, []);

  type ToolFamily = 
    | 'dashboard'
    | 'quran-reader' 
    | 'explorer' 
    | 'position-explorer'
    | 'prime-positions'
    | 'discovery'
    | 'passages'
    | 'relations'
    | 'comparator' 
    | 'letters' 
    | 'verse-endings'
    | 'lexical-richness'
    | 'word-comparator'
    | 'openings-families'
    | 'similarity' 
    | 'meccan-medinan' 
    | 'mushaf'
    | 'standards'
    | 'mutashabihat'
    | 'word-frequencies';

  function getToolFamily(tab: ActiveTab): ToolFamily {
    if (tab === 'dashboard') return 'dashboard';
    if (tab === 'quran-reader') return 'quran-reader';
    if (tab === 'explorer') return 'explorer';
    if (tab === 'position-explorer') return 'position-explorer';
    if (tab === 'prime-positions') return 'prime-positions';
    if (tab === 'discovery') return 'discovery';
    if (tab === 'passages') return 'passages';
    if (tab === 'relations') return 'relations';
    if (tab === 'comparator') return 'comparator';
    if (tab === 'meccan-medinan') return 'meccan-medinan';
    if (tab === 'verse-endings') return 'verse-endings';
    if (tab === 'lexical-richness') return 'lexical-richness';
    if (tab === 'word-frequencies') return 'word-frequencies';
    if (tab === 'word-comparator') return 'word-comparator';
    if (tab === 'openings-families') return 'openings-families';
    if (tab === 'statistical-standards') return 'standards';
    if (tab === 'mutashabihat-lab') return 'mutashabihat';
    if (tab.startsWith('letters-')) return 'letters';
    if (tab.startsWith('similarity-')) return 'similarity';
    if (tab.startsWith('mushaf-')) return 'mushaf';
    return 'quran-reader';
  }


  const [visitedFamilies, setVisitedFamilies] = useState<Set<ToolFamily>>(() =>
    uiExperienceMode === 'classic-reader'
      ? new Set<ToolFamily>(['quran-reader'])
      : new Set<ToolFamily>()
  );
interface QuickReturnState {
  tab: ActiveTab;
  tabLabel: string;
  scrollY: number;
  readerSurah?: number;
  comparatorSurahs?: number[];
  selectedSurahNumber?: number | null;
  selectedSurahSubTab?: SurahDetailTabId;
}

const TAB_LABELS: Record<ActiveTab, string> = {
  'quran-reader': 'قراءة المصحف',
  'explorer': 'فهرس السور',
  'position-explorer': 'فهرس المواضع القرآنية',
  'prime-positions': 'فهرس المواضع الأولية',
  'discovery': 'مختبر الاكتشاف الحر',
  'passages': 'مختبر الحدود القصوى للمقاطع القرآنية',
  'relations': 'مختبر العلاقات والاكتشاف التلقائي',
  'dashboard': 'لوحة الإحصاءات',
  'comparator': 'مقارنة السور',
  'mushaf-direct': 'مقارنة آيات المصحفين',
  'mushaf-diff-table': 'جدول فوارق المصاحف',
  'meccan-medinan': 'مقارنة المكي والمدني',
  'letters-heatmap': 'خريطة الحروف',
  'letters-comparator': 'مقارنة تكرار الحروف',
  'letters-extremes': 'القيم القصوى للحروف',
  'letters-phonetics': 'مخارج وأصوات الحروف',
  'letters-diacritics': 'حركات التشكيل',
  'letters-cumulative': 'التوزيع التراكمي',
  'verse-endings': 'فواصل الآيات والإيقاع',
  'openings-families': 'عوائل السور وفواتح الحروف',
  'lexical-richness': 'تنوع الألفاظ وتكرارها',
  'word-frequencies': 'مختبر الترددات القرآنية',
  'word-comparator': 'مقارنة الكلمات',
  'similarity-matrix': 'المصفوفة الكاملة',
  'similarity-clusters': 'تحزيب الصحابة ومقارنة مجموعات السور',
  'similarity-closest': 'أقرب السور',
  'statistical-standards': 'مختبر المعايير الإحصائية',
  'mutashabihat-lab': 'مختبر المتشابهات القرآنية'
};

  const [quickReturn, setQuickReturn] = useState<QuickReturnState | null>(null);
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number | null>(null);
  const [surahDetailInitialTab, setSurahDetailInitialTab] = useState<SurahDetailTabId>('letters');
  const surahDetailSubTabRef = React.useRef<SurahDetailTabId>('letters');
  const [comparatorSurahs, setComparatorSurahs] = useState<number[]>([1, 2]);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState(false);
  const methodologySavedScrollYRef = React.useRef(0);
  const { theme } = useTheme();
  
  // Live reactive data from QuranCorpusProvider (respects methodology options)
  const { 
    activeMushaf,
    activeMeta,
    corpus,
    surahs: baseSurahs, 
    letterStats: baseLetterStats, 
    similarityMatrix, 
    macroStats: baseMacroStats,
    selectedReaderSurah,
    setSelectedReaderSurah,
    jumpToReaderVerse
  } = useQuranCorpus();

  const { activeProfile } = useStatisticalStandards();

  // Dynamically resolve the effective surahs, letter statistics, and macro statistics based on the active statistical standard profile
  const { surahs, letterStats, macroStats: effectiveMacroStats, isDynamic } = useMemo(() => {
    return getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats);
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats]);

  // Dynamically resolve the effective similarity matrix based on the active statistical standard profile and active Mushaf
  const effectiveSimilarityMatrix = useMemo(() => {
    return getEffectiveSimilarityMatrix(surahs, similarityMatrix, activeProfile, activeMushaf);
  }, [surahs, similarityMatrix, activeProfile, activeMushaf]);

  // Dynamically resolve the selected surah from the current active dataset
  const selectedSurah = useMemo(() => {
    if (!selectedSurahNumber) return null;
    return surahs.find(s => s.number === selectedSurahNumber) || null;
  }, [selectedSurahNumber, surahs]);

  const markFamilyVisited = useCallback((tab: ActiveTab) => {
    const family = getToolFamily(tab);
    setVisitedFamilies(prev => {
      if (prev.has(family)) return prev;
      const next = new Set(prev);
      next.add(family);
      return next;
    });
  }, []);

  const saveQuickReturn = useCallback(() => {
    const activeSurahObj = selectedSurahNumber != null
      ? surahs.find(s => s.number === selectedSurahNumber)
      : null;
    setQuickReturn({
      tab: activeTab,
      tabLabel: activeSurahObj
        ? `بصمة ${formatSurahName(activeSurahObj.name)}`
        : (TAB_LABELS[activeTab] || 'الأداة السابقة'),
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      readerSurah: selectedReaderSurah,
      comparatorSurahs: [...comparatorSurahs],
      selectedSurahNumber: selectedSurahNumber,
      selectedSurahSubTab: selectedSurahNumber != null ? surahDetailSubTabRef.current : undefined
    });
  }, [activeTab, selectedReaderSurah, comparatorSurahs, selectedSurahNumber, surahs]);

  const handleQuickNavigate = useCallback((targetTab: ActiveTab) => {
    saveQuickReturn();
    setSelectedSurahNumber(null);
    markFamilyVisited(targetTab);
    setActiveTab(targetTab);
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [saveQuickReturn, markFamilyVisited]);

  const handleReturnToPrevious = useCallback(() => {
    if (!quickReturn) return;
    const {
      tab,
      scrollY,
      readerSurah,
      comparatorSurahs: prevComp,
      selectedSurahNumber: prevSurah,
      selectedSurahSubTab: prevSubTab
    } = quickReturn;
    setQuickReturn(null);
    if (readerSurah !== undefined) {
      setSelectedReaderSurah(readerSurah);
    }
    if (prevComp) {
      setComparatorSurahs(prevComp);
    }
    if (prevSubTab) {
      setSurahDetailInitialTab(prevSubTab);
      surahDetailSubTabRef.current = prevSubTab;
    }
    setSelectedSurahNumber(prevSurah ?? null);
    markFamilyVisited(tab);
    setActiveTab(tab);
    setActiveView('lab');
    setHasEnteredLab(true);
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: scrollY, behavior: 'smooth' });
      }
    }, 50);
  }, [quickReturn, setSelectedReaderSurah, markFamilyVisited]);

  // Jump to Quran Reader for a specific surah (and optional specific ayah)
  const handleOpenInReader = useCallback((surahNumber: number, verseNumber?: number) => {
    if (activeTab !== 'quran-reader' || selectedSurahNumber !== null) {
      saveQuickReturn();
    }
    jumpToReaderVerse(surahNumber, verseNumber);
    setSelectedSurahNumber(null);
    markFamilyVisited('quran-reader');
    setActiveTab('quran-reader');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, selectedSurahNumber, saveQuickReturn, jumpToReaderVerse, markFamilyVisited]);

  const handleOpenMethodology = useCallback(() => {
    if (typeof window !== 'undefined') {
      methodologySavedScrollYRef.current = window.scrollY;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setIsMethodologyOpen(true);
  }, []);

  const handleCloseMethodology = useCallback(() => {
    setIsMethodologyOpen(false);
    const savedY = methodologySavedScrollYRef.current;
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      }
    }, 20);
  }, []);

  const handleGoHome = useCallback((group: HomeLabGroupDefinition | null = null) => {
    setIsMethodologyOpen(false);
    setQuickReturn(null);
    setSelectedSurahNumber(null);
    setActiveView('home');
    setHomeGroup(group);
    setHomeResetNonce(prev => prev + 1);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleChangeUiExperienceMode = useCallback((nextMode: UiExperienceMode) => {
    onChangeMode(nextMode);
    if (nextMode === 'classic-reader') {
      markFamilyVisited(activeTab);
      setActiveView('lab');
      setHasEnteredLab(true);
    } else if (isClassicReader) {
      handleGoHome();
      return;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab, isClassicReader, markFamilyVisited, onChangeMode, handleGoHome]);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    setIsMethodologyOpen(false);
    setQuickReturn(null);
    setSelectedSurahNumber(null);
    markFamilyVisited(tab);
    setActiveTab(tab);
    setActiveView('lab');
    setHasEnteredLab(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [markFamilyVisited]);

  const [relationStart, setRelationStart] = useState<{id:number; query?:RelationQuery}>({id:0});
  const findAnalogues = (query:RelationQuery) => {
    setRelationStart(prev => ({id:prev.id+1,query}));
    handleTabChange('relations');
  };

  // A direct link still goes through the normal first-visit display picker.
  useEffect(() => {
    const openLinkedLab = () => {
      if (window.location.hash === '#discovery') handleTabChange('discovery');
      if (window.location.hash === '#passages') handleTabChange('passages');
      if (window.location.hash === '#relations') handleTabChange('relations');
    };
    openLinkedLab();
    window.addEventListener('hashchange', openLinkedLab);
    return () => window.removeEventListener('hashchange', openLinkedLab);
  }, [handleTabChange]);

  // Trigger compare from anywhere
  const handleCompareWith = useCallback((surahNumber: number) => {
    if (activeTab !== 'comparator') {
      saveQuickReturn();
    }
    setSelectedSurahNumber(curr => {
      if (curr && curr !== surahNumber) {
        setComparatorSurahs([curr, surahNumber]);
      } else {
        setComparatorSurahs([surahNumber, surahNumber === 1 ? 2 : 1]);
      }
      return null;
    });
    markFamilyVisited('comparator');
    setActiveTab('comparator');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, saveQuickReturn, markFamilyVisited]);

  const handleCompareDirect = useCallback((surahA: number, surahB: number) => {
    if (activeTab !== 'comparator') {
      saveQuickReturn();
    }
    setComparatorSurahs([surahA, surahB]);
    setSelectedSurahNumber(null);
    markFamilyVisited('comparator');
    setActiveTab('comparator');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, saveQuickReturn, markFamilyVisited]);

  const handleSelectSurah = useCallback((s: SurahData) => {
    setSurahDetailInitialTab('letters');
    surahDetailSubTabRef.current = 'letters';
    setSelectedSurahNumber(s.number);
  }, []);

  const handleSelectSurahNumber = useCallback((surahNumber: number) => {
    setSurahDetailInitialTab('letters');
    surahDetailSubTabRef.current = 'letters';
    setSelectedSurahNumber(surahNumber);
  }, []);

  // Derived active flags and sub-views for consolidated components
  const isLettersActive = activeTab.startsWith('letters-');
  const activeLettersView = useMemo<'heatmap' | 'comparator' | 'alphabet' | 'phonetics' | 'diacritics' | 'cumulative' | null>(() => {
    switch (activeTab) {
      case 'letters-heatmap': return 'heatmap';
      case 'letters-comparator': return 'comparator';
      case 'letters-extremes': return 'alphabet';
      case 'letters-phonetics': return 'phonetics';
      case 'letters-diacritics': return 'diacritics';
      case 'letters-cumulative': return 'cumulative';
      default: return null;
    }
  }, [activeTab]);
  const [lastLettersView, setLastLettersView] = useState<'heatmap' | 'comparator' | 'alphabet' | 'phonetics' | 'diacritics' | 'cumulative'>('heatmap');
  useEffect(() => {
    if (activeLettersView !== null) {
      setLastLettersView(activeLettersView);
    }
  }, [activeLettersView]);
  const lettersView = activeLettersView ?? lastLettersView;

  const isSimilarityActive = activeTab.startsWith('similarity-');
  const similarityView = useMemo<'matrix' | 'closest' | 'clusters-list'>(() => {
    switch (activeTab) {
      case 'similarity-closest': return 'closest';
      case 'similarity-clusters': return 'clusters-list';
      case 'similarity-matrix': return 'matrix';
      default: return 'closest';
    }
  }, [activeTab]);

  const isMushafActive = activeTab.startsWith('mushaf-');

  const labsVisible = (isClassicReader || activeView === 'lab') && !selectedSurah && !isMethodologyOpen;
  // The reader and explorer both lead directly to بصمة السورة. Load its code
  // during idle time without mounting an extra lab or starting its analysis.
  useEffect(() => {
    if (!labsVisible || !['quran-reader', 'explorer', 'dashboard'].includes(activeTab)) return;
    const prepare = () => preloadLab('surah-detail');
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(prepare);
      return () => cancelIdleCallback(id);
    }
    const id = window.setTimeout(prepare, 750);
    return () => window.clearTimeout(id);
  }, [labsVisible, activeTab]);

  const isHomeViewportLocked = !isClassicReader && activeView === 'home' && !isMethodologyOpen && !selectedSurah;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('home-viewport-locked', isHomeViewportLocked);
    return () => {
      document.documentElement.classList.remove('home-viewport-locked');
    };
  }, [isHomeViewportLocked]);

  return (
    <div className={`${isHomeViewportLocked ? 'fixed inset-0 z-0 overflow-hidden' : 'min-h-screen overflow-x-clip'} font-sans-arabic antialiased flex flex-col transition-colors duration-150 w-full max-w-full ${
      theme === 'light' 
        ? 'bg-[#F7F4EA] text-[#0F1419] selection:bg-[#1A5C5C]/20 selection:text-[#1A5C5C]' 
        : 'bg-[#101817] text-[#F4F0E7] selection:bg-[#2B7470]/35 selection:text-[#F4F0E7]'
    }`}>
      
      {/* Top App Navbar */}
      <Navbar 
        activeTab={activeTab} 
        setActiveTab={handleTabChange}
        isHome={!isClassicReader && activeView === 'home'}
        homeGroupLabel={homeGroup?.label}
        onGoHome={handleGoHome}
        totalSurahs={effectiveMacroStats.totalSurahs}
        totalAyahs={effectiveMacroStats.totalQuranVerses}
        totalWords={effectiveMacroStats.totalQuranWords}
        selectedSurahName={selectedSurah ? formatSurahName(selectedSurah.name) : undefined}
        onBackFromAnalysis={() => setSelectedSurahNumber(null)}
        isMethodologyOpen={isMethodologyOpen}
        onOpenMethodology={handleOpenMethodology}
        onCloseMethodology={handleCloseMethodology}
        uiExperienceMode={uiExperienceMode}
      />

      {/* Standalone Full-Page Academic Methodology Reference */}
      {isMethodologyOpen && (
        <Suspense fallback={<div className="max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 pt-4"><LabLoadingFallback /></div>}>
          <MethodologyReferencePage
            onBack={handleCloseMethodology}
            currentAppTab={activeTab}
            currentAppTabLabel={
              !isClassicReader && activeView === 'home'
                ? 'الواجهة الرئيسية'
                : TAB_LABELS[activeTab]
            }
          />
        </Suspense>
      )}

      {/* Main App Content Body (kept mounted so user workspace state is preserved) */}
      <main
        style={isMethodologyOpen ? { display: 'none' } : undefined}
        className={`flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 min-w-0 ${
          isHomeViewportLocked
            ? 'min-h-0 flex flex-col py-1 sm:py-1.5 overflow-hidden'
            : 'block pt-4 pb-16'
        }`}
      >
        
        {/* Home Hub View (initial landing screen & central lab launcher) */}
        {!isClassicReader && activeView === 'home' && !selectedSurah && (
          <HomeView
            homeResetNonce={homeResetNonce}
            selectedGroup={homeGroup}
            onSelectGroup={setHomeGroup}
            lastActiveTab={activeTab}
            hasEnteredLab={hasEnteredLab}
            onSelectTool={handleTabChange}
            onOpenMethodology={handleOpenMethodology}
          />
        )}

        {!isClassicReader && labsVisible && (
          <ToolPath tab={activeTab} onGoHome={handleGoHome} />
        )}

        {/* Quick Return Bar (appears after fast portal jumps - sticky so it remains reachable while scrolled down) */}
        {(isClassicReader || activeView === 'lab') && !selectedSurah && quickReturn && (activeTab !== quickReturn.tab || quickReturn.selectedSurahNumber != null) && (
          <div className="sticky top-2 z-30 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5 rounded-[8px] bg-[#FBF9F2]/95 dark:bg-[#14201F]/95 border border-[#DED8C9] dark:border-[#243633] w-full">
            <div className="flex items-center gap-2 text-sm font-medium text-[#53605E] dark:text-[#A8BCB9] min-w-0">
              <span className="truncate">انتقلت من: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{quickReturn.tabLabel}</strong></span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleReturnToPrevious}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] hover:bg-[#134646] dark:hover:bg-[#348884] cursor-pointer transition-colors whitespace-nowrap"
                title={`العودة إلى ${quickReturn.tabLabel}`}
              >
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-0 shrink-0" />
                <span>العودة إلى {quickReturn.tabLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setQuickReturn(null)}
                className="p-1.5 rounded-[6px] text-xs text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1C2D2B] cursor-pointer transition-colors"
                title="إغلاق التنبيه والبقاء هنا"
                aria-label="إغلاق شريط العودة"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Full-screen Surah Detailed Analysis View (when opened) */}
        {selectedSurah && (
          <Suspense fallback={<LabLoadingFallback />}>
            <SurahDetailModal 
              surah={selectedSurah}
              onClose={() => setSelectedSurahNumber(null)}
              onBack={() => setSelectedSurahNumber(null)}
              onCompareWith={handleCompareWith}
              onOpenInReader={handleOpenInReader}
              allSurahs={surahs}
              similarityMatrix={effectiveSimilarityMatrix}
              onSelectSurah={(s) => setSelectedSurahNumber(s.number)}
              initialTab={surahDetailInitialTab}
              onTabChange={(tab) => {
                surahDetailSubTabRef.current = tab;
              }}
            />
          </Suspense>
        )}

        {/* Main Labs View: Kept-Alive, Fast-Switching Lazy Tab Containers */}
        <div style={{ display: (isClassicReader || activeView === 'lab') && !selectedSurah ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
          <Suspense fallback={<LabLoadingFallback />}>
          {/* 0. لوحة الإحصاءات العامة (Dashboard) */}
          {visitedFamilies.has('dashboard') && (
            <LabPanel active={labsVisible && activeTab === 'dashboard'}>
              <Dashboard 
                surahs={surahs}
                letterStats={letterStats}
                macroStats={effectiveMacroStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
                onNavigateTab={handleQuickNavigate}
              />
            </LabPanel>
          )}

          {/* 1. قراءة المصحف */}
          {(isClassicReader || visitedFamilies.has('quran-reader')) && (
            <LabPanel active={labsVisible && activeTab === 'quran-reader'}>
              <QuranReader 
                surahs={surahs}
                onSelectSurahForAnalysis={handleSelectSurahNumber} 
                onNavigateTab={handleQuickNavigate}
                onCompareWith={handleCompareWith}
              />
            </LabPanel>
          )}

          {/* 2. فهرس السور */}
          {visitedFamilies.has('explorer') && (
            <LabPanel active={labsVisible && activeTab === 'explorer'}>
              <SurahExplorer 
                surahs={surahs}
                onSelectSurah={handleSelectSurah}
                onCompareWith={handleCompareWith}
                onOpenInReader={handleOpenInReader}
                onOpenDashboard={quickReturn?.tab === 'dashboard' ? undefined : () => handleQuickNavigate('dashboard')}
              />
            </LabPanel>
          )}

          {/* 2.1 فهرس المواضع القرآنية (جديد) */}
          {visitedFamilies.has('position-explorer') && (
            <LabPanel active={labsVisible && activeTab === 'position-explorer'}>
              <Suspense fallback={<div data-worker-pending><LabLoadingFallback /></div>}>
                <QuranicPositionExplorer onOpenInReader={handleOpenInReader} />
              </Suspense>
            </LabPanel>
          )}

          {/* 2.2 فهرس المواضع الأولية */}
          {visitedFamilies.has('relations') && (
            <LabPanel active={labsVisible && activeTab === 'relations'}>
              <RelationsLab key={relationStart.id} seed={relationStart.query} onOpenInReader={handleOpenInReader} />
            </LabPanel>
          )}

          {visitedFamilies.has('passages') && (
            <LabPanel active={labsVisible && activeTab === 'passages'}>
              <PassagesLab onOpenInReader={handleOpenInReader} onAnalogues={findAnalogues} />
            </LabPanel>
          )}

          {visitedFamilies.has('discovery') && (
            <LabPanel active={labsVisible && activeTab === 'discovery'}>
              <DiscoveryLab onOpenInReader={handleOpenInReader} onSelectSurah={handleSelectSurahNumber} onAnalogues={findAnalogues} />
            </LabPanel>
          )}

          {visitedFamilies.has('prime-positions') && (
            <LabPanel active={labsVisible && activeTab === 'prime-positions'}>
              <Suspense fallback={<div data-worker-pending><LabLoadingFallback /></div>}>
                <PrimePositionsLab onOpenInReader={handleOpenInReader} />
              </Suspense>
            </LabPanel>
          )}

          {/* 3. مقارنة السور */}
          {visitedFamilies.has('comparator') && (
            <LabPanel active={labsVisible && activeTab === 'comparator'}>
              <SurahComparator 
                surahs={surahs}
                letterStats={letterStats}
                initialSurahIds={comparatorSurahs}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
              />
            </LabPanel>
          )}

          {/* 4. أدوات الحروف والتشكيل (حاوية واحدة مشتركة تنتقل فورياً 0ms) */}
          {visitedFamilies.has('letters') && (
            <LabPanel active={labsVisible && isLettersActive}>
              <LettersLab 
                view={lettersView}
                surahs={surahs}
                letterStats={letterStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
              />
            </LabPanel>
          )}

          {/* 5. مختبر فواصل الآيات والإيقاع الصوتي (جديد) */}
          {visitedFamilies.has('verse-endings') && (
            <LabPanel active={labsVisible && activeTab === 'verse-endings'}>
              <VerseEndingsLab 
                onSelectSurah={handleSelectSurahNumber}
                onOpenInReader={handleOpenInReader}
              />
            </LabPanel>
          )}

          {/* 6. تنوع الألفاظ وتكرارها */}
          {visitedFamilies.has('lexical-richness') && (
            <LabPanel active={labsVisible && activeTab === 'lexical-richness'}>
              <LexicalRichnessLab 
                onSelectSurah={handleSelectSurahNumber}
              />
            </LabPanel>
          )}

          {/* 6.2 أداة مقارنة الكلمات البحثية المحايدة */}
          {visitedFamilies.has('word-comparator') && (
            <LabPanel active={labsVisible && activeTab === 'word-comparator'}>
              <WordComparatorLab 
                onOpenInReader={handleOpenInReader}
                onSelectSurah={handleSelectSurahNumber}
              />
            </LabPanel>
          )}

          {/* 7. مختبر عوائل السور وفواتح الحروف المقطعة (جديد وشامل) */}
          {visitedFamilies.has('openings-families') && (
            <LabPanel active={labsVisible && activeTab === 'openings-families'}>
              <OpeningsAndFamiliesLab 
                surahs={surahs}
                letterStats={letterStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
                onCompareWith={handleCompareWith}
              />
            </LabPanel>
          )}

          {/* 8. أدوات التشابه والعناقيد */}
          {visitedFamilies.has('similarity') && (
            <LabPanel active={labsVisible && isSimilarityActive}>
              <SimilarityClusters 
                view={similarityView}
                visible={labsVisible && isSimilarityActive}
                onNavigate={handleTabChange}
                surahs={surahs}
                similarityMatrix={effectiveSimilarityMatrix}
                onSelectSurah={handleSelectSurah}
                onCompare={handleCompareDirect}
              />
            </LabPanel>
          )}

          {/* 9. مقارنة المكي والمدني */}
          {visitedFamilies.has('meccan-medinan') && (
            <LabPanel active={labsVisible && activeTab === 'meccan-medinan'}>
              <MeccanMedinanLab 
                macroStats={effectiveMacroStats}
                letterStats={letterStats}
              />
            </LabPanel>
          )}

          {/* 10. أدوات مقارنة المصحفين */}
          {visitedFamilies.has('mushaf') && (
            <div style={{ display: isMushafActive ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <LabPanel active={labsVisible && activeTab === 'mushaf-direct'}>
                <MushafComparisonLab
                  isActive={labsVisible && activeTab === 'mushaf-direct'}
                />
              </LabPanel>
              <LabPanel active={labsVisible && activeTab === 'mushaf-diff-table'}>
                <MushafDiffTable onOpenSurah={(surahNum) => {
                  setSelectedReaderSurah(surahNum);
                  handleQuickNavigate('mushaf-direct');
                }} />
              </LabPanel>
            </div>
          )}

          {/* 11. مختبر المعايير الإحصائية (مركز التحكم المركزي) */}
          {visitedFamilies.has('standards') && (
            <LabPanel active={labsVisible && activeTab === 'statistical-standards'}>
              <StatisticalStandardsLab />
            </LabPanel>
          )}

          {/* 12. مختبر المتشابهات القرآنية */}
          {visitedFamilies.has('mutashabihat') && (
            <LabPanel active={labsVisible && activeTab === 'mutashabihat-lab'}>
              <MutashabihatLab onOpenInReader={handleOpenInReader} />
            </LabPanel>
          )}

          {/* 13. مختبر الترددات القرآنية */}
          {visitedFamilies.has('word-frequencies') && (
            <LabPanel active={labsVisible && activeTab === 'word-frequencies'}>
              <WordFrequenciesLab onOpenInReader={handleOpenInReader} />
            </LabPanel>
          )}
          </Suspense>
        </div>

      </main>

      {/* Scholarly Research Footer */}
      <footer className={`shrink-0 ${isHomeViewportLocked ? 'min-h-8 py-1' : 'min-h-10 py-1.5'} px-4 sm:px-6 text-[11px] flex flex-wrap items-center justify-between gap-2 border-t font-sans-arabic transition-colors duration-150 ${
        theme === 'light' 
          ? 'bg-[#F7F4EA] border-[#DED8C9]/80 text-[#53605E]' 
          : 'bg-[#101817] border-[#1E2E2C] text-[#97A8A3]'
      }`}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className={`font-semibold ${theme === 'light' ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
            بصمة السور
          </span>
          <span aria-hidden="true" className="text-[#B8935F]">·</span>
          <span>البحث الإحصائي واللساني</span>
          <span aria-hidden="true" className="hidden md:inline text-[#B8935F]">·</span>
          <span className="hidden md:inline text-[11px] font-mono tabular-nums">
            {activeMeta?.canonicalName || 'المصحف العثماني'} ({(activeMeta?.totalVerses ?? baseSurahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0)).toLocaleString()} آية)
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A]">
            {activeMushaf === 'madani' ? 'المصحف المدني (ورش)' : 'المصحف الكوفي (حفص)'}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#7B8885]">·</span>
          <span className="hidden sm:inline text-[#7B8885]">114 سورة</span>
        </div>
      </footer>

      {/* Appearance Settings Modal */}
      <AppearanceModal
        uiExperienceMode={uiExperienceMode}
        onChangeUiExperienceMode={handleChangeUiExperienceMode}
      />

      {/* Interactive Tool Guides & Explanations Modal */}
      <ToolGuideModal />

    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState(() => loadUiExperienceMode());
  const chooseMode = useCallback((nextMode: UiExperienceMode) => {
    saveUiExperienceMode(nextMode);
    setMode(nextMode);
  }, []);

  return (
    <ThemeProvider>
      <AppearanceProvider>
        {mode === null ? (
          <DisplayModePicker onChoose={chooseMode} />
        ) : (
          <OverlayProvider>
            <StatisticalStandardsProvider>
              <QuranCorpusProvider>
                <ToolGuideProvider>
                  <AppContent uiExperienceMode={mode} onChangeMode={chooseMode} />
                </ToolGuideProvider>
              </QuranCorpusProvider>
            </StatisticalStandardsProvider>
          </OverlayProvider>
        )}
      </AppearanceProvider>
    </ThemeProvider>
  );
}

