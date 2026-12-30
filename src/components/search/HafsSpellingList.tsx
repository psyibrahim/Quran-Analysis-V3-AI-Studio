import React, { useMemo, useState } from 'react';
import { listHafsSpellings } from '../../search/spellingDictionary';

// For filtering this list only. The corpus search uses the full orthographic rules.
const filterText = (value: string) => value.replace(/[\p{Mark}ـ]/gu, '').replace(/[ٱأإآ]/g, 'ا');

function Witnesses() {
  const entries = useMemo(listHafsSpellings, []);
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const term = filterText(query.trim());
  const visible = entries.filter(e => (!group || group === e.group) &&
    (!term || filterText([e.raw, e.spelling, e.name, e.ref].join(' ')).includes(term)));

  return (
    <div className="space-y-2 pt-2">
      <p className="text-[11px] leading-relaxed text-[var(--ortho-text-secondary)]">
        تعرض القائمة رسم الكلمة في حفص وكتابتها للبحث. يظلّ عدّ الحروف من نص المصحف.
      </p>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          aria-label="البحث في قاموس حفص" placeholder="الكلمة أو السورة"
          className="min-w-0 w-32 grow rounded-md border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] px-2 py-1.5" />
        <select value={group} onChange={e => setGroup(e.target.value)} aria-label="مجموعة المراجعة"
          className="rounded-md border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] px-1 py-1.5">
          <option value="">المجموعتان</option>
          <option value="green">الخضراء</option>
          <option value="yellow">الصفراء</option>
        </select>
      </div>
      <div role="status" className="text-[11px] text-[var(--ortho-text-secondary)]">
        {visible.length ? 'المواضع المعروضة ' + visible.length + ' من ' + entries.length : 'لا توجد مقابلة مطابقة'}
      </div>
      <ul key={group + term} className="max-h-52 overflow-y-auto overscroll-contain divide-y divide-[var(--ortho-border-subtle)]">
        {visible.map(e => (
          <li key={e.ref} className="py-1.5">
            <div className="flex flex-wrap gap-x-2 items-baseline">
              <span className="font-quran text-lg leading-loose">{e.raw}</span>
              <span className="text-sm font-bold"><span aria-hidden="true">← </span>{e.spelling}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--ortho-text-secondary)]">
              <span>{e.name}</span><span>الآية {e.ayah}</span><span>الكلمة {e.word}</span>
              <span className="inline-flex items-center gap-1">
                <span className={'size-1.5 rounded-full ' + (e.group === 'green' ? 'bg-emerald-500' : 'bg-amber-500')} />
                {e.group === 'green' ? 'الخضراء' : 'الصفراء'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HafsSpellingList() {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={e => setOpen(e.currentTarget.open)} className="border-t border-[var(--color-border)] py-2">
      <summary className="cursor-pointer text-xs font-bold text-[var(--color-primary)]">قاموس المقابلات الإملائية لحفص</summary>
      {open && <Witnesses />}
    </details>
  );
}
