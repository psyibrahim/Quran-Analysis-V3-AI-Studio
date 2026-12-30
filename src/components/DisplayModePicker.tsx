import { useRef, useState } from 'react';
import { ArrowLeft, Settings2, X, ZoomIn } from 'lucide-react';
import type { UiExperienceMode } from '../utils/uiExperienceMode';

const OPTIONS = [
  { mode: 'default', title: 'واجهة', description: 'اختر قسمًا من البطاقات الست ثم افتح أداة.', image: '/mode-interface.jpg', alt: 'المختبرات الستة في بطاقات مع البحث وزر قراءة المصحف' },
  { mode: 'classic-reader', title: 'شرائط', description: 'الأقسام الستة في الشريط الأول وأدوات كل قسم في الثاني.', image: '/mode-bars.jpg', alt: 'صفحة قراءة المصحف وفوقها شريطان للمختبرات والأدوات' },
] as const;

export function DisplayModePicker({ onChoose }: { onChoose: (mode: UiExperienceMode) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<typeof OPTIONS[number] | null>(null);
  return (
    <main dir="rtl" className="mode-picker launcher">
      <div className="mode-content">
        <div className="mode-brand font-heading">
          <svg viewBox="0 0 40 40" width="33" height="33" fill="none" stroke="currentColor" aria-hidden="true">
            {[0, 45].map(angle => <rect key={angle} x="7" y="7" width="26" height="26" rx="1" transform={`rotate(${angle} 20 20)`} />)}
            <path d="M20 9 23 17 31 20 23 23 20 31 17 23 9 20 17 17Z" fill="currentColor" />
          </svg>
          بصمة السور
        </div>
        <h1 className="font-heading font-bold font-cat-large-display-resp">اختر طريقة العرض</h1>
        <div className="mode-options">
          {OPTIONS.map(option => (
            <div className="mode-option" key={option.mode}>
              <button type="button" className="mode-picture" aria-label={`تكبير صورة ${option.title}`}
                aria-haspopup="dialog" onClick={() => {
                  setPreview(option);
                  dialog.current?.showModal();
                }}>
                <img src={option.image} alt={option.alt} width="1280" height="720" />
                <span className="text-xs"><ZoomIn size={16} /> تكبير</span>
              </button>
              <button type="button" className="mode-copy" data-ui-mode-option={option.mode} onClick={() => onChoose(option.mode)}>
                <strong className="font-cat-large-h2">{option.title}<ArrowLeft size={21} aria-hidden="true" /></strong>
                <span className="text-sm">{option.description}</span>
              </button>
            </div>
          ))}
        </div>
        <p className="mode-hint text-xs"><Settings2 size={17} aria-hidden="true" />يمكنك تغيير اختيارك لاحقًا من «المظهر».</p>
      </div>
      <dialog className="mode-dialog" ref={dialog} aria-label="معاينة طريقة العرض" onClose={() => setPreview(null)}>
        <div className="mode-dialog-actions">
          <button type="button" className="text-sm" onClick={() => dialog.current?.close()}><X size={18} /> إغلاق</button>
          {preview && <button type="button" className="open-reader text-sm" onClick={() => onChoose(preview.mode)}>
            اختيار «{preview.title}» <ArrowLeft size={18} />
          </button>}
        </div>
        {preview && <div className="mode-zoom"><img src={preview.image} alt={preview.alt} /></div>}
      </dialog>
    </main>
  );
}
