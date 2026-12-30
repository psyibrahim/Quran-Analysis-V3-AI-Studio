import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { corpusModule, symmetricMatrixModule } from '../scripts/packQuranData';
import { tokenizeAyah, writtenWords } from '../src/search/tokenizer';

async function roundTrip(source: string, code: string) {
  const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  const { default: restored } = await import(url);
  const original = JSON.parse(source);
  assert.deepEqual(restored, original);
  // Statistical identity depends on property order as well as the values.
  assert.equal(JSON.stringify(restored), JSON.stringify(original));
}

for (const name of ['quranCorpus', 'madani/quranCorpus_madani']) {
  test(name + ' preserves all verses, annotations and field order', async () => {
    const source = readFileSync('src/data/' + name + '.json', 'utf8');
    const code = corpusModule(source);
    assert.ok(Buffer.byteLength(code) < Buffer.byteLength(JSON.stringify(JSON.parse(source))));
    await roundTrip(source, code);
  });

  test(name + ' compact word lists match the full tokenizer for both scripts', () => {
    const chapters = JSON.parse(readFileSync('src/data/' + name + '.json', 'utf8'));
    for (const chapter of chapters) {
      for (const verse of chapter.ayahs) {
        for (const text of [verse.textUthmani, verse.textSimple]) {
          const words = tokenizeAyah(text, chapter.number, verse.numberInSurah)
            .filter(token => token.type === 'word').map(token => token.rawText);
          assert.deepEqual(writtenWords(text), words, chapter.number + ':' + verse.numberInSurah);
        }
      }
    }
  });
}

test('word-only extraction preserves attached marks and skips isolated symbols', () => {
  assert.deepEqual(writtenWords('\uFEFFبِسْمِ\u200eالله\u200fآيَةٌۖ\u00a0ۘ  ـ\t١ ۞\n'), ['بِسْمِ', 'الله', 'آيَةٌۖ']);
});

for (const name of ['similarityMatrix_fatihah', 'madani/similarityMatrix_madani']) {
  test(name + ' preserves both triangles and the diagonal', async () => {
    const source = readFileSync('src/data/' + name + '.json', 'utf8');
    const code = symmetricMatrixModule(source);
    assert.ok(code);
    await roundTrip(source, code);
  });
}

test('whitespace, controls, non-BMP characters and extra fields are lossless', async () => {
  const verse = { textUthmani: '\uFEFF  ءۘ  \t\n\u200f𐐀 ', textSimple: '', extra: [2, 3] };
  for (const ayahs of [[verse], [verse, { ...verse, note: 'different schema' }]]) {
    const source = JSON.stringify([{ ayahs }]);
    await roundTrip(source, corpusModule(source));
  }
});

test('asymmetric or incomplete matrices keep the original Vite module', () => {
  assert.equal(symmetricMatrixModule('[[1,0.5],[0.500000000000001,1]]'), undefined);
  assert.equal(symmetricMatrixModule('[[1,0],[1]]'), undefined);
});
