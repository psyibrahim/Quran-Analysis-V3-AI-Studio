import { Plus, X } from 'lucide-react';
import { comparable, digits, isWordField, metricLabel, metrics, needsValue, operators, rule, type Metric, type Operator, type Query, type Rule } from './queries';

interface Props {
  value: Query;
  change: (value: Query) => void;
  alphabet: string[];
  split: boolean;
}

export function RuleEditor({ value, change, alphabet, split }: Props) {
  function update(index: number, changes: Partial<Rule>) {
    change({ ...value, rules: value.rules.map((r, i) => i === index ? { ...r, ...changes } : r) });
  }
  const fields = Object.keys(metrics) as Metric[];
  return <div className="fd-editor">
    <div className="fd-line">
      <strong>أظهر السور التي تحقق</strong>
      <div className="fd-segments">
        <button aria-pressed={value.join === 'all'} onClick={() => change({ ...value, join: 'all' })}>كل الشروط</button>
        <button aria-pressed={value.join === 'any'} onClick={() => change({ ...value, join: 'any' })}>أيّ شرط</button>
      </div>
    </div>
    {value.rules.map((r, i) => <div className="fd-rule" key={i}>
      <span className="fd-n">{i + 1}</span>
      <select className="fd-field" aria-label={'المؤشر ' + (i + 1)} value={r.field} onChange={e => {
        const field = e.target.value as Metric;
        update(i, { ...rule(field, 'eq', field === 'position' || field === 'reverse' ? '1' : '0',
          field === 'letter' ? alphabet[0] : isWordField(field) && isWordField(r.field) ? r.term : ''), compare: undefined });
      }}>
        {fields.map(key => <option key={key} value={key}>{metricLabel(key, split)}</option>)}
      </select>
      {r.field === 'letter' &&
        <select aria-label={'الحرف ' + (i + 1)} value={r.term} onChange={e => update(i, { term: e.target.value })}>
          {!alphabet.includes(r.term) && <option value={r.term} disabled>اختر حرفًا</option>}
          {alphabet.map(letter => <option key={letter}>{letter}</option>)}
        </select>}
      {isWordField(r.field) && <input className="fd-term" aria-label={'اللفظ ' + (i + 1)} placeholder="اكتب كلمة" value={r.term}
        onChange={e => update(i, { term: e.target.value })} />}
      <select aria-label={'العلاقة ' + (i + 1)} value={r.op}
        onChange={e => update(i, { op: e.target.value as Operator, compare: undefined })}>
        {Object.entries(operators).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      {needsValue(r.op) && <>
        <select aria-label={'قارِن مع ' + (i + 1)} value={r.compare ?? ''}
          onChange={e => update(i, { compare: e.target.value ? e.target.value as Metric : undefined })}>
          <option value="">قيمة</option>
          {comparable.map(key => <option value={key} key={key}>{metricLabel(key, split)}</option>)}
        </select>
        {!r.compare && <input className="fd-value" inputMode="numeric" aria-label={'القيمة ' + (i + 1)}
          value={r.value} onChange={e => update(i, { value: digits(e.target.value.trim()) })} />}
      </>}
      {value.rules.length > 1 && <button className="fd-icon" title="حذف الشرط" aria-label={'حذف الشرط ' + (i + 1)}
        onClick={() => change({ ...value, rules: value.rules.filter((_, k) => i !== k) })}><X size={17}/></button>}
    </div>)}
    <div className="fd-line">
      <button className="fd-action" onClick={() => change({ ...value, rules: [...value.rules, rule('words', 'lte', '100')] })}>
        <Plus size={17}/> إضافة شرط
      </button>
      <small>تتحدّث النتائج فور تغيير الشروط</small>
    </div>
    {value.rules.some(r => isWordField(r.field)) && <p className="fd-hint">
      نطابق اللفظ كاملًا وفق البحث الإملائي مع توحيد ى وي. يكفي ورود واحد في الموضع المطلوب، ويبدأ العدّ من 1 داخل السورة.
    </p>}
  </div>;
}
