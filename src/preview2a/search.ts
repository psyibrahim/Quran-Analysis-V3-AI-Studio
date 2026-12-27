import hafs from '../data/quranCorpus.json';
import { getSharedSearchEngine } from '../search/searchEngine';
import { DEFAULT_MUSHAF_RASM_RULES, DEFAULT_ORTHOGRAPHIC_RULES } from '../search/presetsStorage';
import { parseSearchQuery } from '../search/queryParser';
import { groupAndClassifyMatches } from '../search/searchResultGrouping';
import { countUniquePhysicalSpans } from '../search/queryMatchAggregation';
import { buildWholeQuranSurahResultGroups, makeAyahKey } from '../utils/readerWholeQuranSearch';
import type { QuranSurahCorpus } from '../types';
import type { HighlightSpanInput } from '../search/highlightSpans';

const settings = {
  reading: 'hafs',
  mode: 'orthographic',
  orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  dotlessSearch: false,
  includeDetachedWaw: false,
} as const;

export function searchHafs(raw: string) {
  const parsed = parseSearchQuery(raw, { mode: settings.mode });
  if (parsed.kind === 'empty' || parsed.kind === 'invalid' || /^\d+$/.test(parsed.trimmed)) {
    return { status: 'invalid', raw, message: parsed.error ?? 'اكتب كلمة أو عبارة من النص القرآني.' } as const;
  }

  const result = getSharedSearchEngine().search(raw, settings);
  const grouped = groupAndClassifyMatches({
    ...settings,
    matches: result.matches,
    boundaryMode: parsed.boundaryMode,
    termBoundaryModes: parsed.termBoundaryModes,
  });
  const occurrences = grouped.forms.flatMap(form => form.activeOccurrences);
  const byVerse = new Map<string, HighlightSpanInput[]>();
  for (const occurrence of occurrences) {
    const { surahNumber, ayahNumber, queryTerm, termIndex, provenance } = occurrence;
    const key = makeAyahKey(surahNumber, ayahNumber);
    const spans = byVerse.get(key) ?? [];
    spans.push({ rawStart: provenance.rawMatchStart, rawEnd: provenance.rawMatchEnd, term: queryTerm, termIndex });
    byVerse.set(key, spans);
  }
  // Keep the complete ordered set. Only rendering is paginated.
  const all = buildWholeQuranSurahResultGroups(hafs as QuranSurahCorpus[], byVerse);
  if (all.totalOccurrences !== result.totalMatches || all.totalAyahs !== result.uniqueAyahsCount) {
    throw new Error('Incomplete search result');
  }
  const rows = all.groups.flatMap(({ surah, ayahs }) => ayahs.map(ayah => {
    const number = ayah.numberInSurah;
    const key = makeAyahKey(surah.number, number);
    return {
      key, name: surah.name, surah: surah.number, number,
      spans: byVerse.get(key)!,
      ayah,
      neighbors: surah.ayahs.slice(Math.max(0, number - 2), number + 1),
    };
  }));
  return {
    status: 'ready', raw, rows, verses: all.totalAyahs, matches: all.totalOccurrences,
    unique: countUniquePhysicalSpans(occurrences.map(o => o.provenance)),
    bounded: parsed.parsedTerms?.find(t => t.boundaryMode === 'ends_at_word_boundary')?.term,
    multiple: parsed.hasSlashSeparator,
  } as const;
}

export type Outcome = ReturnType<typeof searchHafs>;
export type Results = Extract<Outcome, { status: 'ready' }>;
export type Row = Results['rows'][number];
export type Request = { id: number; raw: string };
export type Reply = { id: number; outcome: Outcome | { status: 'error'; raw: string } };
