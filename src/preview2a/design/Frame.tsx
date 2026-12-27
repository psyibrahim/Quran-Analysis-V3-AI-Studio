import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

export function Original({ children }: { children: ReactNode }) {
  return (
    <a href="/" target="_blank" rel="noopener noreferrer" title="يفتح في علامة تبويب جديدة">
      {children}<ExternalLink size={15} aria-hidden="true" />
    </a>
  );
}

export function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="p2-top">
        <div className="p2-column p2-row p2-between">
          <div className="p2-row">
            <strong className="p2-brand">بصمة السور</strong>
            <span className="p2-version p2-meta">معاينة <bdi>2A</bdi></span>
          </div>
          <div className="p2-meta"><Original>الواجهة الحالية</Original></div>
        </div>
      </header>
      <main className="p2-column p2-content">{children}</main>
    </>
  );
}
