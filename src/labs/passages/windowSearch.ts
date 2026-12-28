import { fromVerse, toLetter, type Ending, type PassageIndex, type Unit } from './passageIndex';

export const modes = {
  all: 'جميع الحروف', absent: 'غياب حرف', unique: 'بلا تكرار', initials: 'الحروف المقطّعة',
  diversity: 'التنوع الحرفي', same: 'نهاية واحدة', alternate: 'تناوب فاصلتين',
};
export type Mode = keyof typeof modes;
export interface WindowQuery {
  mode: Mode;
  unit: Unit;
  scope: 'separate' | 'joined' | number;
  width: number;
  excluded: string;
  ending: Ending;
  custom?: string[];
}
export const defaults: WindowQuery = {
  mode: 'all', unit: 'word', scope: 'separate', width: 10, excluded: 'م', ending: 'written',
};
export const isShortest = (mode: Mode) => mode === 'all' || mode === 'initials';
export const usesEndings = (mode: Mode) => mode === 'same' || mode === 'alternate';
export const unitOf = (q: WindowQuery): Unit => usesEndings(q.mode) ? 'verse'
  : q.mode === 'unique' || q.mode === 'diversity' ? 'word' : q.unit;
export function targets(index: PassageIndex, q: WindowQuery) {
  if (q.mode === 'initials') return index.initials;
  if (q.mode === 'absent') return [index.alphabet.indexOf(q.excluded)].filter(n => n >= 0);
  return index.alphabet.map((_, i) => i).filter(i => q.mode !== 'all' || !q.custom || q.custom.includes(index.alphabet[i]));
}

export interface RecordGroup {
  chapter: number | null;
  low: number;
  high: number;
  score: number;
  length: number;
  starts: number[];
}

// One linear scan per scope. Keep ALL tied positions, even overlapping ones.
// All coordinates are zero-based, with an exclusive right boundary.
function scan(index: PassageIndex, q: WindowQuery, target: number[], chapter: number | null, low: number, high: number) {
  const best: RecordGroup = { chapter, low, high, score: 0, length: 0, starts: [] };
  const shortest = isShortest(q.mode);
  function offer(start: number, end: number, score = end - start) {
    if (start >= end) return;
    if (!best.starts.length || (shortest ? score < best.score : score > best.score)) {
      best.score = score;
      best.length = end - start;
      best.starts.length = 0;
    }
    if (score === best.score) best.starts.push(start);
  }

  let left = low;
  if (q.mode === 'unique') {
    const last = new Map<string, number>();
    for (let i = low; i < high; i++) {
      const form = index.forms[i];
      left = Math.max(left, (last.get(form) ?? low - 1) + 1);
      last.set(form, i);
      offer(left, i + 1);
    }
  } else if (usesEndings(q.mode)) {
    let prev = '', prev2 = '';
    for (let i = low; i < high; i++) {
      const key = index.verses[i][q.ending];
      if (!key) left = i + 1;
      else if (q.mode === 'same') {
        if (key !== prev) left = i;
        if (i - left + 1 >= 2) offer(left, i + 1);
      } else {
        if (!prev || key === prev) left = i;
        else if (key !== prev2) left = i - 1;
        // Require two full cycles. An odd final extension is still alternating.
        if (i - left + 1 >= 4) offer(left, i + 1);
      }
      prev2 = prev;
      prev = key;
    }
  } else if (target.length) {
    const unit = unitOf(q);
    const wanted = new Uint8Array(index.alphabet.length);
    target.forEach(id => { wanted[id] = 1; });
    const counts = new Int32Array(index.alphabet.length);
    let kinds = 0;
    function adjust(i: number, delta: 1 | -1) {
      const stop = toLetter(index, unit, i + 1);
      for (let j = toLetter(index, unit, i); j < stop; j++) {
        const id = index.letters[j];
        if (!wanted[id]) continue;
        if (!counts[id]) kinds++;
        counts[id] += delta;
        if (!counts[id]) kinds--;
      }
    }
    for (let right = low; right < high; right++) {
      adjust(right, 1);
      if (shortest) {
        while (kinds === target.length && left <= right) {
          offer(left, right + 1);
          adjust(left++, -1);
        }
      } else if (q.mode === 'absent') {
        while (kinds) adjust(left++, -1);
        offer(left, right + 1);
      } else {
        if (right - left + 1 > q.width) adjust(left++, -1);
        if (right - left + 1 === q.width) offer(left, right + 1, kinds);
      }
    }
  }
  return best;
}

export function searchWindows(index: PassageIndex, q: WindowQuery) {
  const unit = unitOf(q);
  if (q.mode === 'diversity' && (!Number.isSafeInteger(q.width) || q.width < 1)) return [];
  const target = targets(index, q);
  const intervals = q.scope === 'joined' ? [{ number: null, start: 0, end: index.verses.length }]
    : index.chapters.filter(c => q.scope === 'separate' || c.number === q.scope);
  return intervals.map(c => scan(index, q, target, c.number,
    fromVerse(index, unit, c.start), fromVerse(index, unit, c.end)))
    .filter(r => r.starts.length)
    .sort((a, b) => isShortest(q.mode) ? a.score - b.score : b.score - a.score);
}

// Independently measure the displayed window, including manual shifts away
// from the winning position. Never label a shifted window as a record by default.
export function inspectWindow(index: PassageIndex, q: WindowQuery, start: number, end: number) {
  const unit = unitOf(q);
  const from = toLetter(index, unit, start), to = toLetter(index, unit, end);
  const counts = new Uint32Array(index.alphabet.length);
  for (let i = from; i < to; i++) counts[index.letters[i]]++;
  const target = targets(index, q);
  const missing = target.filter(id => !counts[id]);
  const diversity = counts.filter(n => n > 0).length;
  const endings = usesEndings(q.mode) ? index.verses.slice(start, end).map(v => v[q.ending]) : [];
  const repeated = new Set<string>();
  const seen = new Set<string>();
  if (q.mode === 'unique') {
    for (let i = start; i < end; i++) {
      if (seen.has(index.forms[i])) repeated.add(index.forms[i]);
      seen.add(index.forms[i]);
    }
  }
  let valid: boolean;
  switch (q.mode) {
    case 'all': case 'initials': valid = target.length > 0 && !missing.length; break;
    case 'absent': valid = target.length === 1 && !counts[target[0]]; break;
    case 'unique': valid = !repeated.size; break;
    case 'diversity': valid = end - start === q.width; break;
    case 'same': valid = endings.length >= 2 && endings.every(x => x && x === endings[0]); break;
    case 'alternate': valid = endings.length >= 4 && endings[0] !== endings[1]
      && endings.every((x, i) => x && x === endings[i % 2]); break;
  }
  function lostAfterRemoving(unitIndex: number) {
    const remaining = counts.slice();
    const stop = toLetter(index, unit, unitIndex + 1);
    for (let i = toLetter(index, unit, unitIndex); i < stop; i++) remaining[index.letters[i]]--;
    return target.filter(id => counts[id] && !remaining[id]).map(id => index.alphabet[id]);
  }
  return { valid, from, to, counts, diversity, missing, target, endings, repeated: [...repeated], unique: seen.size,
    loseFirst: lostAfterRemoving(start), loseLast: lostAfterRemoving(end - 1) };
}
