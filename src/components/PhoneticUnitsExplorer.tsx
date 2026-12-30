import { displayNumber } from '../utils/displayNumber';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Filter,
  HelpCircle,
  Info,
  Layers,
  Microscope,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { QuranAyah, QuranSurahCorpus, SurahData } from '../types';
import {
  buildSurahVsCorpusComparisonRows,
  computePhoneticUnitsFilterFacets,
  DEFAULT_PHONETIC_UNITS_FILTER_STATE,
  explainPhoneticUnitStatus,
  filterPhoneticUnitRecords,
  formatDiacriticMarkLabel,
  formatGeminationRoleLabel,
  formatGhunnahClassLabel,
  formatGhunnahSourceLabel,
  formatPhoneticKindLabel,
  formatPhoneticOriginLabel,
  formatUtteranceWordRoleLabel,
  getEffectiveUnresolvedReason,
  getOrComputeHafsCorpusPhoneticSummary,
  inspectPhoneticUnitWordAndAyah,
  type PhoneticUnitExplorerRecord,
  type PhoneticUnitsFilterState,
  type PhoneticUnitsRadarViewModel,
  type PhoneticUnitsSearchOptions,
  type RadarPauseMode,
} from '../utils/phoneticUnitsAdapter';
import type { PhoneticUnitKind } from '../utils/phoneticUnits';
import { formatSurahName } from '../utils/arabic';
import { parseSearchQuery } from '../search';
import type { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { ExportMenu } from './export/ExportMenu';
import { buildPhoneticUnitsExportPayload, type ExportScopeOption } from '../export';

interface PhoneticUnitsExplorerProps {
  viewModel: PhoneticUnitsRadarViewModel;
  surah: SurahData;
  ayahs: QuranAyah[];
  pauseMode: RadarPauseMode;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  corpus?: QuranSurahCorpus[];
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

const KIND_FILTER_BUTTONS: Array<{
  value: 'all' | PhoneticUnitKind;
  label: string;
}> = [
  { value: 'all', label: 'الكل' },
  { value: 'consonant', label: 'صامت' },
  { value: 'long_vowel', label: 'مدّ طويل' },
  { value: 'short_vowel', label: 'حركة قصيرة' },
  { value: 'leen', label: 'حرف لين' },
  { value: 'hamzat_wasl', label: 'همزة وصل' },
  { value: 'silent', label: 'غير منطوق في هذا السياق' },
  { value: 'unresolved', label: 'غير محسوم' },
  { value: 'excluded', label: 'مستبعد من التحليل' },
];

function getVerificationBadge(record: PhoneticUnitExplorerRecord): {
  label: string;
  className: string;
} {
  switch (record.verificationStatus) {
    case 'realized':
      return {
        label: 'متحقق صوتياً',
        className:
          'border-[#1A5C5C]/40 bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#79A9A0]',
      };
    case 'non_realized_rule':
      return {
        label:
          record.effectiveKind === 'hamzat_wasl'
            ? 'ساقطة في الوصل'
            : 'غير منطوق في هذا السياق',
        className:
          'border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#1E2B2A] text-[#53605E] dark:text-[#B7C1BC]',
      };
    case 'excluded':
      return {
        label: 'مستبعد من التحليل',
        className:
          'border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]',
      };
    case 'unresolved_adapter_isolated':
      return {
        label: 'غير محسوم (تعذّر التحقق)',
        className:
          'border-red-500/45 bg-red-500/10 text-red-800 dark:text-red-300',
      };
    case 'unresolved_engine':
    default:
      return {
        label: 'غير محسوم',
        className:
          'border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300',
      };
  }
}

export const PhoneticUnitsExplorer: React.FC<PhoneticUnitsExplorerProps> = ({
  viewModel,
  surah,
  ayahs,
  pauseMode,
  unifiedSearch,
  corpus,
  onOpenInReader,
}) => {
  const [filters, setFilters] = useState<PhoneticUnitsFilterState>(
    DEFAULT_PHONETIC_UNITS_FILTER_STATE
  );
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [selectedUnitIndex, setSelectedUnitIndex] = useState<number | null>(null);
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);
  const [showCorpusComparison, setShowCorpusComparison] = useState<boolean>(false);
  const [showQuickGuide, setShowQuickGuide] = useState<boolean>(false);
  const [showAdvancedDetails, setShowAdvancedDetails] = useState<boolean>(false);

  // إعادة ضبط الصفحة والموضع المختار والمرشحات الخاصة بالسورة عند تغيير السورة أو وضع الوقف والوصل أو الرواية
  useEffect(() => {
    setPage(1);
    setSelectedUnitIndex(null);
    setFilters((prev) => ({
      ...prev,
      verseNumber: 'all',
      unresolvedReason: 'all',
    }));
  }, [viewModel.surahNumber, pauseMode, viewModel.riwayah]);

  // إعادة ضبط رقم الصفحة عند تغيّر أي مرشح
  useEffect(() => {
    setPage(1);
    setSelectedUnitIndex(null);
  }, [
    filters.kind,
    filters.realization,
    filters.phoneme,
    filters.orthographicBase,
    filters.origin,
    filters.unresolvedReason,
    filters.ghunnahFilter,
    filters.verseNumber,
    filters.searchQuery,
    pageSize,
  ]);

  const searchOptions = useMemo<PhoneticUnitsSearchOptions>(
    () => ({
      mode: unifiedSearch?.searchMode ?? 'orthographic',
      orthographicRules: unifiedSearch?.orthographicRules,
      mushafRasmRules: unifiedSearch?.mushafRasmRules,
    }),
    [
      unifiedSearch?.searchMode,
      unifiedSearch?.orthographicRules,
      unifiedSearch?.mushafRasmRules,
    ]
  );

  const parsedSearch = useMemo(
    () =>
      filters.searchQuery.trim()
        ? parseSearchQuery(filters.searchQuery, { mode: searchOptions.mode })
        : null,
    [filters.searchQuery, searchOptions.mode]
  );

  const facets = useMemo(
    () => computePhoneticUnitsFilterFacets(viewModel.units),
    [viewModel.units]
  );

  const filteredUnits = useMemo(
    () => filterPhoneticUnitRecords(viewModel.units, filters, searchOptions),
    [viewModel.units, filters, searchOptions]
  );

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedUnits = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredUnits.slice(start, start + pageSize);
  }, [filteredUnits, safePage, pageSize]);

  const selectedUnit = useMemo(() => {
    if (filteredUnits.length === 0) return null;
    if (selectedUnitIndex !== null) {
      const found = filteredUnits.find((u) => u.unitIndex === selectedUnitIndex);
      if (found) return found;
      const fromAll = viewModel.units.find((u) => u.unitIndex === selectedUnitIndex);
      if (fromAll) return fromAll;
    }
    return pagedUnits[0] || filteredUnits[0];
  }, [filteredUnits, pagedUnits, selectedUnitIndex, viewModel.units]);

  const wordInspection = useMemo(() => {
    if (!selectedUnit || !viewModel.isSupported) return null;
    return inspectPhoneticUnitWordAndAyah(viewModel.units, selectedUnit, ayahs);
  }, [selectedUnit, viewModel.isSupported, viewModel.units, ayahs]);

  // حساب المقارنة على المصحف الكامل كسولاً ومخزناً مؤقتاً عند فتح اللوحة فقط
  const corpusComparison = useMemo(() => {
    if (!showCorpusComparison || !viewModel.isSupported) return null;
    return getOrComputeHafsCorpusPhoneticSummary(corpus, {
      riwayah: viewModel.riwayah === 'hafs' ? 'hafs' : 'unspecified',
      radarPauseMode: pauseMode,
    });
  }, [showCorpusComparison, viewModel.isSupported, viewModel.riwayah, corpus, pauseMode]);

  const comparisonRows = useMemo(() => {
    if (!corpusComparison || !corpusComparison.isAvailable) return [];
    return buildSurahVsCorpusComparisonRows(viewModel, corpusComparison);
  }, [viewModel, corpusComparison]);

  const hasActiveFilters =
    filters.kind !== 'all' ||
    filters.realization !== 'all' ||
    filters.phoneme !== 'all' ||
    filters.orthographicBase !== 'all' ||
    filters.origin !== 'all' ||
    filters.unresolvedReason !== 'all' ||
    filters.ghunnahFilter !== 'all' ||
    filters.verseNumber !== 'all' ||
    filters.searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setFilters(DEFAULT_PHONETIC_UNITS_FILTER_STATE);
    setSelectedUnitIndex(null);
    setPage(1);
  };

  const activeFiltersMeta = useMemo(() => {
    const meta: Record<string, string | number | boolean | string[] | null> = {};
    if (filters.kind !== 'all') meta['تصنيف الوحدة'] = formatPhoneticKindLabel(filters.kind);
    if (filters.realization !== 'all') {
      meta['حالة النطق'] =
        filters.realization === 'realized' ? 'متحققة صوتياً' : 'غير متحققة صوتياً';
    }
    if (filters.phoneme !== 'all') meta['الصوت المستنتج'] = filters.phoneme;
    if (filters.orthographicBase !== 'all') meta['الحرف الأصلي'] = filters.orthographicBase;
    if (filters.origin !== 'all') meta['القاعدة المفسرة'] = formatPhoneticOriginLabel(filters.origin);
    if (filters.unresolvedReason !== 'all') meta['سبب عدم الحسم'] = filters.unresolvedReason;
    if (filters.ghunnahFilter !== 'all') meta['تصفية الغنة'] = filters.ghunnahFilter;
    if (filters.verseNumber !== 'all') meta['رقم الآية'] = filters.verseNumber;
    if (filters.searchQuery.trim()) meta['نمط البحث'] = searchOptions.mode;
    return meta;
  }, [filters, searchOptions.mode]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (!viewModel.isSupported) return [];

    const makePayload = (
      records: PhoneticUnitExplorerRecord[],
      scope: ExportScopeOption['scope']
    ) =>
      buildPhoneticUnitsExportPayload({
        units: records,
        totalAvailableCount: viewModel.units.length,
        scope,
        surahNumber: surah.number,
        surahName: surah.name,
        riwayahLabel: viewModel.riwayahLabelArabic,
        pauseMode: viewModel.appliedContext.pauseMode,
        startMode: viewModel.appliedContext.startMode,
        activeFilters:
          scope === 'all' ? undefined : (Object.keys(activeFiltersMeta).length > 0 ? activeFiltersMeta : undefined),
        searchQuery: scope === 'all' ? undefined : filters.searchQuery,
      });

    const list: ExportScopeOption[] = [];
    if (hasActiveFilters) {
      list.push({
        scope: 'filtered',
        label: 'كل النتائج المطابقة للتصفية',
        count: filteredUnits.length,
        totalAvailableCount: viewModel.units.length,
        buildPayload: () => makePayload(filteredUnits, 'filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: 'جميع وحدات السورة',
      count: viewModel.units.length,
      totalAvailableCount: viewModel.units.length,
      buildPayload: () => makePayload(viewModel.units, 'all'),
    });
    list.push({
      scope: 'current-page',
      label: `الصفحة الظاهرة (${safePage}/${totalPages})`,
      count: pagedUnits.length,
      totalAvailableCount: viewModel.units.length,
      buildPayload: () => makePayload(pagedUnits, 'current-page'),
    });
    return list;
  }, [
    viewModel.isSupported,
    viewModel.units,
    viewModel.riwayahLabelArabic,
    viewModel.appliedContext.pauseMode,
    viewModel.appliedContext.startMode,
    surah.number,
    surah.name,
    hasActiveFilters,
    filteredUnits,
    pagedUnits,
    safePage,
    totalPages,
    activeFiltersMeta,
    filters.searchQuery,
  ]);

  const pauseModeArabicLabel =
    pauseMode === 'verse_endings' ? 'الوقف على رؤوس الآي' : 'الوصل التام';

  return (
    <section data-testid="phonetic-units-explorer" className="mk-content mk-units">
      <div className="mk-panel">
        <header>
          <div>
            <h3><Layers size={19}/> مختبر الوحدات الصوتية النصية</h3>
            {viewModel.isSupported && <span data-testid="phonetic-units-reading-context">
              وضع القراءة: {pauseModeArabicLabel} · {displayNumber(viewModel.totalWordsProcessed)} كلمة
            </span>}
          </div>
          {viewModel.isSupported && (
            <div className="mk-actions">
              <button type="button" className="mk-action" data-testid="phonetic-units-guide-toggle"
                aria-expanded={showQuickGuide} onClick={() => setShowQuickGuide(v => !v)}>
                <HelpCircle size={16}/> دليل المفاهيم
              </button>
              <button type="button" className="mk-action" data-testid="phonetic-units-comparison-toggle"
                aria-expanded={showCorpusComparison} onClick={() => setShowCorpusComparison(v => !v)}>
                <BarChart3 size={16}/> مقارنة بالمصحف
              </button>
              <ExportMenu
                scopes={exportScopes}
                defaultScope={hasActiveFilters ? 'filtered' : 'all'}
                buttonLabel={`تصدير (${displayNumber(filteredUnits.length)})`}
                fileName={`الوحدات_الصوتية_سورة_${surah.number}_${surah.name}_${viewModel.appliedContext.pauseMode}`}
              />
            </div>
          )}
        </header>
        <p data-testid="phonetic-units-methodology-notice" className="mk-unit-notice">
          <Info size={16}/>{viewModel.methodologyNotice}
        </p>
        {/* دليل المفاهيم الموجز (اختياري الفتح) */}
        {viewModel.isSupported && showQuickGuide && (
          <div
            data-testid="phonetic-units-quick-guide"
            className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-sans-arabic space-y-2"
          >
            <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              ماذا تعرض هذه الأرقام؟ دليل مختصر لأهم المصطلحات:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11.5px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              <div>
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الحرف الأصلي: </strong>
                الحرف المرسوم في الكلمة القرآنية قبل تفكيكه.
              </div>
              <div>
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الوحدة الصوتية المستنتجة: </strong>
                الصوت الفعلي المنسوب لهذا الموضع، وقد ينقسم الحرف المشدد إلى وحدتين (ساكن فمتحرك).
              </div>
              <div>
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الحركة والمد وحرف اللين: </strong>
                الحركة (فتحة أو ضمة أو كسرة) صوت قصير، والمد امتداد طويل (ا/و/ي)، وحرف اللين واو أو ياء ساكنتان بعد فتح.
              </div>
              <div>
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">متحقق صوتياً: </strong>
                وحدة تثبت في القراءة وفق وضع الوقف أو الوصل المختار.
              </div>
              <div>
                <strong className="text-[#8C6B37] dark:text-[#C5A16A]">غير محسوم: </strong>
                موضع لم تتوفر في النص أو السياق معلومات كافية لتحديده بثقة، فيُعرض دون تخمين.
              </div>
              <div>
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">مستبعد من التحليل: </strong>
                وحدة لم تُحتسب ضمن النتائج الصوتية العامة (مثل الحروف المقطعة في فواتح السور).
              </div>
            </div>
          </div>
        )}

        {/* حارس الروايات غير المدعومة */}
        {!viewModel.isSupported && (
          <div
            data-testid="phonetic-units-unsupported-notice"
            className="p-4 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-xs sm:leading-[var(--text-sm--line-height)] font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] space-y-1.5"
          >
            <div className="font-bold">
              مختبر الوحدات الصوتية النصية غير متاح للرواية النشطة ({viewModel.riwayahLabelArabic})
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#D1CBC0] leading-relaxed">
              {viewModel.unsupportedReason}
            </p>
          </div>
        )}
        {viewModel.isSupported && <div data-testid="phonetic-units-summary">
            {viewModel.unresolved.adapterFallbackCount > 0 && (
              <div
                data-testid="phonetic-units-adapter-warning"
                className="p-3 rounded-[6px] border border-red-500/40 bg-red-500/10 text-xs font-sans-arabic text-red-900 dark:text-red-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  صُنّفت {displayNumber(viewModel.unresolved.adapterFallbackCount)} وحدة ضمن «غير محسومة» لتعذّر التحقق الآلي من اكتمال بياناتها، ولم تُحسب ضمن الوحدات المتحققة صوتياً.
                </span>
              </div>
            )}
          <details className="mk-fold mk-unit-summary">
            <summary>
              <strong>توزيع الوحدات</strong>
              <span>{displayNumber(viewModel.totalUnitsEmitted)} وحدة · {displayNumber(viewModel.realizedUnitsCount)} متحققة · {displayNumber(viewModel.unresolved.totalCount)} غير محسومة</span>
              <ChevronDown size={17}/>
            </summary>
            {viewModel.ignoredEditorialMarksCount > 0 && <p>علامات ضبط مُتجاهَلة {displayNumber(viewModel.ignoredEditorialMarksCount)}</p>}
            <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  إجمالي الوحدات المستنتجة
                </div>
                <div className="text-base font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums mt-0.5">
                  {displayNumber(viewModel.totalUnitsEmitted)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  المتحققة صوتياً
                </div>
                <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                  {displayNumber(viewModel.realizedUnitsCount)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  الصوامت
                </div>
                <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                  {displayNumber(viewModel.byKind.consonant)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  المدود الطويلة (ا / و / ي)
                </div>
                <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                  {displayNumber(viewModel.byKind.long_vowel)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  الحركات القصيرة (فتحة / ضمة / كسرة)
                </div>
                <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                  {displayNumber(viewModel.byKind.short_vowel)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  حروف اللين (و / ي)
                </div>
                <div className="text-base font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums mt-0.5">
                  {displayNumber(viewModel.byKind.leen)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  همزة الوصل (منطوقة / ساقطة)
                </div>
                <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                  {displayNumber(viewModel.hamzatWasl.realized)} / {displayNumber(viewModel.hamzatWasl.dropped)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  غير منطوقة في هذا السياق
                </div>
                <div className="text-base font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                  {displayNumber(viewModel.silentCount)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  غير محسومة
                </div>
                <div className="text-base font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  {displayNumber(viewModel.unresolved.totalCount)}
                </div>
              </div>
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  مستبعدة من التحليل
                </div>
                <div className="text-base font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                  {displayNumber(viewModel.excluded.totalCount)}
                </div>
              </div>
            </div>

            {/* تفصيلات الصوامت والصوائت والخيشوم */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  تفكيك الصوامت والحرف المشدد
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    الحروف الصامتة الأصلية (دون مضاعفة المشدد):
                  </span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {displayNumber(viewModel.consonants.sourceLettersCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    الوحدات الصوتية الصامتة (المشدد = وحدتان):
                  </span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {displayNumber(viewModel.consonants.phoneticUnitsCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    الحروف المشددة الأصلية:
                  </span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {displayNumber(viewModel.consonants.geminatedSourceLettersCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    همزة القطع (ء) منفصلة عن همزة الوصل:
                  </span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {displayNumber(viewModel.consonants.hamzaStandaloneAndChairCount)}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  المدود الطويلة والحركات وحروف اللين
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    المدود الطويلة (ا / و / ي):
                  </span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {displayNumber(viewModel.longVowels.total)} ({viewModel.longVowels.alif} / {viewModel.longVowels.waw} / {viewModel.longVowels.yaa})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    حروف اللين (و / ي):
                  </span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {displayNumber(viewModel.leen.total)} ({viewModel.leen.waw} / {viewModel.leen.yaa})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    الحركات القصيرة (فتحة / ضمة / كسرة):
                  </span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {displayNumber(viewModel.shortVowels.total)} ({viewModel.shortVowels.fathah} / {viewModel.shortVowels.dammah} / {viewModel.shortVowels.kasrah})
                  </span>
                </div>
                <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] leading-snug pt-0.5">
                  يميز التحليل بين الصوت القصير (الحركة)، والامتداد الطويل (المد)، وحرف اللين دون تقدير زمن المد بالحركات.
                </p>
              </div>

              <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  أحداث الخيشوم والغنة
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    الوحدات المتحققة ذات الأثر الخيشومي:
                  </span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {displayNumber(viewModel.nasalKhayshoom.realizedUnitsCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    أحداث الخيشوم المحققة (دون تكرار التشديد):
                  </span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {displayNumber(viewModel.nasalKhayshoom.realizedEventsCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11px]">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    — غنة ذاتية (نون أو ميم متحركة أو مظهرة):
                  </span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {displayNumber(viewModel.nasalKhayshoom.inherentEventsCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11px]">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    — غنة سياقية محققة (مشددة أو إقلاب أو إخفاء شفوي):
                  </span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {displayNumber(viewModel.nasalKhayshoom.contextualRealizedEventsCount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    مواضع خيشومية غير محسومة (معلقة):
                  </span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {displayNumber(viewModel.nasalKhayshoom.pendingContextualCount)}
                  </span>
                </div>
                {viewModel.nasalKhayshoom.silentTotalIdghamWithGhunnahCount > 0 && (
                  <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] pt-0.5">
                    مواضع إدغام تام بغنة أُسندت غنتها للحرف المشدد التالي (منعاً للتكرار):{' '}
                    {displayNumber(viewModel.nasalKhayshoom.silentTotalIdghamWithGhunnahCount)}
                  </div>
                )}
              </div>
            </div>

            {/* أسباب عدم الحسم والاستبعاد (قابلة للنقر للتصفية المباشرة) */}
            {(viewModel.unresolved.breakdown.length > 0 || viewModel.excluded.breakdown.length > 0) && (
              <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2.5 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                      لماذا ظهرت وحدات غير محسومة أو مستبعدة؟
                    </span>
                    <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mr-2">
                      (انقر على أي سبب لتصفية نتائجه مباشرة)
                    </span>
                  </div>
                  <span className="font-sans-arabic font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    غير محسومة: {displayNumber(viewModel.unresolved.totalCount)} · مستبعدة: {displayNumber(viewModel.excluded.totalCount)}
                  </span>
                </div>

                {viewModel.unresolved.breakdown.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {viewModel.unresolved.breakdown.map((entry) => {
                      const isActive =
                        filters.kind === 'unresolved' && filters.unresolvedReason === entry.reason;
                      return (
                        <button
                          key={`${entry.origin}::${entry.reason}`}
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              kind: 'unresolved',
                              unresolvedReason: isActive ? 'all' : entry.reason,
                            }))
                          }
                          className={`text-right p-2.5 rounded-[5px] border transition-colors cursor-pointer space-y-1 ${
                            isActive
                              ? 'border-amber-600 bg-amber-500/15 dark:bg-amber-500/20'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-amber-500/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11.5px] font-bold font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                              {formatPhoneticOriginLabel(entry.origin)}
                            </span>
                            <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                              {displayNumber(entry.count)} موضعاً
                            </span>
                          </div>
                          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-snug">
                            {entry.reason}
                          </p>
                          {entry.samples.length > 0 && (
                            <div className="text-[11px] font-heading text-[#0F1419] dark:text-[#F4F0E7] opacity-85 truncate">
                              أمثلة: {entry.samples.join('، ')}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {viewModel.excluded.breakdown.length > 0 && (
                  <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      {viewModel.excluded.breakdown.map((ex) => (
                        <div
                          key={`${ex.origin}::${ex.reason}`}
                          className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]"
                        >
                          <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                            {formatPhoneticOriginLabel(ex.origin)}
                          </span>{' '}
                          ({ex.count}): {ex.reason}
                          {ex.samples.length > 0 ? ` — أمثلة: ${ex.samples.join('، ')}` : ''}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, kind: 'excluded' }))}
                      className="px-2.5 py-1 rounded-[5px] border border-[#B8935F]/45 bg-[#F7F2E8] dark:bg-[#262118] text-[11px] font-bold font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A] cursor-pointer"
                    >
                      عرض الوحدات المستبعدة ({viewModel.excluded.totalCount})
                    </button>
                  </div>
                )}
              </div>
            )}
            </div>
          </details>
        </div>}
      </div>
      {viewModel.isSupported && (
        <>
          {/* 3. المقارنة الإحصائية مع إجمالي المصحف (114 سورة - حساب كسول ومخزن مؤقتاً) */}
          {showCorpusComparison && (
            <div
              data-testid="phonetic-units-comparison"
              className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-3 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
                <div>
                  <h5 className="text-sm font-bold font-sans-arabic flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                    <span className="w-1.5 h-3.5 bg-[#B8935F] rounded-xs" />
                    <span>المقارنة الإحصائية: {formatSurahName(surah.name)} مقابل إجمالي المصحف (114 سورة)</span>
                  </h5>
                  <p className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    الرواية: <strong>{viewModel.riwayahLabelArabic}</strong> · وضع القراءة المطبق على السورة والمصحف:{' '}
                    <strong>{pauseModeArabicLabel}</strong> (حساب محلي لـ 114 سورة يُحفظ مؤقتاً لتسريع التصفح).
                  </p>
                </div>
                {corpusComparison?.isAvailable && (
                  <span className="text-xs font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    إجمالي المصحف: {displayNumber(corpusComparison.totalUnitsEmitted)} وحدة ({corpusComparison.totalSurahsAnalyzed} سورة)
                  </span>
                )}
              </div>

              {!corpusComparison?.isAvailable ? (
                <div
                  data-testid="phonetic-units-comparison-unavailable"
                  className="p-3 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-xs font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  {corpusComparison?.unavailableReason ||
                    'تعذر توفير مقارنة إجمالي المصحف بناءً على البيانات المحلية المتاحة.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
                  <table className="w-full text-right text-xs font-sans-arabic">
                    <thead className="bg-[#F1ECE0] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-b border-[#DED8C9] dark:border-[#33433F]">
                      <tr>
                        <th className="p-2.5">نوع الوحدة</th>
                        <th className="p-2.5">عددها في السورة</th>
                        <th className="p-2.5">عددها في المصحف</th>
                        <th className="p-2.5">مساهمة السورة (%)</th>
                        <th className="p-2.5">نسبة التوزيع في السورة مقابل المصحف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                      {comparisonRows.map((row) => (
                        <tr key={row.key} className="hover:bg-[#F7F4EA] dark:hover:bg-[#1E2D2C]/40">
                          <td className="p-2.5 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {row.labelArabic}
                          </td>
                          <td className="p-2.5 font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                            {displayNumber(row.surahCount)}
                          </td>
                          <td className="p-2.5 font-mono text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                            {displayNumber(row.corpusCount)}
                          </td>
                          <td className="p-2.5 font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                            {row.contributionPct}%
                          </td>
                          <td className="p-2.5 min-w-[190px]">
                            <div className="flex items-center justify-between text-[11px] font-sans-arabic tabular-nums mb-1">
                              <span className="text-[#1A5C5C] dark:text-[#79A9A0]">
                                السورة: {row.surahDistributionPct}%
                              </span>
                              <span className="text-[#7B8885] dark:text-[#8B9B96]">
                                المصحف: {row.corpusDistributionPct}%
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/50 dark:bg-[#33433F] overflow-hidden relative">
                              <div
                                className="h-full bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[4px]"
                                style={{ width: `${Math.min(100, row.surahDistributionPct)}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div data-testid="phonetic-units-filters" className="mk-panel mk-unit-filters">
            <header>
              <h3><Filter size={17}/> البحث في الوحدات</h3>
              <div className="mk-filters">
                <div className="relative">
                  <Search className="w-4 h-4 absolute right-2.5 top-2.5" />
                  <input type="search" aria-label="البحث بكلمة أو رقم آية أو صوت أو حرف"
                    data-testid="phonetic-units-search-input" placeholder="كلمة أو حرف أو رقم آية"
                    value={filters.searchQuery} onChange={e => setFilters(prev => ({ ...prev, searchQuery: e.target.value }))}/>
                </div>
                {unifiedSearch && <button type="button" className="mk-action" aria-expanded={showSearchOptions}
                  onClick={() => setShowSearchOptions(v => !v)}>
                  <SlidersHorizontal size={15}/> خيارات البحث
                </button>}
                {hasActiveFilters && <button type="button" className="mk-action" onClick={handleResetFilters}>
                  <RotateCcw size={15}/> إعادة ضبط
                </button>}
              </div>
              <span className="mk-total" role="status" data-testid="phonetic-units-filtered-count">
                النتائج المعروضة: {displayNumber(filteredUnits.length)} من {displayNumber(viewModel.units.length)}
              </span>
            </header>
                {parsedSearch && parsedSearch.kind === 'invalid' && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    {parsedSearch.error}
                  </p>
                )}
            {showSearchOptions && unifiedSearch && (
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
                  onToggleSettings={() => unifiedSearch.setIsSettingsOpen((v) => !v)}
                  onUpdateRule={unifiedSearch.updateRule}
                  onApplyPreset={unifiedSearch.applyPreset}
                  onSavePreset={unifiedSearch.savePreset}
                  onDeletePreset={unifiedSearch.deletePreset}
                  onResetDefaults={unifiedSearch.resetDefaultRules}
                  mushafRasmRules={unifiedSearch.mushafRasmRules}
                  isRasmCustomModified={unifiedSearch.isRasmCustomModified}
                  isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
                  onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen((v) => !v)}
                  onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
                  onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
                  onInsertRasmChar={(ch) =>
                    setFilters((prev) => ({ ...prev, searchQuery: prev.searchQuery + ch }))
                  }
                />
              </div>
            )}
            {/* شريط التصفية حسب نوع الوحدة */}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="تصفية حسب نوع الوحدة الصوتية">
              {KIND_FILTER_BUTTONS.map((btn) => {
                const count =
                  btn.value === 'all'
                    ? viewModel.units.length
                    : facets.kindCounts[btn.value];
                const isSelected = filters.kind === btn.value;
                return (
                  <button
                    aria-pressed={isSelected}
                    key={btn.value}
                    type="button"
                    data-testid={`kind-filter-${btn.value}`}
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        kind: btn.value,
                        unresolvedReason:
                          btn.value === 'unresolved' ? prev.unresolvedReason : 'all',
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] border text-xs font-sans-arabic font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                        : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span
                      className={`font-mono text-[10.5px] px-1.5 py-0.2 rounded-[4px] tabular-nums ${
                        isSelected
                          ? 'bg-black/20 text-[#F4F0E7]'
                          : 'bg-[#DED8C9]/50 dark:bg-[#33433F]/70 text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      {displayNumber(count)}
                    </span>
                  </button>
                );
              })}
            </div>
            <details className="mk-fold">
              <summary>
                <strong>تصفية تفصيلية</strong>
                <span>النطق والآية والحرف والقاعدة والغنّة</span>
                <ChevronDown size={16}/>
              </summary>
              <div className="mk-unit-fields">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  حالة النطق الصوتي
                </label>
                <select
                  data-testid="filter-realization" aria-label="حالة النطق"
                  value={filters.realization}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      realization: e.target.value as PhoneticUnitsFilterState['realization'],
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                >
                  <option value="all">الكل (متحققة وغير متحققة)</option>
                  <option value="realized">متحققة صوتياً فقط</option>
                  <option value="non_realized">غير منطوقة أو غير محسومة أو مستبعدة</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  رقم الآية
                </label>
                <select
                  data-testid="filter-verse" aria-label="رقم الآية"
                  value={filters.verseNumber === 'all' ? 'all' : String(filters.verseNumber)}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      verseNumber:
                        e.target.value === 'all' ? 'all' : Number(e.target.value),
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                >
                  <option value="all">جميع الآيات ({facets.verseNumbers.length})</option>
                  {facets.verseNumbers.map((v) => (
                    <option key={v} value={String(v)}>
                      الآية {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  الصوت المستنتج
                </label>
                <select
                  data-testid="filter-phoneme" aria-label="الصوت المستنتج"
                  value={filters.phoneme}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, phoneme: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                >
                  <option value="all">كل الأصوات المستنتجة</option>
                  {facets.phonemes.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label} ({displayNumber(p.count)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  الحرف الأصلي في الرسم
                </label>
                <select
                  data-testid="filter-orthographic-base" aria-label="الحرف الأصلي"
                  value={filters.orthographicBase}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, orthographicBase: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                >
                  <option value="all">كل الحروف الأصلية</option>
                  {facets.orthographicBases.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.value} ({displayNumber(b.count)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  القاعدة المفسّرة للتصنيف
                </label>
                <select
                  data-testid="filter-origin" aria-label="القاعدة المفسرة"
                  value={filters.origin}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, origin: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                >
                  <option value="all">كل القواعد ({facets.origins.length})</option>
                  {facets.origins.map((o) => (
                    <option key={o.value} value={o.value}>
                      {formatPhoneticOriginLabel(o.value)} ({displayNumber(o.count)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  الخيشوم والغنة / سبب عدم الحسم
                </label>
                <div className="flex gap-1.5">
                  <select
                    data-testid="filter-ghunnah" aria-label="الخيشوم والغنة"
                    value={filters.ghunnahFilter}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        ghunnahFilter:
                          e.target.value as PhoneticUnitsFilterState['ghunnahFilter'],
                      }))
                    }
                    className="flex-1 min-w-0 px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                  >
                    <option value="all">كل حالات الغنة</option>
                    <option value="any_khayshoom">أي خيشوم محقق</option>
                    <option value="inherent">غنة ذاتية فقط</option>
                    <option value="contextual_realized">غنة سياقية محققة</option>
                    <option value="pending_contextual">سياق خيشومي معلق</option>
                    <option value="silent_total_idgham">إدغام تام بغنة</option>
                  </select>
                  {facets.unresolvedReasons.length > 0 && (
                    <select
                      data-testid="filter-unresolved-reason" aria-label="سبب عدم الحسم"
                      value={filters.unresolvedReason}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          unresolvedReason: e.target.value,
                          kind: e.target.value !== 'all' ? 'unresolved' : prev.kind,
                        }))
                      }
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold"
                    >
                      <option value="all">كل أسباب عدم الحسم</option>
                      {facets.unresolvedReasons.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.value.slice(0, 42)} ({r.count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>
            </details>
          </div>

          <div className="mk-unit-workspace">
            <div data-testid="phonetic-units-list" className="mk-panel space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-sm font-bold font-sans-arabic flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                    <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    <span>قائمة الوحدات الصوتية</span>
                  </h5>
                  <p className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    انقر على أي سطر لعرض تفاصيل الوحدة وتفكيك كلمتها وآيتها.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs font-sans-arabic">
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">عدد النتائج في الصفحة:</span>
                  <select
                    data-testid="phonetic-units-pagesize" aria-label="عدد النتائج في الصفحة"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-mono font-bold text-xs"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>

              <div className="mk-unit-scroll" key={safePage}>
                <table className="w-full text-right text-xs font-sans-arabic">
                  <thead className="bg-[#F1ECE0] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-b border-[#DED8C9] dark:border-[#33433F]">
                    <tr>
                      <th>الكلمة</th>
                      <th>الرسم</th>
                      <th>الصوت</th>
                      <th>التصنيف</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                    {pagedUnits.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="p-6 text-center text-[#7B8885] font-sans-arabic"
                        >
                          لا توجد وحدات صوتية مطابقة للتصفية الحالية. جرّب تخفيف المرشحات أو مسح عبارة البحث.
                        </td>
                      </tr>
                    ) : (
                      pagedUnits.map((unit) => {
                        const isSelected = selectedUnit?.unitIndex === unit.unitIndex;
                        const badge = getVerificationBadge(unit);
                        return (
                          <tr
                            key={unit.unitIndex}
                            data-testid={`phonetic-unit-row-${unit.unitIndex}`}
                            tabIndex={0}
                            aria-selected={isSelected}
                            onKeyDown={event => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setSelectedUnitIndex(unit.unitIndex);
                              }
                            }}
                            onClick={() => setSelectedUnitIndex(unit.unitIndex)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25'
                                : 'hover:bg-[#F7F4EA] dark:hover:bg-[#1E2D2C]/40'
                            }`}
                          >
                            <td>
                              <div className="mk-unit-word">{unit.position.wordText}</div>
                              <small>آية {unit.position.verseNumber ?? '—'} · كلمة {unit.position.wordIndex + 1}</small>
                            </td>
                            <td className="p-2 align-top font-heading text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              {unit.rawSegment || '—'}
                            </td>

                            <td className="p-2 align-top font-heading text-base font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                              {unit.effectiveIsRealized && unit.phoneme !== null ? (
                                unit.phoneme
                              ) : (
                                <span className="text-xs font-sans-arabic text-[#7B8885]">—</span>
                              )}
                            </td>

                            <td className="p-2 align-top">
                              <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {formatPhoneticKindLabel(unit.effectiveKind)}
                              </div>
                              {unit.isAdapterIsolated && (
                                <div className="text-[10.5px] text-red-700 dark:text-red-300 font-sans-arabic">
                                  التصنيف الأولي: {formatPhoneticKindLabel(unit.kind)}
                                </div>
                              )}
                            </td>
                            <td className="p-2 align-top">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-[4px] border text-[11px] font-bold whitespace-nowrap ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* أزرار التنقل بين الصفحات */}
              {filteredUnits.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-sans-arabic">
                  <span
                    data-testid="phonetic-units-pagination-info"
                    className="text-[#53605E] dark:text-[#B7C1BC] tabular-nums"
                  >
                    صفحة {displayNumber(safePage)} من {displayNumber(totalPages)} (عرض{' '}
                    {displayNumber(pagedUnits.length)} من {displayNumber(filteredUnits.length)})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="phonetic-units-prev-page"
                      disabled={safePage <= 1}
                      onClick={() => {setPage(safePage - 1); setSelectedUnitIndex(null);}}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span>السابق</span>
                    </button>
                    <button
                      type="button"
                      data-testid="phonetic-units-next-page"
                      disabled={safePage >= totalPages}
                      onClick={() => {setPage(safePage + 1); setSelectedUnitIndex(null);}}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>التالي</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div data-testid="phonetic-units-inspector" className="mk-panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
                <h5 className="text-sm font-bold font-sans-arabic flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>تفاصيل الوحدة والكلمة والآية</span>
                </h5>
                {wordInspection && onOpenInReader && (
                  <button
                    type="button"
                    data-testid="phonetic-units-open-reader"
                    onClick={() =>
                      onOpenInReader(wordInspection.surahNumber, wordInspection.verseNumber)
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-xs font-sans-arabic font-bold border border-[#1A5C5C]/40 bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#79A9A0] hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح الآية في القارئ</span>
                  </button>
                )}
              </div>

              {!wordInspection ? (
                <p className="text-xs font-sans-arabic text-[#7B8885] py-6 text-center">
                  اختر وحدة صوتية من القائمة لفحص خصائصها وموضعها في الكلمة والآية.
                </p>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* المستوى الأساسي للوحدة المختارة */}
                  <div
                    data-testid="selected-unit-details"
                    className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-sans-arabic text-[11.5px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        السورة {wordInspection.surahNumber} · الآية {wordInspection.verseNumber} · الكلمة{' '}
                        {wordInspection.wordIndex + 1}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-bold ${
                          getVerificationBadge(wordInspection.targetUnit).className
                        }`}
                      >
                        {getVerificationBadge(wordInspection.targetUnit).label}
                      </span>
                    </div>

                    <p className="text-[11.5px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                      {explainPhoneticUnitStatus(wordInspection.targetUnit)}
                    </p>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          الجزء المكتوب في الكلمة:
                        </span>
                        <span className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {wordInspection.targetUnit.rawSegment || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          الصوت المستنتج:
                        </span>
                        <span className="font-heading text-lg font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                          {wordInspection.targetUnit.effectiveIsRealized &&
                          wordInspection.targetUnit.phoneme !== null
                            ? wordInspection.targetUnit.phoneme
                            : 'بلا صوت منطوق'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          تصنيف الوحدة:
                        </span>
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatPhoneticKindLabel(wordInspection.targetUnit.effectiveKind)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          الحرف الأصلي في الرسم:
                        </span>
                        <span className="font-heading font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {wordInspection.targetUnit.orthographicBase}
                          {wordInspection.targetUnit.orthographicCarrier &&
                          wordInspection.targetUnit.orthographicCarrier !==
                            wordInspection.targetUnit.orthographicBase
                            ? ` (كرسي الحرف: ${wordInspection.targetUnit.orthographicCarrier})`
                            : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          القاعدة المفسّرة:
                        </span>
                        <span className="font-sans-arabic font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatPhoneticOriginLabel(wordInspection.targetUnit.origin)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#53605E] dark:text-[#B7C1BC] block">
                          الترتيب داخل الكلمة:
                        </span>
                        <span className="font-sans-arabic font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                          الوحدة {wordInspection.targetUnit.position.slotIndex + 1} (من الحرف الأصلي{' '}
                          {wordInspection.targetUnit.sourceLetterIndex + 1})
                        </span>
                      </div>
                    </div>

                    {wordInspection.targetUnit.originalMarks.length > 0 && (
                      <div className="pt-1">
                        <span className="text-[#53605E] dark:text-[#B7C1BC]">
                          علامات الضبط والتشكيل:{' '}
                        </span>
                        <span className="font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                          {wordInspection.targetUnit.originalMarks
                            .map(formatDiacriticMarkLabel)
                            .join('، ')}
                        </span>
                      </div>
                    )}

                    {(wordInspection.targetUnit.geminationRole !== 'none' ||
                      wordInspection.targetUnit.ghunnahClassification !== 'none') && (
                      <div className="pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 space-y-1">
                        {wordInspection.targetUnit.geminationRole !== 'none' && (
                          <div>
                            <span className="text-[#53605E] dark:text-[#B7C1BC]">التشديد: </span>
                            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              {formatGeminationRoleLabel(wordInspection.targetUnit.geminationRole)}
                            </span>
                          </div>
                        )}
                        {wordInspection.targetUnit.ghunnahClassification !== 'none' && (
                          <div>
                            <span className="text-[#53605E] dark:text-[#B7C1BC]">
                              الخيشوم والغنة:{' '}
                            </span>
                            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                              {formatGhunnahClassLabel(
                                wordInspection.targetUnit.ghunnahClassification
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {(wordInspection.targetUnit.reason ||
                      wordInspection.targetUnit.adapterIsolationReason) && (
                      <div className="p-2.5 rounded-[5px] border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                        <strong>التوضيح العلمي للحالة: </strong>
                        {getEffectiveUnresolvedReason(wordInspection.targetUnit)}
                      </div>
                    )}

                    {/* المستوى المتقدم: التفاصيل العلمية والفنية (قابلة للفتح) */}
                    <div className="pt-1 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                      <button
                        type="button"
                        data-testid="phonetic-units-advanced-details-toggle"
                        onClick={() => setShowAdvancedDetails((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0] hover:underline cursor-pointer"
                      >
                        <Microscope className="w-3.5 h-3.5" />
                        <span>التفاصيل العلمية والفنية</span>
                        {showAdvancedDetails ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {showAdvancedDetails && (
                        <div
                          data-testid="phonetic-units-advanced-details"
                          className="mt-2 p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC]"
                        >
                          <div>
                            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                              مرجع الوحدة في السورة:{' '}
                            </strong>
                            <span className="font-mono">{wordInspection.targetUnit.id}</span>
                          </div>
                          <div>
                            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                              موضع الكلمة في الجملة القرائية:{' '}
                            </strong>
                            {formatUtteranceWordRoleLabel(
                              wordInspection.targetUnit.position.utteranceWordRole
                            )}
                          </div>
                          <div>
                            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                              حكم الغنة التفصيلي:{' '}
                            </strong>
                            {formatGhunnahSourceLabel(
                              wordInspection.targetUnit.nasalOverlay.ghunnahSource
                            )}
                          </div>
                          {wordInspection.targetUnit.geminationGroupId && (
                            <div>
                              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                                رابط شقي الحرف المشدد:{' '}
                              </strong>
                              <span className="font-mono">
                                {wordInspection.targetUnit.geminationGroupId}
                              </span>
                            </div>
                          )}
                          <div>
                            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                              ترتيب الموضع الصفرّي:{' '}
                            </strong>
                            الخانة {wordInspection.targetUnit.position.slotIndex} · الحرف الأصلي رقم{' '}
                            {wordInspection.targetUnit.sourceLetterIndex}
                          </div>
                          {wordInspection.targetUnit.isAdapterIsolated && (
                            <div className="text-red-800 dark:text-red-300">
                              <strong>التصنيف الأولي قبل التحقق: </strong>
                              {formatPhoneticKindLabel(wordInspection.targetUnit.kind)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* تفكيك الكلمة الكاملة بالترتيب الصحيح */}
                  <div
                    data-testid="word-phonetic-sequence"
                    className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2.5"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] block">
                          الكلمة الكاملة وتسلسل وحداتها ({wordInspection.surahNumber}:
                          {wordInspection.verseNumber} · الكلمة {wordInspection.wordIndex + 1})
                        </span>
                        <span className="font-heading text-xl font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {wordInspection.wordText}
                        </span>
                      </div>
                      <span className="text-[11px] font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                        {wordInspection.wordUnits.length} وحدة في {wordInspection.slots.length} موضعاً
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {wordInspection.slots.map((slot) => (
                        <div
                          key={slot.slotIndex}
                          className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                            <span>
                              ترتيب الوحدة داخل الكلمة: <strong>{slot.slotIndex + 1}</strong> · موضع
                              الحرف الأصلي:{' '}
                              <strong>{slot.sourceLetterIndices.map((i) => i + 1).join('، ')}</strong>
                            </span>
                            <span className="font-heading text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              {slot.rawSegment}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {slot.units.map((wu) => {
                              const isCurrent = wu.unitIndex === wordInspection.targetUnit.unitIndex;
                              const badge = getVerificationBadge(wu);
                              return (
                                <button
                                  key={wu.unitIndex}
                                  type="button"
                                  onClick={() => setSelectedUnitIndex(wu.unitIndex)}
                                  className={`px-2 py-1 rounded-[4px] border text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                                    isCurrent
                                      ? 'border-[#1A5C5C] bg-[#1A5C5C]/15 dark:bg-[#2B7470]/30 font-bold'
                                      : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C]/50'
                                  }`}
                                >
                                  <span className="font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                    {wu.effectiveIsRealized && wu.phoneme !== null
                                      ? wu.phoneme
                                      : '—'}
                                  </span>
                                  <span className="font-sans-arabic text-[10.5px] text-[#53605E] dark:text-[#B7C1BC]">
                                    {formatPhoneticKindLabel(wu.effectiveKind)}
                                  </span>
                                  {wu.effectiveKind === 'unresolved' && (
                                    <span className="text-[10px] text-amber-700 dark:text-amber-300 font-bold">
                                      ({badge.label})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {wordInspection.unresolvedUnitsInWord.length > 0 && (
                      <div className="p-2.5 rounded-[5px] border border-amber-500/40 bg-amber-500/10 space-y-1">
                        <div className="font-bold text-amber-900 dark:text-amber-200 text-[11px]">
                          وحدات غير محسومة داخل هذه الكلمة ({wordInspection.unresolvedUnitsInWord.length}):
                        </div>
                        {wordInspection.unresolvedUnitsInWord.map((uu) => (
                          <div
                            key={uu.unitIndex}
                            className="text-[11px] text-amber-900 dark:text-amber-200"
                          >
                            • الموضع {uu.position.slotIndex + 1} ({uu.rawSegment}):{' '}
                            {getEffectiveUnresolvedReason(uu)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* نص الآية العثماني وتمييز الكلمة المستهدفة */}
                  <div
                    data-testid="ayah-uthmani-context"
                    className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                      <span>
                        نص الآية الكامل (السورة {wordInspection.surahNumber} · الآية{' '}
                        {wordInspection.verseNumber})
                      </span>
                      <span className="font-sans-arabic font-bold">
                        موضع الكلمة: {wordInspection.wordIndex + 1}
                      </span>
                    </div>

                    {wordInspection.ayahTokens.length > 0 ? (
                      <p
                        dir="rtl"
                        className="font-heading text-lg leading-loose text-[#0F1419] dark:text-[#F4F0E7]"
                      >
                        {wordInspection.ayahTokens.map((tk, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 ? ' ' : ''}
                            {tk.isTargetWord ? (
                              <mark
                                data-testid="ayah-target-word-highlight"
                                className="px-1 py-0.5 rounded-[4px] bg-[#1A5C5C]/20 dark:bg-[#2B7470]/45 text-[#0F1419] dark:text-[#F4F0E7] border-b-2 border-[#1A5C5C] dark:border-[#C5A16A]"
                              >
                                {tk.token}
                              </mark>
                            ) : (
                              <span>{tk.token}</span>
                            )}
                          </React.Fragment>
                        ))}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#7B8885]">
                        تعذر تحميل نص الآية الكامل لهذه السورة.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
