import type { QuranSurahCorpus } from '../../types';
import { buildQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import { createLexicalTokenNormalizer } from '../../utils/lexicalMetrics';
import { classifyVerseEnding } from '../../utils/verseEndings';
import { MUQATTAAT_SURAHS } from '../../utils/surahFamilies';
import {
  analyzeTextWithStandard, getTerminalCategories, type StatisticalStandardProfile,
} from '../../utils/statisticalStandardsEngine';

export type Unit = 'letter' | 'word' | 'verse';
export type Ending = 'written' | 'rhyme' | 'pattern';
interface Verse {
  chapter: number;
  number: number;
  written: string;
  rhyme: string;
  pattern: string;
}
export interface Chapter {
  number: number;
  name: string;
  start: number;
  end: number;
}
export interface PassageIndex {
  alphabet: string[];
  initials: number[];
  chapters: Chapter[];
  verses: Verse[];
  // Half-open coordinates. Each offsets array includes a final sentinel.
  verseWords: Uint32Array;
  wordLetters: Uint32Array;
  letters: Uint16Array;
  writtenPositions: Uint16Array;
  tokens: string[];
  forms: string[];
}

const openingLetters = [...new Set(MUQATTAAT_SURAHS.flatMap(s => s.letters))];

// Keep only the offsets, forms and categories needed by the window scans.
// Build one chapter at a time to release the much larger per-grapheme index.
export function createPassageBuilder(profile: StatisticalStandardProfile) {
  const alphabet = getTerminalCategories(profile).map(c => c.symbol);
  const ids = new Map(alphabet.map((c, i) => [c, i]));
  const normalize = createLexicalTokenNormalizer(profile);
  const initials = [...new Set(openingLetters.flatMap(letter =>
    analyzeTextWithStandard(letter, profile).units.map(u => ids.get(u.unitChar))
  ).filter((n): n is number => n !== undefined))];
  const chapters: Chapter[] = [];
  const verses: Verse[] = [];
  const tokens: string[] = [], forms: string[] = [];
  const verseWords = [0], wordLetters = [0];
  const letters: number[] = [], writtenPositions: number[] = [];
  function append(surah: QuranSurahCorpus) {
    const source = buildQuranicPositionIndex([surah], profile);
    const start = verses.length;
    for (const verse of source.verses) {
      const ending = classifyVerseEnding(verse.textUthmani);
      const offset = letters.length;
      for (const word of verse.words) {
        tokens.push(word.token);
        forms.push(normalize(word.token, verse.textUthmani).clean || word.normalizedText || word.token);
        writtenPositions.push(word.orthographicWordIndex ?? word.indexInVerse);
        for (const letter of word.letters) {
          const id = ids.get(letter.canonical);
          if (id === undefined) throw new Error('Unmapped letter ' + letter.canonical);
          letters.push(id);
        }
        wordLetters.push(letters.length);
      }
      verseWords.push(tokens.length);
      verses.push({
        chapter: surah.number, number: verse.verseNumberInSurah,
        written: letters.length > offset ? alphabet[letters[letters.length - 1]] : '',
        rhyme: ending.isUnclassified ? '' : ending.rhymeLetter,
        pattern: ending.isUnclassified ? '' : ending.pattern,
      });
    }
    chapters.push({ number: surah.number, name: surah.name.replace(/^(?:سُورَةُ|سورة)\s+/, ''), start, end: verses.length });
  }
  function finish(): PassageIndex {
    return {
      alphabet, initials, chapters, verses, tokens, forms,
      letters: Uint16Array.from(letters), writtenPositions: Uint16Array.from(writtenPositions),
      wordLetters: Uint32Array.from(wordLetters), verseWords: Uint32Array.from(verseWords),
    };
  }
  return { append, finish };
}

export function buildPassageIndex(corpus: QuranSurahCorpus[], profile: StatisticalStandardProfile) {
  const builder = createPassageBuilder(profile);
  corpus.forEach(builder.append);
  return builder.finish();
}

export function fromVerse(index: PassageIndex, unit: Unit, v: number) {
  if (unit === 'verse') return v;
  const word = index.verseWords[v];
  return unit === 'word' ? word : index.wordLetters[word];
}

export function toLetter(index: PassageIndex, unit: Unit, pos: number) {
  if (unit === 'letter') return pos;
  return index.wordLetters[unit === 'verse' ? index.verseWords[pos] : pos];
}

// Last offset <= position, including when excluded graphemes leave an empty unit.
function parent(offsets: Uint32Array, position: number) {
  let left = 0, right = offsets.length - 1;
  while (right - left > 1) {
    const mid = (left + right) >>> 1;
    if (offsets[mid] <= position) left = mid;
    else right = mid;
  }
  return left;
}

export function locate(index: PassageIndex, unit: Unit, position: number, last = false) {
  const word = unit === 'word' ? position : unit === 'letter'
    ? parent(index.wordLetters, position) : index.verseWords[position + Number(last)] - Number(last);
  const verse = unit === 'verse' ? position : parent(index.verseWords, word);
  const meta = index.verses[verse];
  return {
    ...meta, verse, word,
    wordInVerse: word - index.verseWords[verse] + 1,
    letterInWord: unit === 'letter' ? position - index.wordLetters[word] + 1 : undefined,
    letter: unit === 'letter' ? index.alphabet[index.letters[position]] : undefined,
  };
}
