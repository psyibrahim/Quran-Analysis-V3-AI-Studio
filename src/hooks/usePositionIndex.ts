import { use, useMemo } from 'react';
import type { QuranSurahCorpus } from '../types';
import type { StatisticalStandardProfile } from '../utils/statisticalStandardsEngine';
import { setBoundedCacheEntry } from '../utils/lexicalMetrics';
import type { PositionMessage } from '../workers/positionWorker';
import {
  attachPositionQueries, type IndexedVerse, type IndexedWord, type QuranicPositionIndex,
} from '../utils/quranicPositionIndex';

// Providers replace datasets and profiles on change. Keep at most three recent
// builds per reading, even when the provider retains all its preset objects.
const requests = new WeakMap<QuranSurahCorpus[], Map<StatisticalStandardProfile, Promise<QuranicPositionIndex>>>();
const maxProfilesPerReading = 3;

export function createPositionStringPool() {
  // Structured cloning duplicates the same annotation and grapheme strings
  // hundreds of thousands of times. Share values, never coordinate objects.
  const strings = new Map<string, string>();
  const intern = (value: string) => {
    const found = strings.get(value);
    if (found !== undefined) return found;
    strings.set(value, value);
    return value;
  };
  return (verse: IndexedVerse) => {
    for (const word of verse.words) {
      word.surahName = intern(word.surahName);
      word.token = intern(word.token);
      word.canonicalText = intern(word.canonicalText);
      word.normalizedText = intern(word.normalizedText);
      for (const letter of word.letters) {
        letter.grapheme = intern(letter.grapheme);
        letter.canonical = intern(letter.canonical);
        letter.letterName = intern(letter.letterName);
        if (letter.provenanceNote) letter.provenanceNote = intern(letter.provenanceNote);
      }
    }
  };
}

function requestIndex(corpus: QuranSurahCorpus[], profile: StatisticalStandardProfile, fallback: () => QuranicPositionIndex) {
  let profiles = requests.get(corpus);
  if (!profiles) {
    profiles = new Map();
    requests.set(corpus, profiles);
  }
  const cached = profiles.get(profile);
  if (cached) {
    setBoundedCacheEntry(profiles, profile, cached, maxProfilesPerReading);
    return cached;
  }

  let worker: Worker | undefined;
  const pending = new Promise<QuranicPositionIndex>((resolve, reject) => {
    const verses: IndexedVerse[] = [];
    const words: IndexedWord[] = [];
    const shareStrings = createPositionStringPool();
    worker = new Worker(new URL('../workers/positionWorker.ts', import.meta.url), { type: 'module' });
    worker.onerror = worker.onmessageerror = reject;
    worker.onmessage = ({ data }: MessageEvent<PositionMessage>) => {
      if ('verses' in data) {
        for (const verse of data.verses) {
          verses.push(verse);
          shareStrings(verse);
          for (const word of verse.words) words.push(word);
        }
      } else if (data.totalVerses !== verses.length || data.totalWords !== words.length) {
        reject(new Error('Incomplete position index'));
      } else {
        resolve(attachPositionQueries({ ...data, profile, verses, words }));
      }
    };
    worker.postMessage({ corpus, profile });
  }).finally(() => worker?.terminate()).catch(fallback);
  setBoundedCacheEntry(profiles, profile, pending, maxProfilesPerReading);
  return pending;
}

export function usePositionIndex(corpus: QuranSurahCorpus[], profile: StatisticalStandardProfile, fallback: () => QuranicPositionIndex) {
  const local = useMemo(() => typeof Worker === 'undefined' ? fallback() : null, [corpus, profile]);
  return local ?? use(requestIndex(corpus, profile, fallback));
}
