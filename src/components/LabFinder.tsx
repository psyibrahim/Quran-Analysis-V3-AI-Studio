import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { LAB_GROUPS, searchHomeTools, type LabToolItem } from '../data/labCatalog';
import { preloadOnIntent } from '../labLoaders';
import { LabBadge } from './LabBadge';
import { DropdownMenu } from './overlay/DropdownMenu';

interface LabFinderProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (id: LabToolItem['id']) => void;
}

function FinderList({ onSelect }: Pick<LabFinderProps, 'onSelect'>) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => query.trim()
    ? searchHomeTools(query)
    : LAB_GROUPS.flatMap(group => group.items.map(item => ({ group, item }))), [query]);
  return (
    <div className="launcher">
      <div className="sticky top-0 bg-[var(--color-card)] p-2">
        <label className="home-search">
          <Search size={16} />
          <input type="search" tabIndex={0} value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && results.length && !e.nativeEvent.isComposing) onSelect(results[0].item.id);
              if (e.key === 'Home' || e.key === 'End') e.stopPropagation();
            }}
            placeholder="اسم الأداة أو رقم القسم" aria-label="ابحث عن مختبر أو أداة" className="text-sm" />
        </label>
      </div>
      {!results.length && <p role="status" className="p-3 text-sm">لا توجد أدوات مطابقة</p>}
      {results.map(({ group, item }) => (
        <button type="button" key={item.id} className="tool-row text-xs" {...preloadOnIntent(item.id)}
          onClick={() => onSelect(item.id)} title={item.desc}>
          <strong className="flex-1">{item.label}</strong>
          <span className="result-section"><LabBadge group={group} />{group.label}</span>
        </button>
      ))}
    </div>
  );
}

export function LabFinder({ open, onToggle, onClose, onSelect }: LabFinderProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={trigger} type="button" title="البحث في جميع الأدوات" aria-label="البحث في جميع الأدوات"
        aria-haspopup="menu" aria-expanded={open} onClick={onToggle}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 cursor-pointer rounded-lg px-2.5 min-h-9 text-xs font-semibold bg-[#1A5C5C] text-white">
        <Search size={16} /><span className="hidden sm:inline">بحث</span>
      </button>
      {open && (
        <DropdownMenu id="lab-search" isOpen triggerRef={trigger} onClose={onClose}
          width={390} placement="bottom-end" ariaLabel="البحث في جميع الأدوات">
          <FinderList onSelect={onSelect} />
        </DropdownMenu>
      )}
    </>
  );
}
