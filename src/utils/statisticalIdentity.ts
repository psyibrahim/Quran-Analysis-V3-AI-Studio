import type { QuranSurahCorpus, SurahData, LetterStatsData } from '../types';

// Non-security content fingerprint for in-process memoization. The audit uses SHA-256.
// Separate accumulators over UTF-16 and the length avoid short concatenation keys.
export function contentId(value: unknown): string {
  const text = JSON.stringify(value) ?? 'undefined';
  let a = 0x811c9dc5, b = 5381;
  for (let i=0; i<text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) ^ c;
  }
  return [text.length, a>>>0, b>>>0].join('.');
}

export const algorithm = 'counts-v2';
// Reuse serialization only after comparing every ordered scalar, even for in-place edits.
function snapshot(corpus: QuranSurahCorpus[]) {
  return corpus.map(s => [s.number, s.ayahs.map(a =>
    [a.numberInSurah, a.numberInQuran, a.textUthmani, a.textSimple] as const)] as const);
}
const corpusIds = new WeakMap<QuranSurahCorpus[], { rows: ReturnType<typeof snapshot>, id: string }>();
function corpusId(corpus: QuranSurahCorpus[]) {
  const prev = corpusIds.get(corpus);
  if (prev && corpus.length === prev.rows.length && corpus.every((s, i) => {
    const [number, verses] = prev.rows[i];
    return s.number === number && s.ayahs.length === verses.length && s.ayahs.every((a, j) => {
      const [local, global, uthmani, simple] = verses[j];
      return local === a.numberInSurah && global === a.numberInQuran &&
        uthmani === a.textUthmani && simple === a.textSimple;
    });
  })) return prev.id;
  const rows = snapshot(corpus);
  const id = contentId(rows);
  corpusIds.set(corpus, { rows, id });
  return id;
}

export function baselineIdentity(corpus: QuranSurahCorpus[], surahs: SurahData[], letters: LetterStatsData) {
  // Ignore only display annotations: the project tags rows with mushaf and masks disputed juz.
  return contentId([algorithm,
    corpusId(corpus),
    surahs.map(({mushaf,...row})=>row), letters]);
}

export function remember<T>(cache: Map<string,T>, key:string, value:T, max=12) {
  if (cache.size>=max && !cache.has(key)) cache.delete(cache.keys().next().value!);
  cache.set(key,value);
}
