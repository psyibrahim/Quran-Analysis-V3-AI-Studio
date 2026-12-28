import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, AudioLines, BookOpen, ChevronLeft, LayoutGrid, ScanLine, Search, Sparkles, Telescope, X } from 'lucide-react';
import { preloadOnIntent } from '../labLoaders';
import type { ActiveTab } from '../types';
import { ALL_HOME_GROUPS, STANDARDS_HOME_GROUP, findLabItemByTab, type HomeLabGroupDefinition, type LabToolItem } from '../data/labCatalog';
import { computeHomeFitScale } from '../utils/homeViewportFit';

function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

const GROUP_STYLE: Record<string, { hint: string; tone: string }> = {
  quran: { hint: 'اقرأ القرآن واستكشف سوره', tone: 'jade' },
  mushaf: { hint: 'قارن المصاحف والسور والكلمات', tone: 'blue' },
  letters: { hint: 'تتبّع الحروف والحركات', tone: 'ochre' },
  linguistics: { hint: 'استكشف الأصوات وفواصل الآيات', tone: 'plum' },
  similarity: { hint: 'ابحث عن التشابه والتكرار', tone: 'rose' },
  standards: { hint: 'اضبط قواعد العدّ وراجع المنهج', tone: 'slate' },
};

const TOOL_HINTS: Partial<Record<LabToolItem['id'], string>> = {
  'quran-reader': 'اقرأ الآيات وابحث في نصّ القرآن',
  explorer: 'تصفّح السور واطّلع على بيانات كل سورة',
  'position-explorer': 'انتقل إلى حرف أو كلمة أو آية برقمها',
  'prime-positions': 'استكشف المواضع التي ترتيبها عدد أولي',
  discovery: 'اختبر فكرتك على السور وافحص الشواهد',
  passages: 'ابحث عن أقصر المقاطع وأطولها وحرّك النافذة',
  relations: 'فاجئني بعلاقة أو اكتشف نظائر أي نمط',
  dashboard: 'تعرّف على أعداد السور والآيات والكلمات',
  'mushaf-direct': 'اعرض روايتي حفص وورش جنبًا إلى جنب',
  'mushaf-diff-table': 'تتبّع الفروق في عدّ الآيات ومواضع نهاياتها',
  'meccan-medinan': 'قارن خصائص السور المكية والمدنية',
  comparator: 'اختر سورتين وقارن إحصاءاتهما',
  'word-comparator': 'قارن تكرار الكلمات ومواضعها',
  'letters-heatmap': 'شاهد تكرار كل حرف في السور بالألوان',
  'letters-extremes': 'اعرف أين يكثر كل حرف وأين يقلّ',
  'letters-diacritics': 'أحصِ الحركات والتنوين والسكون والشدّات',
  'letters-cumulative': 'تتبّع مجموع تكرارات الحرف من سورة إلى أخرى',
  'verse-endings': 'استكشف أصوات أواخر الآيات',
  'letters-phonetics': 'تعرّف على مخارج الحروف وصفاتها',
  'openings-families': 'اجمع السور التي تتشابه في بداياتها',
  'lexical-richness': 'اكتشف مدى تنوّع كلمات السورة',
  'similarity-closest': 'اختر سورة واعرف أكثر السور شبهًا بها',
  'similarity-matrix': 'قارن درجات التشابه بين جميع السور',
  'similarity-clusters': 'قارن مجموعات السور في أعدادها وألفاظها',
  'mutashabihat-lab': 'راجع الآيات المتشابهة وميّز الفروق بينها',
  'word-frequencies': 'اعرف كم مرّة وردت كل كلمة وأين وردت',
  'statistical-standards': 'حدّد طريقة عدّ الحروف والكلمات والبسملة',
  'methodology-reference': 'تعرّف على طريقة حساب النتائج',
};

function toolName(item: LabToolItem) {
  return item.label.replace(/^مختبر /, '').replace(' — بصمة السور', '');
}

