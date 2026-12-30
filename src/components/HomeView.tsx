import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, LayoutGrid, ScanLine, Search, Sparkles, Telescope, X } from 'lucide-react';
import { preloadOnIntent } from '../labLoaders';
import type { ActiveTab } from '../types';
import { ALL_HOME_GROUPS, normalizeSearchText, searchHomeTools, labName, findLabItemByTab, type HomeLabGroupDefinition, type LabToolItem } from '../data/labCatalog';
import { computeHomeFitScale } from '../utils/homeViewportFit';
import { LabBadge } from './LabBadge';

export { searchHomeTools } from '../data/labCatalog';

export function ToolPath({ tab, onGoHome }: {
  tab: ActiveTab;
  onGoHome: (group?: HomeLabGroupDefinition) => void;
}) {
  const { group, item } = findLabItemByTab(tab);
  return (
    <nav className="launcher tool-path text-xs" aria-label="مسار الأداة">
      <button type="button" onClick={() => onGoHome()}><LayoutGrid size={16} />المختبرات</button>
      <ChevronLeft size={15} />
      <button type="button" onClick={() => onGoHome(group)}><LabBadge group={group} />{group.label}</button>
      <ChevronLeft size={15} />
      <strong aria-current="page">{item.label}</strong>
    </nav>
  );
}

interface HomeViewProps {
  homeResetNonce: number;
  selectedGroup: HomeLabGroupDefinition | null;
  onSelectGroup: (group: HomeLabGroupDefinition | null) => void;
  lastActiveTab: ActiveTab;
  hasEnteredLab: boolean;
  onSelectTool: (tab: ActiveTab) => void;
  onOpenMethodology: () => void;
}

