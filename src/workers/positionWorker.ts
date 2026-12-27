import { buildQuranicPositionIndex, type IndexedVerse, type QuranicPositionIndex } from '../utils/quranicPositionIndex';

export type PositionMessage =
  | { verses: IndexedVerse[] }
  | Pick<QuranicPositionIndex, 'totalVerses' | 'totalWords' | 'totalChars' | 'surahBounds' | 'mushafType'>;

self.onmessage = ({ data }: MessageEvent<ParametersForIndex>) => {
  const send = (message: PositionMessage) => self.postMessage(message);
  const { totalVerses, totalWords, totalChars, surahBounds, mushafType } =
    buildQuranicPositionIndex(data.corpus, data.profile, verses => {
      // Bound deserialization work per message, including for Al-Baqarah.
      for (let i = 0; i < verses.length; i += 32) send({ verses: verses.slice(i, i + 32) });
    });
  send({ totalVerses, totalWords, totalChars, surahBounds, mushafType });
};

interface ParametersForIndex {
  corpus: Parameters<typeof buildQuranicPositionIndex>[0];
  profile: Parameters<typeof buildQuranicPositionIndex>[1];
}
