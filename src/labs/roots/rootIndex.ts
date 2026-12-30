import { getSharedOccurrenceRegistry } from '../wordFrequencies/corpusLoader';
import type { WordOccurrence, OccurrenceRegistry } from '../wordFrequencies/types';
import { defaultOrthographicWord, wordSearchKeys } from '../../search/orthographicNormalizer';
import { spellingInput } from '../../search/spellingDictionary';
import { cleanQuranicWord } from '../../utils/arabic';
import source from './hafsIndex.json';
import type { SourceSpan } from './textAlignment';
import { registrySignature } from './registrySignature';

export interface RootHit {
  word: WordOccurrence; // first written word, not a separate hit for every touched word
  form: string;
  row: number;
  span?: SourceSpan;
}
export interface AlignmentEntry {
  words: WordOccurrence[];
  parts: { hit: RootHit; classification: string }[];
}
export interface RootGroup { name: string; key: string; hits: RootHit[]; spellings: Set<string> }

function rootKey(text: string) {
  return text.replace(/[\sـً-ٰٟ]/g, '').replace(/[أإآؤئ]/g, 'ء');
}

export function buildRootIndex(registry: OccurrenceRegistry, index = source) {
  if (registry.riwayah !== 'hafs' || registrySignature(registry) !== index.signature ||
      registry.totalWords !== registry.occurrences.length) return null;
  const groups: RootGroup[] = index.names.map(name => ({
    name, key: rootKey(name), hits: [], spellings: new Set(),
  }));
  const alignments = new Map<string, AlignmentEntry>();
  const forms = new Map<string, [string, string]>();
  const keys = (raw: string) => {
    if (!forms.has(raw)) forms.set(raw, [cleanQuranicWord(raw), defaultOrthographicWord(raw)]);
    return forms.get(raw)!;
  };
  // Consume source rows and written characters independently. No overlap,
  // gap, foreign verse, or dangling continuation is permitted.
  let cursor = 0, offset = 0, next = 0;
  for (const [row, id] of index.ids.entries()) {
    const group = groups[id];
    const word = registry.occurrences[cursor];
    if (!group || !word || word.id !== cursor) return null;
    const link = index.links[next];
    if (link?.row === row) {
      next++;
      const last = registry.occurrences[link.last];
      if (!last || link.first !== cursor || link.from !== offset || link.last < cursor ||
          last.surah !== word.surah || last.ayah !== word.ayah ||
          !Number.isInteger(link.to) || link.to <= 0 || link.to > last.rawText.length ||
          (link.first === link.last && link.to <= offset)) return null;
      const words = registry.occurrences.slice(cursor,link.last + 1);
      const parts = words.map(w => keys(w.rawText.slice(w.id === cursor ? offset : 0,
        w.id === link.last ? link.to : undefined)));
      if (parts.some(([form]) => !form)) return null;
      const hit = { word, row, span: link, form: parts.map(([form]) => form).join(' ') };
      group.hits.push(hit);
      const spellings = parts.map(([,spelling]) => spelling);
      group.spellings.add(spellings.join(' '));
      group.spellings.add(spellings.join(''));
      if (link.first === link.last) group.spellings.add(keys(word.rawText)[1]);
      const ref = word.surah + ':' + word.ayah;
      if (!alignments.has(ref)) alignments.set(ref, { words: [], parts: [] });
      const entry = alignments.get(ref)!;
      entry.parts.push({hit, classification: group.name});
      for (const w of words) if (!entry.words.includes(w)) entry.words.push(w);
      offset = link.to === last.rawText.length ? 0 : link.to;
      cursor = link.last + (offset ? 0 : 1);
    } else {
      if (offset) return null;
      const [form, spelling] = keys(spellingInput(word.rawText, word));
      group.hits.push({ word, row, form });
      group.spellings.add(spelling);
      for (const key of wordSearchKeys(word.rawText, word)) group.spellings.add(key);
      cursor++;
    }
  }
  if (cursor !== registry.totalWords || offset || next !== index.links.length) return null;
  return {
    groups: groups.filter(g => g.hits.length).sort((a,b) => b.hits.length - a.hits.length),
    alignments: [...alignments.values()], totalWords: cursor, totalRows: index.ids.length,
  };
}

/** Within a verse only. A phrase is highlighted once, including its internal
 * space, and a split word retains its original vocalization on both sides. */
export function witnessRanges(hits: RootHit[], tokens: readonly {wordIndex: number | null; startOffset: number; endOffset: number}[]) {
  const words = tokens.filter(t => t.wordIndex !== null);
  return hits.map(({word,span}) => {
    const start = words[word.wordIndex - 1].startOffset;
    if (!span) return [start, words[word.wordIndex - 1].endOffset] as const;
    const end = words[word.wordIndex - 1 + span.last - span.first].startOffset;
    return [start + span.from, end + span.to] as const;
  });
}

let cached: ReturnType<typeof buildRootIndex> | undefined;
export function getRootIndex() {
  if (cached === undefined) cached = buildRootIndex(getSharedOccurrenceRegistry('hafs'));
  return cached;
}

export function lookupGroups(groups: RootGroup[], query: string) {
  if (!query.trim()) return groups;
  const key = rootKey(query);
  if (!key) return [];
  const spelling = query.trim().split(/\s+/).map(token => defaultOrthographicWord(token, 'hafs')).join(' ');
  const rank = (g: RootGroup) => g.name === query.trim() ? 0 : g.key === key ? 1 :
    g.spellings.has(spelling) ? 2 : g.key.startsWith(key) ? 3 : g.key.includes(key) ? 4 : 5;
  return groups.filter(g => rank(g) < 5).sort((a,b) => rank(a) - rank(b));
}

export function selectWitnesses(group: RootGroup, surah: number, form: string) {
  const forms = new Map<string, number>();
  const verses = new Map<string, RootHit[]>();
  const surahs = new Set<number>();
  let count = 0;
  for (const hit of group.hits) {
    const w = hit.word;
    if (surah && w.surah !== surah) continue;
    forms.set(hit.form, (forms.get(hit.form) ?? 0) + 1);
    if (form && hit.form !== form) continue;
    count++;
    surahs.add(w.surah);
    const ref = w.surah + ':' + w.ayah;
    if (!verses.has(ref)) verses.set(ref, []);
    verses.get(ref)!.push(hit);
  }
  return { count, surahs: surahs.size, verses: [...verses.values()],
    forms: [...forms.entries()].sort((a,b) => b[1] - a[1]) };
}
