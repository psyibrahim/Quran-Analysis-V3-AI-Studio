import { isPrime } from '../../utils/primeNumbers';
import type { DiscoveryRow } from './discoveryIndex';

export const metrics = {
  gap: 'فرق الحروف بين نصفي الكلمات', absent: 'عدد الحروف الغائبة',
  letter: 'تكرار حرف', form: 'تكرار لفظ', position: 'موضع لفظ من البداية',
  reverse: 'موضع لفظ من النهاية', endings: 'عدد الفواصل الصوتية المختلفة',
  repeated: 'عدد الصيغ المتكررة', unique: 'عدد الصيغ المختلفة',
  words: 'عدد الكلمات', chars: 'عدد الحروف', verses: 'عدد الآيات', number: 'رقم السورة',
  longest: 'كلمات أطول آية', shortest: 'كلمات أقصر آية',
};
export const operators = {
  eq: 'يساوي', ne: 'لا يساوي', lt: 'أقل من', gt: 'أكثر من',
  lte: 'لا يتجاوز', gte: 'على الأقل', multiple: 'مضاعف للعدد',
  prime: 'عدد أولي', even: 'عدد زوجي', odd: 'عدد فردي', square: 'مربع كامل',
};
export type Metric = keyof typeof metrics;
export type Operator = keyof typeof operators;
export type Rule = {
  field: Metric;
  op: Operator;
  term: string;
  value: string;
  compare?: Metric;
};
export interface Query {
  rules: Rule[];
  join: 'all' | 'any';
  scope: 'all' | 'meccan' | 'medinan';
}
export interface Example {
  label: string;
  title: string;
  focus?: number;
  rules: Rule[];
}
export const rule = (field: Metric, op: Operator = 'eq', value = '0', term = ''): Rule => ({ field, op, value, term });

export const examples: Example[] = [
  { label: 'منتصف السورة', title: 'أين يلتقي منتصف الكلمات بمنتصف الحروف؟', focus: 97, rules: [rule('gap')] },
  { label: 'الحرف الغائب', title: 'أيّ السور تخلو من حرف الميم؟', rules: [rule('letter', 'eq', '0', 'م')] },
  { label: 'الأعداد الأولية', title: 'أيّ سورة رقمها وأعداد آياتها وكلماتها وحروفها أولية؟',
    rules: [rule('number', 'prime'), rule('verses', 'prime'), rule('words', 'prime'), rule('chars', 'prime')] },
  { label: 'الحروف والفواصل', title: 'أيّ السور تجمع كل الحروف وتنتهي آياتها بنمط صوتي واحد؟',
    rules: [rule('absent'), rule('endings', 'eq', '1')] },
  { label: 'بلا تكرار', title: 'أين تظهر كل صيغة مرة واحدة فقط؟', rules: [rule('repeated')] },
  { label: 'موضع كلمة', title: 'في أيّ سورة تقع «هي» في الموضع السابع والعشرين؟',
    rules: [rule('position', 'eq', '27', 'هي')] },
];

export const isWordField = (field: Metric) => field === 'form' || field === 'position' || field === 'reverse';
export const needsValue = (op: Operator) => !['prime', 'even', 'odd', 'square'].includes(op);
export const comparable: Metric[] = (Object.keys(metrics) as Metric[]).filter(f => f !== 'letter' && !isWordField(f));
export const digits = (text: string) => text.replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15));

export function metricLabel(field: Metric, split: boolean) {
  return split ? metrics[field].replace('الكلمات', 'الوحدات').replace('كلمات', 'وحدات') : metrics[field];
}
export function describe(r: Rule, split: boolean) {
  const name = metricLabel(r.field, split);
  const term = r.field === 'letter' || isWordField(r.field) ? ' «' + r.term + '»' : '';
  const rhs = !needsValue(r.op) ? '' : ' ' + (r.compare ? metricLabel(r.compare, split) : r.value);
  return name + term + ' ' + operators[r.op] + rhs;
}
type Normalize = (value: string) => string;
export function issue(r: Rule, alphabet: string[], normalize: Normalize) {
  if (isWordField(r.field) && (!normalize(r.term) || /\s/.test(r.term.trim()))) return 'اكتب لفظًا واحدًا مع لواصقه';
  if (r.field === 'letter' && !alphabet.includes(r.term)) return 'اختر حرفًا ضمن المعيار الحالي';
  if (needsValue(r.op) && !r.compare) {
    if (!/^\d+$/.test(r.value) || !Number.isSafeInteger(Number(r.value))) return 'أدخل عددًا صحيحًا غير سالب';
    if (r.op === 'multiple' && Number(r.value) === 0) return 'اختر عددًا أكبر من صفر';
  }
  return '';
}
function read(row: DiscoveryRow, field: Metric, term = ''): number {
  switch (field) {
    case 'gap': return Math.abs(row.center.before - row.center.after);
    case 'absent': return row.absent.length;
    case 'letter': return row.letterCounts[term] ?? 0;
    case 'form': return row.forms.get(term)?.length ?? 0;
    case 'endings': return row.endings.length;
    case 'position': case 'reverse': throw new Error('Position requires an occurrence');
    default: return row[field];
  }
}
export function testNumber(x: number, op: Operator, y: number) {
  switch (op) {
    case 'eq': return x === y;
    case 'ne': return x !== y;
    case 'lt': return x < y;
    case 'gt': return x > y;
    case 'lte': return x <= y;
    case 'gte': return x >= y;
    case 'multiple': return y > 0 && x % y === 0;
    case 'prime': return isPrime(x);
    case 'odd': return x % 2 === 1;
    case 'even': return x % 2 === 0;
    case 'square': return Number.isInteger(Math.sqrt(x));
  }
}
export interface Check {
  passed: boolean;
  actual: number | undefined;
  target: number;
  word?: number;
}
export function evaluate(row: DiscoveryRow, q: Query, normalize: Normalize) {
  const checks = q.rules.map((r): Check => {
    const term = isWordField(r.field) ? normalize(r.term.trim()) : r.term;
    const target = r.compare ? read(row, r.compare) : Number(r.value);
    if (r.field === 'position' || r.field === 'reverse') {
      const positions = row.forms.get(term) ?? [];
      const location = (n: number) => r.field === 'reverse' ? row.words - n + 1 : n;
      const hit = positions.find(n => testNumber(location(n), r.op, target));
      const word = hit ?? positions[0];
      return { passed: hit !== undefined, actual: word && location(word), target, word };
    }
    const actual = read(row, r.field, term);
    return { passed: testNumber(actual, r.op, target), actual, target,
      word: r.field === 'form' ? row.forms.get(term)?.[0] : undefined };
  });
  const passed = checks.filter(c => c.passed).length;
  return { row, checks, passed, matches: q.join === 'all' ? passed === checks.length : passed > 0 };
}
export type Result = ReturnType<typeof evaluate>;
export function inScope(row: DiscoveryRow, scope: Query['scope']) {
  return scope === 'all' || row.meccan === (scope === 'meccan');
}
export function isQuery(q: unknown): q is Query {
  const query = q as Query;
  return !!query && ['all', 'any'].includes(query.join) && ['all', 'meccan', 'medinan'].includes(query.scope)
    && Array.isArray(query.rules) && query.rules.length > 0 && query.rules.every(r =>
      r && Object.hasOwn(metrics, r.field) && Object.hasOwn(operators, r.op)
      && typeof r.value === 'string' && typeof r.term === 'string'
      && (r.compare === undefined || comparable.includes(r.compare)));
}
