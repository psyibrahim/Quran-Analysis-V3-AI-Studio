import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildLayeredHighlightSpans, type HighlightSpanInput } from '../../search/highlightSpans';
import {
  computeFallbackClientRects, areHighlightRectsEqual, subscribeHighlightLayoutChange,
  type FallbackHighlightRect,
} from '../../search/cssHighlightRegistry';

const empty: HighlightSpanInput[] = [];

// Use the reader's ranges and layout coordinator. Keep one uninterrupted text node.
export function Verse({ text, spans = empty }: { text: string; spans?: HighlightSpanInput[] }) {
  const host = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [rects, setRects] = useState<FallbackHighlightRect[]>([]);
  const ranges = useMemo(() => buildLayeredHighlightSpans(text, spans), [text, spans]);
  useLayoutEffect(() => {
    const node = host.current!;
    const origin = probe.current!;
    if (!ranges.length) {
      setRects([]);
      return;
    }
    const measure = () => {
      const next = computeFallbackClientRects(node, origin, ranges, () => 'var(--p2-match)');
      setRects(prev => areHighlightRectsEqual(prev, next) ? prev : next);
    };
    measure();
    return subscribeHighlightLayoutChange([node, node.parentElement], [node.parentElement], measure);
  }, [ranges]);

  return (
    <p className="p2-script" data-match-spans={ranges.length
      ? ranges.map(s => `${s.start}-${s.end}:${s.termIndex ?? 0}`).join(',') : undefined}>
      <span aria-hidden="true" ref={probe} className="p2-probe" />
      {rects.map(({ start, end, termIndex, left, top, width, height }, i) => (
        <span key={i} className="p2-mark" aria-hidden="true" data-match-start={start}
          data-match-end={end} data-term-index={termIndex} style={{ left, top, width, height }} />
      ))}
      <span ref={host}>{text}</span>
    </p>
  );
}
