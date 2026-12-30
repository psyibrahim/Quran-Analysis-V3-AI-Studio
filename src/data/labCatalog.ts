import type { ComponentType } from 'react';
import {
  ArrowRightLeft,
  AudioLines,
  BarChart3,
  BookOpen,
  BookOpenText,
  Compass,
  CopyCheck,
  FileText,
  Flame,
  GitCompare,
  GitFork,
  Grid3X3,
  Hash,
  Layers,
  LibraryBig,
  ListFilter,
  Mic,
  Network,
  Scale,
  ScanLine,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Table,
  Telescope,
  TextQuote,
  TrendingUp,
} from 'lucide-react';
import type { ActiveTab } from '../types';

export interface LabToolItem {
  id: ActiveTab | 'methodology-reference';
  label: string;
  aliases?: string[];
  desc: string;
  researchBrief: string;
  keywords: string[];
  icon: ComponentType<{ className?: string }>;
}

export interface LabGroupDefinition {
  id: string;
  number: string;
  label: string;
  summary: string;
  tone: 'jade' | 'blue' | 'plum' | 'ochre' | 'rose' | 'slate';
  icon: LabToolItem['icon'] | string;
  items: LabToolItem[];
}

// Cards, both navigation bars and the guide follow the same reading order.
export const LAB_GROUPS: LabGroupDefinition[] = [
  {
    id: 'quran',
    number: '1',
    label: 'المصحف',
    summary: 'القراءة وفهرس السور والإحصاءات',
    tone: 'jade',
    icon: BookOpen,
    items: [
      {
        id: 'quran-reader',
        label: 'قراءة المصحف',
        desc: 'اقرأ الآيات وابحث في نصّ القرآن',
        researchBrief: 'يعرض النص القرآني كاملاً برسم الرواية المختارة مع الانتقال الفوري بين السور والآيات وربط كل سورة ببصمتها الإحصائية.',
        keywords: ['قراءة', 'المصحف', 'آية', 'سورة', 'تلاوة', 'حفص', 'ورش'],
        icon: BookOpen,
      },
      {
        id: 'explorer',
        label: 'فهرس السور',
        aliases: ['بصمة السور', 'بصمة السورة'],
        desc: 'افتح سورة لاستكشاف بصمتها وإحصاءاتها',
        researchBrief: 'يتيح استعراض السور الـ 114 وفرزها وفق الطول والترتيب النزولي والمكي والمدني مع معاينة البصمة التفصيلية لكل سورة.',
        keywords: ['فهرس', 'السور', 'بحث', 'تصنيف', 'نزول', 'مكي', 'مدني'],
        icon: Compass,
      },
      {
        id: 'position-explorer',
        label: 'البحث بالرقم',
        aliases: ['فهرس المواضع القرآنية'],
        desc: 'انتقل إلى حرف أو كلمة أو آية برقمها',
        researchBrief: 'يمكّن من تتبع الموقع الدقيق لأي حرف أو كلمة أو آية على مستوى السورة والمصحف وحساب النطاقات والفواصل الرقمية.',
        keywords: ['مواضع', 'موقع', 'ترتيب', 'نطاق', 'حرف', 'كلمة', 'آية'],
        icon: Hash,
      },
      {
        id: 'dashboard',
        label: 'إحصاءات القرآن',
        aliases: ['لوحة الإحصاءات', 'لوحة المؤشرات الإحصائية العامة للقرآن الكريم'],
        desc: 'تعرّف على أعداد السور والآيات والكلمات',
        researchBrief: 'يجمع المؤشرات الكلية للقرآن الكريم وتوزيعات السور والأحرف والكلمات في لوحة قياس موحدة للمقارنة السريعة.',
        keywords: ['لوحة', 'إحصاءات', 'مؤشرات', 'موازين', 'ملخص'],
        icon: BarChart3,
      },
    ],
  },
  {
    id: 'surahs',
    number: '2',
    label: 'السور',
    summary: 'مقارنة السور وفواتحها وأوجه التشابه',
    tone: 'blue',
    icon: LibraryBig,
    items: [
      {
        id: 'comparator',
        label: 'مقارنة السور',
        aliases: ['المقارنة المتجهية المرنة'],
        desc: 'قارن إحصاءات سورتين إلى سبع سور',
        researchBrief: 'يضع سورتين أو أكثر في ميزان تحليلي واحد لمقارنة التوزيع الحرفي والأطوال والتقارب الإحصائي بينهما.',
        keywords: ['مقارنة', 'سورتين', 'سورة', 'تطابق', 'فروق'],
        icon: GitCompare,
      },
      {
        id: 'meccan-medinan',
        label: 'المكي والمدني',
        aliases: ['مقارنة المكي والمدني'],
        desc: 'قارن خصائص السور المكية والمدنية',
        researchBrief: 'يقارن بين السور المكية والمدنية في متوسط طول الآية والتنوع المعجمي وتواتر الحروف وأنماط الفواصل.',
        keywords: ['مكي', 'مدني', 'نزول', 'مقارنة', 'خصائص'],
        icon: BarChart3,
      },
      {
        id: 'openings-families',
        label: 'فواتح السور',
        aliases: ['عوائل السور وفواتح الحروف', 'مختبر عوائل السور وفواتح الحروف المقطعة'],
        desc: 'اجمع السور التي تتشابه في بداياتها',
        researchBrief: 'يختبر العلاقة الإحصائية بين الحروف المقطعة في فواتح السور وبنية الحروف الداخلية لعوائل السور المتآخية.',
        keywords: ['فواتح', 'حروف مقطعة', 'عوائل', 'حواميم', 'مسبحات', 'طواسين'],
        icon: BookOpenText,
      },
      {
        id: 'similarity-clusters',
        label: 'مجموعات السور',
        aliases: ['تحزيب الصحابة ومقارنة مجموعات السور'],
        desc: 'قارن مجموعات السور بحسب تحزيب الصحابة',
        researchBrief: 'مقارنة وصفية لمجموعات محددة مسبقاً، مع مقاييس تجانس اختيارية.',
        keywords: ['عناقيد وتصنيف السور', 'عناقيد', 'تصنيف', 'تحزيب', 'فمي بشوق', 'تجمع'],
        icon: Share2,
      },
      {
        id: 'similarity-closest',
        label: 'أقرب السور',
        desc: 'اختر سورة واعرف أكثر السور شبهًا بها',
        researchBrief: 'يقارن توزيعات الحروف وغيرها من خصائص السور، ولا يستنتج تشابهاً في المعنى.',
        keywords: ['تشابه', 'أقرب', 'توزيع الحروف'],
        icon: Network,
      },
      {
        id: 'similarity-matrix',
        label: 'جدول التشابه',
        aliases: ['المصفوفة الكاملة', 'مصفوفة تشابه السور'],
        desc: 'قارن درجات التشابه بين جميع السور',
        researchBrief: 'يُظهر شبكة الارتباطات والتشابه الكمي بين السور الـ 114 في مصفوفة تفاعلية مع استكشاف أقرب النظائر لكل سورة.',
        keywords: ['مصفوفة تشابه السور', 'مصفوفة', 'تشابه', '114', 'ارتباط', 'شبكة', 'نظائر'],
        icon: Grid3X3,
      },
    ],
  },
  {
    id: 'words',
    number: '3',
    label: 'الكلمات والآيات',
    summary: 'تكرار الكلمات والمتشابهات وفواصل الآيات',
    tone: 'plum',
    icon: TextQuote,
    items: [
      {
        id: 'word-frequencies',
        label: 'تكرار الكلمات',
        aliases: ['مختبر الترددات القرآنية', 'الترددات القرآنية'],
        desc: 'اعرف كم مرّة وردت كل كلمة وأين وردت',
        researchBrief: 'يفهرس التردد الدقيق للكلمات عبر القرآن ومواضع ورودها الأولى والأخيرة والفروق والعلاقات الرقمية بينها.',
        keywords: ['ترددات', 'تكرار', 'كلمات', 'توافق', 'علاقات عددية'],
        icon: BarChart3,
      },
      {
        id: 'roots',
        label: 'مختبر الجذور',
        desc: 'تتبّع صيغ الجذر وشواهده في حفص',
        researchBrief: 'يصل كل موضع بتصنيف المصدر، ويعرض الصيغ الواردة في الآيات مع تمييز الكلمات المتعددة التصنيف.',
        keywords: ['الجذور', 'جذر', 'اشتقاق', 'صيغ', 'شواهد'],
        icon: GitFork,
      },
      {
        id: 'word-comparator',
        label: 'مقارنة الكلمات',
        desc: 'قارن تكرار الكلمات ومواضعها',
        researchBrief: 'يرصد تكرارات الكلمات والعبارات وتزامن حضورها وتوزعها عبر السور والآيات مع ضبط الصيغ والاستثناءات.',
        keywords: ['كلمات', 'ألفاظ', 'تزامن', 'تكرار', 'تعايش', 'بحث'],
        icon: ArrowRightLeft,
      },
      {
        id: 'lexical-richness',
        label: 'تنوّع الكلمات',
        aliases: ['تنوع الألفاظ وتكرارها'],
        desc: 'اكتشف مدى تنوّع كلمات السورة',
        researchBrief: 'يقيس تنوع الألفاظ ويعرض شواهدها وأثر التوحيد.',
        keywords: ['تنوع معجمي', 'مفردات', 'ثراء', 'تكرار', 'TTR'],
        icon: ListFilter,
      },
      {
        id: 'mutashabihat-lab',
        label: 'الآيات المتشابهة',
        aliases: ['مختبر المتشابهات', 'المتشابهات', 'مختبر المتشابهات القرآنية'],
        desc: 'راجع الآيات المتشابهة وميّز الفروق بينها',
        researchBrief: 'يعرض الآيات المتشابهة لفظياً مع إبراز مواضع الفروق والزيادة والنقصان وضوابط الضبط والمراجعة.',
        keywords: ['متشابهات', 'لفظية', 'مقارنة', 'حفظ', 'ضوابط', 'مراجعة'],
        icon: CopyCheck,
      },
      {
        id: 'verse-endings',
        label: 'فواصل الآيات',
        aliases: ['فواصل الآيات والإيقاع'],
        desc: 'استكشف أصوات أواخر الآيات',
        researchBrief: 'يرسم الطيف الصوتي لخواتيم الآيات ويقيس تجانس الروي وتدرج الأطوال الإيقاعية داخل السور.',
        keywords: ['فواصل', 'إيقاع', 'روي', 'قافية', 'خواتيم', 'آيات'],
        icon: AudioLines,
      },
    ],
  },
  {
    id: 'letters',
    number: '4',
    label: 'الحروف',
    summary: 'تكرار الحروف والتشكيل والمخارج',
    tone: 'ochre',
    icon: 'ضَ',
    items: [
      {
        id: 'letters-heatmap',
        label: 'خريطة الحروف',
        desc: 'شاهد تكرار كل حرف في السور بالألوان',
        researchBrief: 'يعرض مصفوفة بصرية لتكرار كل حرف عربي ونسبته في جميع السور، مع كشف مواضع الغياب والكثافة القصوى.',
        keywords: ['خريطة', 'حروف', 'تردد', 'مصفوفة', 'حرارية', 'هجائية'],
        icon: Flame,
      },
      {
        id: 'letters-comparator',
        label: 'مقارنة الحروف',
        aliases: ['مقارنة تكرار الحروف'],
        desc: 'قارن تكرار الحروف بين السور',
        researchBrief: 'يقارن توزع الحروف وتكراراتها بين السور المختارة.',
        keywords: ['حروف', 'مقارنة'],
        icon: BarChart3,
      },
      {
        id: 'letters-extremes',
        label: 'أعلى وأقل تكرار',
        aliases: ['القيم القصوى للحروف'],
        desc: 'اعرف أين يكثر كل حرف وأين يقلّ',
        researchBrief: 'يستخرج السور الأعلى والأدنى حضوراً لكل حرف مع رصد السور الخالية من الحرف ومقارنتها بالمتوسط العام.',
        keywords: ['قيم قصوى', 'أعلى', 'أدنى', 'غياب', 'حروف'],
        icon: Layers,
      },
      {
        id: 'letters-cumulative',
        label: 'تتبّع حرف',
        aliases: ['التوزيع التراكمي', 'التوزيع التراكمي للحروف'],
        desc: 'تتبّع مجموع تكرارات الحرف من سورة إلى أخرى',
        researchBrief: 'يتابع مسار التراكم العددي للحروف عبر ترتيب المصحف أو النزول لكشف نقاط الانعطاف وتوازن التدفق.',
        keywords: ['تراكمي', 'منحنى', 'تدفق', 'مسار', 'توزيع'],
        icon: TrendingUp,
      },
      {
        id: 'letters-diacritics',
        label: 'التشكيل',
        aliases: ['حركات التشكيل'],
        desc: 'أحصِ الحركات والتنوين والسكون والشدّات',
        researchBrief: 'يحلل طيف الحركات الإعرابية والتنوين والسكون والشدة في كل سورة ويقيس كثافة التشكيل عبر المقاطع.',
        keywords: ['تشكيل', 'حركات', 'فتحة', 'ضمة', 'كسرة', 'تنوين', 'شدة', 'سكون'],
        icon: BookOpen,
      },
      {
        id: 'letters-phonetics',
        label: 'مخارج الحروف',
        aliases: ['مخارج وأصوات الحروف'],
        desc: 'تعرّف على مخارج الحروف وصفاتها',
        researchBrief: 'استكشف الحروف على خريطة النطق، وقارن صفاتها بمتوسط القرآن وتتبّع أحكام التجويد في الآيات.',
        keywords: ['مخارج', 'أصوات', 'صفات', 'تجويد', 'رادار', 'صوتيات'],
        icon: Mic,
      },
    ],
  },
  {
    id: 'discover',
    number: '5',
    label: 'الاكتشاف',
    summary: 'فاجئني والبحث الحر وأطوال المقاطع',
    tone: 'rose',
    icon: Sparkles,
    items: [
      {
        id: 'relations',
        label: 'فاجئني',
        aliases: ['مختبر العلاقات والاكتشاف التلقائي', 'العلاقات والاكتشاف التلقائي'],
        desc: 'اكتشف علاقة جديدة وابحث عن أمثلة تشبهها',
        researchBrief: 'قارِن المواضع والأعداد وابحث عن الأنماط النادرة وافحصها في المصحفين.',
        keywords: ['علاقات', 'فاجئني', 'نظائر', 'الندرة', 'التلقائي', 'تطابق', 'الحادي عشر', '11'],
        icon: Sparkles,
      },
      {
        id: 'discovery',
        label: 'البحث الحر',
        aliases: ['مختبر الاكتشاف الحر', 'الاكتشاف الحر'],
        desc: 'اختبر فكرتك على السور وافحص الآيات المطابقة',
        researchBrief: 'اختبر علاقات المواضع والحروف والكلمات والفواصل في السور، وراجع الشواهد والفروق بين المصحفين.',
        keywords: ['اكتشاف', 'حر', 'فرضيات', 'شروط', 'تناظر', 'منتصف', 'علاقات', 'بحث'],
        icon: Telescope,
      },
      {
        id: 'passages',
        label: 'أطوال المقاطع',
        aliases: ['مختبر الحدود القصوى للمقاطع القرآنية', 'الحدود القصوى للمقاطع القرآنية', 'حدود المقاطع', 'أقصر مقطع', 'أطول مقطع'],
        desc: 'ابحث عن أقصر مقطع أو أطوله بشروطك',
        researchBrief: 'تتبّع المقاطع المتصلة التي تحقق شروطًا على الحروف أو الكلمات أو فواصل الآيات.',
        keywords: ['مقاطع', 'الحدود', 'أقصر', 'أطول', 'نافذة', 'تناوب', 'فواصل', 'تكرار', 'مقطعة', 'تتابع', 'تنوع'],
        icon: ScanLine,
      },
      {
        id: 'prime-positions',
        label: 'الأعداد الأولية',
        aliases: ['فهرس المواضع الأولية'],
        desc: 'استكشف المواضع التي ترتيبها عدد أولي',
        researchBrief: 'يفحص المواضع ذات الأعداد الأولية عبر مستويات السورة والآية والكلمة والحرف ويرصد أنماط التوزع العددي بينها.',
        keywords: ['أولية', 'أعداد أولية', 'مواضع', 'علاقات عددية'],
        icon: Hash,
      },
    ],
  },
  {
    id: 'standards',
    number: '6',
    label: 'الروايات والعدّ',
    summary: 'حفص وورش وقواعد العدّ وطريقة الحساب',
    tone: 'slate',
    icon: Scale,
    items: [
      {
        id: 'mushaf-direct',
        label: 'حفص وورش',
        aliases: ['مقارنة آيات المصحفين'],
        desc: 'اعرض روايتي حفص وورش جنبًا إلى جنب',
        researchBrief: 'يقابل بين المصحف الكوفي (حفص) والمدني (ورش) آية بآية مع إبراز مواضع الانزياح في العد واللفظ والرسم.',
        keywords: ['مصاحف', 'مقارنة', 'كوفي', 'مدني', 'حفص', 'ورش', 'آيات'],
        icon: Scale,
      },
      {
        id: 'mushaf-diff-table',
        label: 'فروق عدّ الآيات',
        aliases: ['جدول فوارق المصاحف'],
        desc: 'تتبّع الفروق في عدّ الآيات ومواضع نهاياتها',
        researchBrief: 'يحصر الفوارق البنيوية ورؤوس الآي بين العد الكوفي والعد المدني في جدول قابل للتصفية والانتقال المباشر.',
        keywords: ['فوارق', 'جدول', 'رؤوس الآي', 'عد', 'رواية'],
        icon: Table,
      },
      {
        id: 'statistical-standards',
        label: 'قواعد العدّ',
        aliases: ['مختبر المعايير الإحصائية', 'المعايير الإحصائية'],
        desc: 'حدّد طريقة عدّ الحروف والكلمات والبسملة',
        researchBrief: 'يتيح تخصيص القواعد المنهجية للعد القرآني (كاحتساب البسملة وألفات الوصل والرسم العثماني والإملائي) وتطبيقها حياً على جميع المختبرات.',
        keywords: ['معايير', 'إحصائية', 'منهجية', 'عد', 'بسملة', 'رسم', 'توحيد'],
        icon: SlidersHorizontal,
      },
      {
        id: 'methodology-reference',
        label: 'المرجع المنهجي',
        aliases: ['المرجع المنهجي — بصمة السور'],
        desc: 'تعرّف على طريقة حساب النتائج',
        researchBrief: 'يعرض المنهجية الرياضية واللغوية التي بُنيت عليها الحسابات ومقاييس التشابه والروايات المعتمدة في المنصة للتحقق والتوثيق البحثي.',
        keywords: ['مرجع', 'منهجي', 'توثيق', 'معادلات', 'أكاديمي'],
        icon: FileText,
      },
    ],
  },
];