export function searchHomeTools(query: string) {
  const terms = query.split('/').map(segment => ({
    term: normalizeSearchText(segment),
    endsAtWordBoundary: /\s$/.test(segment),
  })).filter(({ term }) => term.length > 0);
  if (!terms.length) return [];

  const matches = (raw: string) => {
    const text = normalizeSearchText(raw);
    return terms.some(({term, endsAtWordBoundary}) =>
      endsAtWordBoundary
        ? (text + ' ').includes(term + ' ')
        : text.includes(term)
    );
  };

  const results: Array<{ group: HomeLabGroupDefinition; item: LabToolItem; rank: number }> = [];
  for (const group of ALL_HOME_GROUPS) {
    const groupMatched = matches(group.label);
    for (const item of group.items) {
      // Avoid returning every sibling just because a group summary lists this tool.
      const name = normalizeSearchText(toolName(item));
      const details = [TOOL_HINTS[item.id], item.desc, item.researchBrief, ...item.keywords].join(' ');
      if (terms.some(({term}) => name === term)) results.push({ group, item, rank: 0 });
      else if (matches(item.label)) results.push({ group, item, rank: 1 });
      else if (groupMatched || matches(details)) results.push({ group, item, rank: 2 });
    }
  }
  return results.sort((a, b) => a.rank - b.rank);
}

function GroupIcon({ group }: { group: HomeLabGroupDefinition }) {
  const Icon = group.id === 'linguistics' ? AudioLines : group.icon;
  return (
    <span className="group-icon" data-tone={GROUP_STYLE[group.id].tone} aria-hidden="true">
      {group.id === 'letters' ? <span className="font-heading">ضَ</span> : <Icon />}
    </span>
  );
}

export function ToolPath({ tab, onGoHome }: {
  tab: ActiveTab;
  onGoHome: (group?: HomeLabGroupDefinition) => void;
}) {
  const { group, item } = findLabItemByTab(tab);
  const parent = group ?? STANDARDS_HOME_GROUP;
  return (
    <nav className="launcher tool-path text-xs" aria-label="مسار الأداة">
      <button type="button" onClick={() => onGoHome()}><LayoutGrid size={16} />المختبرات</button>
      <ChevronLeft size={15} />
      <button type="button" onClick={() => onGoHome(parent)}>{parent.label}</button>
      <ChevronLeft size={15} />
      <strong aria-current="page">{toolName(item)}</strong>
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
          <strong className="text-sm">{toolName(item)}</strong>
          <span className="text-xs">{group?.label ?? TOOL_HINTS[item.id] ?? item.desc}</span>
        </span>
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
              <GroupIcon group={selectedGroup} />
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
                    placeholder="ابحث عن مختبر أو أداة..." aria-label="ابحث عن مختبر أو أداة"
                    className="text-sm" />
                  {searchQuery && (
                    <button type="button" onClick={clearSearch} aria-label="مسح البحث"><X size={18} /></button>
                  )}
                </div>
                <button type="button" {...preloadOnIntent('relations')} onClick={() => onSelectTool('relations')} className="open-discovery open-relations text-sm" title="مختبر العلاقات والاكتشاف التلقائي">
                  <Sparkles size={19} /> فاجئني
                </button>
                <button type="button" {...preloadOnIntent('discovery')} onClick={() => onSelectTool('discovery')} className="open-discovery text-sm">
                  <Telescope size={19} /> الاكتشاف الحر
                </button>
                <button type="button" {...preloadOnIntent('passages')} onClick={() => onSelectTool('passages')} className="open-discovery text-sm">
                  <ScanLine size={19} /> حدود المقاطع
                </button>
                <button type="button" {...preloadOnIntent('quran-reader')} onClick={() => onSelectTool('quran-reader')} className="open-reader text-sm">
                  <BookOpen size={19} /> قراءة المصحف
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
                      <GroupIcon group={group} />
                      <span className="lab-copy">
                        <strong className="text-base">{group.label}</strong>
                        <span className="text-xs">{GROUP_STYLE[group.id].hint}</span>
                      </span>
                      <ArrowLeft size={19} className="tool-arrow" />
                    </button>
                  ))}
                </div>
                {hasEnteredLab && (
                  <button type="button" className="resume-tool text-sm" {...preloadOnIntent(lastActiveTab)} onClick={() => onSelectTool(lastActiveTab)}>
                    متابعة {toolName(findLabItemByTab(lastActiveTab).item)} <ArrowLeft size={17} />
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
