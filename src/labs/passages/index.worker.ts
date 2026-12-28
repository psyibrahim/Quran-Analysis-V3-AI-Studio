import { buildPassageIndex } from './passageIndex';

self.onmessage = ({ data }: MessageEvent<Parameters<typeof buildPassageIndex>>) => {
  const result = buildPassageIndex(...data);
  self.postMessage(result, {
    transfer: [result.letters.buffer, result.wordLetters.buffer, result.verseWords.buffer, result.writtenPositions.buffer],
  });
};