export type HomeLabGroupDefinition = LabGroupDefinition;
export const ALL_HOME_GROUPS = LAB_GROUPS;

const toolsById = new Map(LAB_GROUPS.flatMap(group =>
  group.items.map(item => [item.id, { group, item }] as const)
));

export function findLabItemByTab(id: LabToolItem['id']) {
  return toolsById.get(id)!;
}

export function labName(id: LabToolItem['id']) {
  return findLabItemByTab(id).item.label;
}

export function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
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
  // A section number is a shortcut to the full section in its usual order.
  const byNumber = terms.length === 1 && /^[1-6]$/.test(terms[0].term);
  for (const group of ALL_HOME_GROUPS) {
    const exactSection = terms.some(({ term }) =>
      normalizeSearchText(group.label) === term || normalizeSearchText(group.number) === term
    );
    if (byNumber && !exactSection) continue;
    const groupMatched = matches(group.label);
    for (const item of group.items) {
      // Avoid returning every sibling just because a group summary lists this tool.
      const names = [item.label, ...(item.aliases ?? [])];
      const details = [item.desc, item.researchBrief, ...item.keywords].join(' ');
      if (exactSection || terms.some(({term}) => names.some(name => normalizeSearchText(name) === term))) results.push({ group, item, rank: 0 });
      else if (names.some(matches)) results.push({ group, item, rank: 1 });
      else if (groupMatched) results.push({ group, item, rank: 2 });
      else if (matches(details)) results.push({ group, item, rank: 3 });
    }
  }
  return results.sort((a, b) => a.rank - b.rank);
}
