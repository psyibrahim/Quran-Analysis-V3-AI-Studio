export const kinds = {
  ayah: 'الآيات', window: 'مقاطع الكلمات', surah: 'السور', word: 'مواضع الألفاظ',
  letter: 'تكرار الحروف', gap: 'أطول غياب', cover: 'إكمال الحروف', pair: 'أزواج السور',
};
export type Kind = keyof typeof kinds;
export const labels = {
  s: 'رقم السورة', vs: 'عدد آيات السورة', sw: 'كلمات السورة', sl: 'حروف السورة',
  sc: 'الحروف المختلفة في السورة', sm: 'الحروف الغائبة عن السورة',
  ends: 'الفواصل الصوتية المختلفة', before: 'حروف النصف الأول', after: 'حروف النصف الثاني',
  vocab: 'الصيغ المختلفة في السورة', longest: 'كلمات أطول آية', shortest: 'كلمات أقصر آية',
  v: 'رقم الآية', back: 'رقم الآية من النهاية', aw: 'كلمات الآية', al: 'حروف الآية',
  ac: 'الحروف المختلفة في الآية', am: 'الحروف الغائبة عن الآية', au: 'الصيغ المختلفة في الآية',
  rhyme: 'تكرار الفاصلة في السورة', run: 'تتابع الفاصلة حتى الآية',
  i: 'موضع البداية في الآية', j: 'موضع النهاية في آيتها', tail: 'رقم آية النهاية',
  p: 'البداية من أول السورة', r: 'النهاية من آخر السورة',
  w: 'كلمات المقطع', l: 'حروف المقطع', k: 'الحروف المختلفة في المقطع', m: 'الحروف الغائبة عن المقطع',
  freq: 'تكرار اللفظ في السورة', rank: 'ترتيب الورود', between: 'الكلمات حتى التكرار التالي',
  reps: 'تكرار الحرف في السورة', first: 'موضع الحرف من البداية', last: 'آخر ورود من النهاية',
  common: 'حروف مشتركة بين الحدّين', same: 'تطابق كلمتي الحدّين',
  src: 'رقم السورة الناقصة', need: 'عدد حروفها الغائبة', srcV: 'آيات السورة الناقصة',
  srcW: 'كلمات السورة الناقصة', srcK: 'حروفها المختلفة', distance: 'فرق رقمي السورتين',
  s2: 'رقم السورة الثانية', vs2: 'آيات السورة الثانية', sw2: 'كلمات السورة الثانية',
  sl2: 'حروف السورة الثانية', sc2: 'حروف الثانية المختلفة', sm2: 'غائبات السورة الثانية',
  overlap: 'الحروف المشتركة', missing: 'الغائبة عن السورتين معًا',
};
export type Metric = keyof typeof labels;
const surah: Metric[] = ['s','vs','sw','sl','sc','sm','ends','vocab','before','after','longest','shortest'];
const ayah: Metric[] = ['v','back','aw','al','ac','am','au','rhyme','run'];
const segment: Metric[] = ['i','j','p','r','tail','w','l','k','m'];
export const fields: Record<Kind, Metric[]> = {
  surah, ayah: ['s', ...ayah,...surah.slice(1)],
  window: [...segment,...ayah,...surah],
  word: ['freq','rank','between','i','p','r','l','k',...ayah,...surah],
  letter: ['reps','first','last',...surah],
  gap: ['w','common','same',...segment.filter(f => f !== 'w'),'v',...surah],
  cover: ['src','need','srcV','srcW','srcK','distance',...segment,'v',...surah],
  pair: ['s','s2','vs','vs2','sw','sw2','sl','sl2','sc','sc2','sm','sm2','distance','overlap','missing'],
};
export const ops = {
  eq: 'يساوي', twice: 'يساوي ضعف', half: 'يساوي نصف', sum: 'يساوي مجموع',
  diff: 'يساوي الفرق المطلق بين', multiple: 'مضاعف موجب لـ', reverse: 'يساوي معكوس أرقام',
  gt: 'أكبر من', lt: 'أقل من', ne: 'لا يساوي',
};
export type Op = keyof typeof ops;
export type Operand = Metric | number;
export type Rule = { a: Metric; op: Op; b: Operand; c?: Operand };
export type Query = {
  kind: Kind; rules: Rule[]; width?: number; inside?: boolean; letter?: string; form?: string;
  chapter?: number; joined?: boolean;
};
// end is exclusive, word coordinates are zero-based. Metrics shown to the user are one-based.
export type Row = { start: number; end: number; s: number; code?: number } & Partial<Record<Metric, number>>;
export type Finding = { q: Query; hits: number; total: number; first: Row };
export const eq = (a: Metric,b: Operand): Rule => ({a,op:'eq',b});
export const triple = (a: Metric,b: Metric,c: Metric) => [eq(a,b),eq(b,c)];
export const presets: Record<Kind, Query> = {
  ayah: {kind:'ayah',rules:triple('s','back','ac')},
  surah: {kind:'surah',rules:[eq('before','after')]},
  window: {kind:'window',width:4,rules:triple('s','i','k')},
  word: {kind:'word',rules:[eq('p','s')]},
  letter: {kind:'letter',rules:[eq('reps','vs')]},
  gap: {kind:'gap',rules:[eq('w','vs')]},
  cover: {kind:'cover',rules:[eq('srcK','k')]},
  pair: {kind:'pair',rules:[eq('missing',0),{a:'sm',op:'gt',b:0},{a:'sm2',op:'gt',b:0}]},
};
export const isBinary = (op: Op) => op === 'sum' || op === 'diff';
export function label(m: Operand, split = false) {
  const str = typeof m === 'number' ? String(m) : labels[m];
  return split ? str.replace('كلمات','وحدات').replace('كلمتي','وحدتي') : str;
}
export function describe(q: Query, split = false) {
  const name = (x: Operand) => label(x, split);
  if (!q.rules.length) return kinds[q.kind];
  const equal = new Set<Operand>([q.rules[0].a]);
  const chain = q.rules.every(r=>{
    if (r.op!=='eq' || (!equal.has(r.a) && !equal.has(r.b))) return false;
    equal.add(r.a);equal.add(r.b);
    return true;
  });
  if (chain && equal.size>1) return [...equal].map(name).join(' = ');
  return q.rules.map(({a,op,b,c}) => name(a)+' '+ops[op]+' '+name(b)+(isBinary(op) ? ' و'+name(c) : '')).join('، و');
}
export function validQuery(q: Query) {
  if (!q || !Object.hasOwn(fields,q.kind) || !Array.isArray(q.rules)) return false;
  const ok = (x: Operand) => typeof x === 'number' ? Number.isSafeInteger(x) && x >= 0 : fields[q.kind].includes(x);
  return (q.kind !== 'window' || Number.isInteger(q.width) && q.width > 0)
    && q.rules.every(r => r && fields[q.kind].includes(r.a) && Object.hasOwn(ops,r.op)
      && ok(r.b) && (!isBinary(r.op) || ok(r.c)));
}
export function matches(a: number, op: Op, b: number, c?: number) {
  switch(op) {
    case 'eq': return a === b;
    case 'twice': return a === 2*b;
    case 'half': return 2*a === b;
    case 'sum': return a === b+c;
    case 'diff': return a === Math.abs(b-c);
    case 'multiple': return a > 0 && b > 0 && a % b === 0;
    case 'reverse': {
      let reversed = 0;
      do { reversed = reversed * 10 + b % 10; b = Math.floor(b/10); } while (b > 0);
      return a === reversed;
    }
    case 'gt': return a > b;
    case 'lt': return a < b;
    case 'ne': return a !== b;
  }
}
export const value = (row: Row, x: Operand) => typeof x === 'number' ? x : row[x];
export const operands = (r: Rule) => isBinary(r.op) ? [r.a, r.b, r.c] : [r.a, r.b];
export function check(row: Row, rule: Rule) {
  const {a,op,b,c} = rule;
  return matches(row[a],op,value(row,b),value(row,c));
}
export function condition(rules: Rule[]) {
  const keys = [...new Set(rules.flatMap(operands).filter((x): x is Metric => typeof x === 'string'))];
  // A missing next word, boundary, or first occurrence is not a numerical zero.
  return (row: Row) => {
    for (const key of keys) if (row[key] == null) return null;
    for (const rule of rules) if (!check(row,rule)) return false;
    return true;
  };
}
