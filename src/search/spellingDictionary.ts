import hafs from '../data/quranCorpus.json';
import rows from './hafsSpellings.json';

// One immutable witness per position. Never use a root, bare string, or
// neighboring word as a substitute for identifying an ambiguous occurrence.
export type SpellingPosition = {
  riwayah: 'hafs' | 'warsh';
  surah: number;
  ayah: number;
  wordIndex: number;
};
// A string is the original verse, or the reading for a standalone query.
export type SpellingContext = SpellingPosition | string;
type Entry = {
  raw: string;
  spelling: string;
  // Per output letter: UTF-16 offset in the original, vocalized token.
  starts: readonly number[];
  locations: readonly string[];
  group: 'green' | 'yellow';
  scope?: 'position' | 'reading';
};

const byRaw = new Map<string, Entry>();
const byLocation = new Map<string, Entry>();
const byVerse = new Map<string, Map<string, Entry>>();

for (const tuple of rows) {
  const [raw, spelling, starts, locations, group, scope] = tuple as
    [string, string, number[], string[], Entry['group'], Entry['scope']?];
  const entry = { raw, spelling, starts, locations, group, scope };
  byRaw.set(raw, entry);
  for (const ref of locations) {
    const [s, a] = ref.split(':').map(Number);
    const text = hafs[s - 1].ayahs[a - 1].textUthmani.trim();
    if (!byVerse.has(text)) byVerse.set(text, new Map());
    byVerse.get(text)!.set(raw, entry);
    byLocation.set(ref, entry);
  }
}

export function reviewedSpelling(raw: string, source?: SpellingContext): Entry | undefined {
  const entry = byRaw.get(raw);
  if (!entry || source === 'warsh') return;
  if (typeof source === 'object') {
    if (source.riwayah !== 'hafs') return;
    const ref = source.surah + ':' + source.ayah + ':' + source.wordIndex;
    return byLocation.get(ref) === entry ? entry : undefined;
  }
  if (source && source !== 'hafs') return byVerse.get(source.trim())?.get(raw);
  // Isolated tokens have no reliable position. Decline the one ambiguous
  // form (تَدْعُوا۟), and require a reading for forms shared with Warsh.
  if (entry.scope === 'position' || (entry.scope === 'reading' && !source)) return;
  return entry;
}

export function spellingInput(raw: string, source?: SpellingContext): string {
  return reviewedSpelling(raw, source)?.spelling ?? raw;
}

export function needsPosition(raw: string): boolean {
  return byRaw.get(raw)?.scope === 'position';
}

// Return presentation data without exposing the internal maps or offsets.
export function listHafsSpellings() {
  return Array.from(byLocation, ([ref, { raw, spelling, group }]) => {
    const [surah, ayah, word] = ref.split(':').map(Number);
    return { ref, raw, spelling, group, surah, name: hafs[surah - 1].name, ayah, word };
  }).sort((a, b) => a.surah - b.surah || a.ayah - b.ayah || a.word - b.word);
}
