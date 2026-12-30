/**
 * Verse-local comparison only. These keys never enter search or letter counts.
 * Track UTF-16 starts so a source boundary can be projected back onto the
 * original vocalized word without separating a letter from its marks.
 */
interface Unit { text: string; start: number; end: number; starts: number[] }
export interface SourceSpan {
  row: number; // zero-based source row in canonical verse order
  first: number; last: number; // inclusive written word IDs
  from: number; to: number; // offsets within first and last, exclusive end
}

function comparisonLine(tokens: readonly string[], ref: string) {
  let text = '';
  const units: Unit[] = [];
  for (const token of tokens) {
    const start = text.length;
    const starts: number[] = [];
    for (let i = 0; i < token.length; i++) {
      const ch = token[i];
      if (ch === 'أ' && token[i+1] === '\u0653') {
        // One written seat expands to two comparison letters. A source
        // boundary between them is invalid and must never split the glyph.
        starts.push(i, i);
        text += 'ءا';
      } else if (ch === 'ي' && /^ِ?\u0655/.test(token.slice(i+1))) {
        starts.push(i);
        text += 'ئ';
      } else if (ch === 'و' && token.startsWith('ِ\u0655',i+1)) {
        starts.push(i);
        text += 'ؤ';
      } else if (ref === '2:72' && ch === '\u0654' && token.endsWith('رَْٰٔتُمْ')) {
        starts.push(i);
        text += 'ء';
      } else if ((ref === '12:39' || ref === '12:41') && token === 'يَٰصَىٰحِبَىِ' && i === token.indexOf('ى')) {
        // Extra carrier in the local spelling of يَٰصَىٰحِبَىِ.
        continue;
      } else if (/[ء-غف-يٱ]/.test(ch)) {
        starts.push(i);
        text += ch === 'ٱ' ? 'ا' : ch === 'ى' ? 'ي' : ch;
      }
    }
    if (!starts.length) throw Error('Empty comparison word at ' + ref);
    units.push({ text: token, start, end: text.length, starts });
  }
  return { text, units };
}

function offset(unit: Unit, pos: number, ref: string): number {
  if (pos === unit.start) return 0;
  if (pos === unit.end) return unit.text.length;
  const i = pos-unit.start;
  if (unit.starts[i] === unit.starts[i-1] || unit.starts[i] === undefined) {
    throw Error('Cannot split a glyph at ' + ref);
  }
  return unit.starts[i];
}

/** Each source row has exactly one span, even when it touches two words. */
export function alignVerse(ref: string, written: readonly string[], source: readonly string[]): SourceSpan[] {
  const local = comparisonLine(written, ref);
  const other = comparisonLine(source, ref);
  if (!local.text || local.text !== other.text) throw Error('Text mismatch at ' + ref);
  let first = 0;
  return other.units.map(({start, end}, row) => {
    while (local.units[first].end <= start) first++;
    let last = first;
    while (local.units[last].end < end) last++;
    const from = offset(local.units[first], start, ref);
    const to = offset(local.units[last], end, ref);
    return {row, first, last, from, to};
  });
}

export function isDirect(span: SourceSpan, word: string) {
  return span.first === span.last && span.from === 0 && span.to === word.length;
}
