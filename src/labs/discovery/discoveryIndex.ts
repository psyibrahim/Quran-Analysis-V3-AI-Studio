import type { QuranSurahCorpus } from '../../types';
import { buildQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import { createLexicalTokenNormalizer } from '../../utils/lexicalMetrics';
import { getTerminalCategories, isGenuineArabicWordToken, type StatisticalStandardProfile } from '../../utils/statisticalStandardsEngine';
import { classifyVerseEnding } from '../../utils/verseEndings';
import { DEFAULT_ORTHOGRAPHIC_RULES, normalizeOrthographicText, wordSearchKeys } from '../../search';

// Keep lexical variety on L3. Individual word searches use the position
// explorer's orthography, including the same contextual spelling rules.
export function normalizeSearchWord(term: string) {
  return normalizeOrthographicText(term.trim(), DEFAULT_ORTHOGRAPHIC_RULES).text;
}

export interface DiscoveryRow {
  number: number;
  name: string;
  meccan: boolean;
  verses: number;
  words: number;
  chars: number;
  letterCounts: Record<string, number>;
  absent: string[];
  unique: number;
  repeated: number;
  forms: Map<string, number[]>;
  verseEnds: number[];
  writtenPositions: Uint16Array;
  endings: string[];
  longest: number;
  shortest: number;
  center: {
    first: number;
    last: number;
    tokens: string[];
    before: number;
    after: number;
    start: number;
    end: number;
  };
}

// Reuse the position explorer's exact coordinates, including profile-specific
// token boundaries. Discard its expanded grapheme objects after each surah.
export function createDiscoveryIndexer(profile: StatisticalStandardProfile) {
  const alphabet = getTerminalCategories(profile).map(category => category.symbol);
  const normalize = createLexicalTokenNormalizer(profile);
  return (surah: QuranSurahCorpus): DiscoveryRow => {
    const { verses, words, totalChars } = buildQuranicPositionIndex([surah], profile);
    const letterCounts: Record<string, number> = Object.fromEntries(alphabet.map(symbol => [symbol, 0]));
    const forms = new Map<string, number[]>();
    const vocabulary = new Set<string>();
    const repeated = new Set<string>();
    for (const word of words) {
      for (const { canonical } of word.letters) {
        letterCounts[canonical] = (letterCounts[canonical] ?? 0) + 1;
      }
      const lexeme = normalize(word.token, verses[word.globalVerseIndex - 1].textUthmani).clean;
      if (lexeme && vocabulary.has(lexeme)) repeated.add(lexeme);
      if (lexeme) vocabulary.add(lexeme);
      const key = word.normalizedText;
      if (!key) continue;
      for (const form of wordSearchKeys(word.token, verses[word.globalVerseIndex - 1].textUthmani)) {
        const hits = forms.get(form);
        if (hits) hits.push(word.indexInSurah);
        else forms.set(form, [word.indexInSurah]);
      }
    }
    // 1-based. For odd N exclude the central token from both sides.
    // For even N compare the two halves across the gap between tokens.
    const first = Math.ceil(words.length / 2);
    const last = Math.floor(words.length / 2) + 1;
    const half = Math.floor(words.length / 2);
    const before = words[half - 1]?.endChar ?? 0;
    const after = totalChars - (words[words.length - half - 1]?.endChar ?? 0);
    const lengths = verses.map(v => v.wordCount);
    return {
      number: surah.number, name: surah.name, meccan: surah.isMeccan,
      verses: verses.length, words: words.length, chars: totalChars,
      letterCounts, absent: alphabet.filter(symbol => !letterCounts[symbol]),
      unique: vocabulary.size, repeated: repeated.size, forms,
      verseEnds: verses.map(v => v.endWordInSurah),
      writtenPositions: Uint16Array.from(words, w => w.orthographicWordIndex ?? w.indexInVerse),
      endings: [...new Set(verses.map(v => classifyVerseEnding(v.textUthmani).pattern))],
      longest: Math.max(...lengths), shortest: Math.min(...lengths),
      center: {
        first, last, tokens: words.slice(first - 1, last).map(w => w.token),
        before, after, start: words[first - 1].startChar, end: words[last - 1].endChar,
      },
    };
  };
}

export function verseAt(row: DiscoveryRow, word: number) {
  return row.verseEnds.findIndex(end => end >= word) + 1;
}

// Preserve every character, including spaces and standalone pause marks.
// A split analytical unit points back to its complete written word.
export function witnessParts(text: string, row: DiscoveryRow, verse: number, positions: number[]) {
  const targets = new Set(positions.filter(n => verseAt(row, n) === verse).map(n => row.writtenPositions[n - 1]));
  let ordinal = 0;
  return text.split(/(\s+)/).map(token => ({
    token, marked: isGenuineArabicWordToken(token) && targets.has(++ordinal),
  }));
}