export function HomeView({
  homeResetNonce, selectedGroup, onSelectGroup, lastActiveTab, hasEnteredLab, onSelectTool, onOpenMethodology,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const outerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousGroup = useRef(selectedGroup);
  const [fitScale, setFitScale] = useState(1);
  useLayoutEffect(() => setSearchQuery(''), [homeResetNonce]);

  const normalizedQuery = normalizeSearchText(searchQuery);
  const searchMatches = useMemo(() => searchHomeTools(searchQuery), [searchQuery]);

  // Limit fitting to small adjustments. A short window can scroll instead of shrinking the text.
  useLayoutEffect(() => {
    const outer = outerRef.current!;
    const content = contentRef.current!;
    outer.scrollTop = 0;
    if (normalizedQuery) {
      setFitScale(1);
      return;
    }
    const measure = () => {
      setFitScale(computeHomeFitScale({
        availableHeight: outer.clientHeight,
        naturalHeight: content.offsetHeight,
        minScale: 0.94,
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(content);
    return () => observer.disconnect();
  }, [selectedGroup, normalizedQuery]);

  useLayoutEffect(() => {
    const previous = previousGroup.current;
    previousGroup.current = selectedGroup;
    if (selectedGroup) {
      contentRef.current?.querySelector('h1')?.focus({ preventScroll: true });
    } else if (previous) {
      contentRef.current?.querySelector<HTMLButtonElement>(`[data-group="${previous.id}"]`)?.focus();
    }
  }, [selectedGroup]);

  function clearSearch() {
    setSearchQuery('');
    searchRef.current?.focus();
  }

  function toolRow(item: LabToolItem, group?: HomeLabGroupDefinition) {
    const Icon = item.icon;
    const isCurrent = hasEnteredLab && lastActiveTab === item.id;
    return (
      <button type="button" key={item.id} {...preloadOnIntent(item.id)} className="tool-row" onClick={() => {
        if (item.id === 'methodology-reference') onOpenMethodology();
        else onSelectTool(item.id);
      }}>
        <Icon className="tool-icon" />
        <span className="tool-copy">
          <strong className="text-sm">{item.label}</strong>
          <span className="text-xs">{item.desc}</span>
        </span>
        {group && <span className="result-section text-xs"><LabBadge group={group} />{group.label}</span>}
        {isCurrent && <span className="last-tool text-xs" title="المختبر المفتوح حالياً">آخر أداة</span>}
        <ArrowLeft className="tool-arrow" size={18} />
      </button>
    );
  }

  return (
    <div ref={outerRef} className="launcher home-scroll" dir="rtl">
      <div ref={contentRef} className="home-content" style={{ zoom: fitScale }}>
        {selectedGroup ? (
          <section className="tool-index" aria-labelledby="group-title">
            <button type="button" className="all-labs text-sm" onClick={() => onSelectGroup(null)}>
              <ArrowRight size={18} /> العودة للمختبرات الأساسية
            </button>
            <div className="group-heading">
              <LabBadge group={selectedGroup} />
              <h1 id="group-title" tabIndex={-1} className="font-heading font-bold font-cat-large-h1-resp">
                {selectedGroup.label}
              </h1>
            </div>
            <div className="tool-list" aria-label="أدوات المختبر" role="group">
              {selectedGroup.items.map(item => toolRow(item))}
            </div>
          </section>
        ) : (
          <>
            <div className="home-intro">
              <h1 className="font-heading font-bold font-cat-large-display-resp">مختبرات بصمة السور</h1>
              <div className="home-actions">
                <div className="home-search">
                  <Search size={19} aria-hidden="true" />
                  <input type="search" ref={searchRef} value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن مختبر أو أداة..." aria-label="ابحث عن مختبر أو أداة" title="اكتب اسم أداة أو رقم قسم من 1 إلى 6"
                    className="text-sm" />
                  {searchQuery && (
                    <button type="button" onClick={clearSearch} aria-label="مسح البحث"><X size={18} /></button>
                  )}
                </div>
                <button type="button" {...preloadOnIntent('relations')} onClick={() => onSelectTool('relations')} className="open-discovery open-relations text-sm" title="مختبر العلاقات والاكتشاف التلقائي">
                  <Sparkles size={19} /> {labName('relations')}
                </button>
                <button type="button" {...preloadOnIntent('discovery')} onClick={() => onSelectTool('discovery')} className="open-discovery text-sm">
                  <Telescope size={19} /> {labName('discovery')}
                </button>
                <button type="button" {...preloadOnIntent('passages')} onClick={() => onSelectTool('passages')} className="open-discovery text-sm">
                  <ScanLine size={19} /> {labName('passages')}
                </button>
                <button type="button" {...preloadOnIntent('quran-reader')} onClick={() => onSelectTool('quran-reader')} className="open-reader text-sm">
                  <BookOpen size={19} /> {labName('quran-reader')}
                </button>
              </div>
            </div>
            {normalizedQuery ? (
              <section className="tool-index results">
                <div className="results-header text-xs">
                  <span role="status">{searchMatches.length ? `نتائج البحث (${searchMatches.length})` : 'لا توجد أدوات مطابقة'}</span>
                  <button type="button" onClick={clearSearch}>عرض المختبرات</button>
                </div>
                {!!searchMatches.length && <div className="tool-list">
                  {searchMatches.map(({group, item}) => toolRow(item, group))}
                </div>}
              </section>
            ) : (
              <>
                <div className="lab-grid" role="group" aria-label="المختبرات الأساسية">
                  {ALL_HOME_GROUPS.map(group => (
                    <button type="button" className="lab-card" key={group.id} data-group={group.id}
                      onClick={() => onSelectGroup(group)}>
                      <LabBadge group={group} />
                      <span className="lab-copy">
                        <strong className="text-base">{group.label}</strong>
                        <span className="text-xs">{group.summary}</span>
                      </span>
                      <ArrowLeft size={19} className="tool-arrow" />
                    </button>
                  ))}
                </div>
                {hasEnteredLab && (
                  <button type="button" className="resume-tool text-sm" {...preloadOnIntent(lastActiveTab)} onClick={() => onSelectTool(lastActiveTab)}>
                    متابعة {labName(lastActiveTab)} <ArrowLeft size={17} />
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
