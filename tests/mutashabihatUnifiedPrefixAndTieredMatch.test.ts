import { describe, test } from 'node:test';
import assert from 'node:assert';
import rawHafs from '../src/data/quranCorpus.json';
import rawWarsh from '../src/data/madani/quranCorpus_madani.json';
import type { QuranSurahCorpus } from '../src/types';
import {
  DEFAULT_COLOR_PALETTE,
  type MutashabihatGroup,
  type QuranLocation,
} from '../src/types/mutashabihat';
import {
  analyzeAttachedPrefixes,
  compareUnifiedWordUnits,
  EXPLICIT_MADDAH_MATCH_REASON,
  hasExplicitMaddahGlyph,
  LETTER_IDENTITY_MATCH_REASON,
  normalizeTokenLetterIdentity,
} from '../src/utils/arabicPrefixAnalyzer';
import {
  buildLogicalComparisonUnits,
  comparePairLocations,
  analyzeAllGroupLocations,
  normalizeTokenForComparison,
} from '../src/utils/mutashabihatDiff';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
} from '../src/utils/mutashabihatDiffVisual';
import {
  createQuranLocation,
  stripCoordinationPrefix,
  discoverCorpusMutashabihat,
} from '../src/utils/mutashabihatEngine';
import { analyzeWawToken } from '../src/utils/statisticalStandardsEngine';
import { buildMutashabihatGroupComparisonExportPayload } from '../src/export/phase14Adapters';

const hafs = rawHafs as unknown as QuranSurahCorpus[];
const warsh = rawWarsh as unknown as QuranSurahCorpus[];

function loc(textUthmani: string, surahNumber = 1, verseNumber = 1): QuranLocation {
  return {
    surahNumber,
    surahName: `سورة ${surahNumber}`,
    verseNumber,
    juz: 1,
    hizb: 1,
    page: 1,
    textUthmani,
  };
}

function makeCorpus(verses: Array<{ surah: number; verse: number; text: string }>): QuranSurahCorpus[] {
  const bySurah = new Map<number, QuranSurahCorpus>();
  for (const v of verses) {
    let s = bySurah.get(v.surah);
    if (!s) {
      s = {
        number: v.surah,
        name: `سورة ${v.surah}`,
        englishName: `Surah ${v.surah}`,
        revelationType: 'Meccan',
        ayahs: [],
      } as unknown as QuranSurahCorpus;
      bySurah.set(v.surah, s);
    }
    s.ayahs.push({
      number: v.surah * 1000 + v.verse,
      numberInSurah: v.verse,
      textUthmani: v.text,
      textSimple: v.text,
      juz: 1,
      page: 1,
    } as any);
  }
  return Array.from(bySurah.values());
}

describe('Unified Prefix Analyzer & Letter-Identity Matching Suite', () => {
  test('1. Mandatory letter-identity positive and negative examples', () => {
    // Mandatory matches
    const mustMatch: Array<[string, string]> = [
      ['أَشَدَّ', 'أَشَدُّ'],
      ['أَشَدُّ', 'اشد'],
      ['أَشَدَّ', 'اشد'],
      ['إِنَّ', 'أَنَّ'],
      ['آدَم', 'ادم'],
      ['كِتَابٌ', 'كِتَابٍ'],
      ['كِتَٰبٌۭ', 'كِتَابٌ'],
      ['كِتَٰبٞ', 'كِتَابٍ'],
      ['اَ۬لَآ', 'أَلَآ'],
      ['فِے', 'فِي'],
      ['يُؤْمِنُونَ', 'يُءْمِنُونَ'],
      ['بِـَٔايَٰتِنَآ', 'بِــَٔايَٰتِنَآ'],
      // Decomposed NFD forms: carrier + combining hamza
      ['ا\u0654شد', 'أشد'],
      ['و\u0654من', 'أمن'],
      ['ي\u0654س', 'أس'],
    ];

    for (const [a, b] of mustMatch) {
      const keyA = normalizeTokenLetterIdentity(a);
      const keyB = normalizeTokenLetterIdentity(b);
      assert.strictEqual(keyA, keyB, `Expected "${a}" (${keyA}) to equal "${b}" (${keyB})`);
      assert.strictEqual(normalizeTokenForComparison(a), keyA);
      assert.strictEqual(compareUnifiedWordUnits(a, b).matched, true, `Expected match: ${a} ↔ ${b}`);
    }

    // Mandatory non-matches (distinct letters, letter order, ة≠ه, ى≠ي, و≠ؤ, ئ≠ي)
    const mustNotMatch: Array<[string, string]> = [
      ['عَلِمَ', 'عَمِلَ'],
      ['قَالَ', 'قُلْ'],
      ['فِتْنَةٌ', 'فَتَنَهُ'],
      ['أُمَّةٌ', 'أُمُّهُ'],
      ['رَحْمَةٌ', 'رَحِمَهُ'],
      ['مُوسَىٰ', 'مُوسِي'],
      ['هُدًى', 'هُدِي'],
      ['مُؤْمِنُونَ', 'مُومِنُونَ'],
      ['يُؤْمِنُ', 'يُومِنُ'],
      ['سُئِلَ', 'سَيْلَ'],
      ['فِئَةٌ', 'فِيهِ'],
    ];

    for (const [a, b] of mustNotMatch) {
      const keyA = normalizeTokenLetterIdentity(a);
      const keyB = normalizeTokenLetterIdentity(b);
      assert.notStrictEqual(keyA, keyB, `Expected "${a}" (${keyA}) NOT to equal "${b}" (${keyB})`);
      assert.strictEqual(compareUnifiedWordUnits(a, b).matched, false, `Expected non-match: ${a} ↔ ${b}`);
    }
  });

  test('2. Unvocalized اشد / وأشد and اشد / واشد split prefix & match body by unified letter identity', () => {
    const pair1 = comparePairLocations(loc('اشد'), loc('وأشد'));
    assert.strictEqual(pair1.tokensA.length, 1);
    assert.strictEqual(pair1.tokensA[0].status, 'shared');
    assert.strictEqual(pair1.tokensA[0].matchKind, 'letter_identity');

    assert.strictEqual(pair1.tokensB.length, 2);
    assert.strictEqual(pair1.tokensB[0].kind, 'waw_prefix');
    assert.strictEqual(pair1.tokensB[0].text, 'و');
    assert.strictEqual(pair1.tokensB[0].status, 'added');
    assert.strictEqual(pair1.tokensB[1].kind, 'word_body');
    assert.strictEqual(pair1.tokensB[1].text, 'أشد');
    assert.strictEqual(pair1.tokensB[1].status, 'shared');
    assert.strictEqual(pair1.tokensB[1].matchKind, 'letter_identity');

    const vis1 = buildPairVisualDiff(loc('اشد'), loc('وأشد'));
    assert.strictEqual(vis1.wordsA[0].role, 'shared');
    assert.strictEqual(vis1.wordsA[0].matchKind, 'letter_identity');
    assert.ok(vis1.wordsA[0].title.includes('تطابق هوية الحروف'));
    assert.strictEqual(vis1.wordsB[0].role, 'added');
    assert.strictEqual(vis1.wordsB[1].role, 'shared');

    const pair2 = comparePairLocations(loc('اشد'), loc('واشد'));
    assert.strictEqual(pair2.tokensB.length, 2);
    assert.strictEqual(pair2.tokensB[0].kind, 'waw_prefix');
    assert.strictEqual(pair2.tokensB[0].status, 'added');
    assert.strictEqual(pair2.tokensB[1].kind, 'word_body');
    assert.strictEqual(pair2.tokensB[1].status, 'shared');
    assert.strictEqual(pair2.tokensB[1].matchKind, 'exact');

    // Exact conservative match أشد / وأشد stays labeled 'exact'
    const pair3 = comparePairLocations(loc('أشد'), loc('وأشد'));
    assert.strictEqual(pair3.tokensA[0].status, 'shared');
    assert.strictEqual(pair3.tokensA[0].matchKind, 'exact');
    assert.strictEqual(pair3.tokensB[0].status, 'added');
    assert.strictEqual(pair3.tokensB[1].matchKind, 'exact');
  });

  test('3. Warsh corpus real pairs: اَشَدُّ / اَشَدَّ ↔ وَأَشَدُّ / وَأَشَدَّ and إِنَّ ↔ وَأَنَّ', () => {
    const bareVerses: Array<[number, number]> = [
      [2, 73],
      [2, 199],
      [4, 76],
      [41, 14],
    ];
    const wawVerses: Array<[number, number]> = [
      [4, 65],
      [4, 83],
      [40, 81],
    ];

    for (const [s1, v1] of bareVerses) {
      const a = createQuranLocation(warsh, s1, v1, undefined, false)!;
      assert.ok(a, `Missing Warsh location ${s1}:${v1}`);
      const tokA = buildLogicalComparisonUnits(a.textUthmani).find(u => u.normalized === 'اشد')!;
      assert.ok(tokA, `Warsh ${s1}:${v1} should contain اشد`);
      assert.strictEqual(a.textUthmani.slice(tokA.start, tokA.end), tokA.text);

      for (const [s2, v2] of wawVerses) {
        const b = createQuranLocation(warsh, s2, v2, undefined, false)!;
        assert.ok(b, `Missing Warsh location ${s2}:${v2}`);
        const unitsB = buildLogicalComparisonUnits(b.textUthmani);
        const wawIdx = unitsB.findIndex((u, idx) => u.kind === 'waw_prefix' && unitsB[idx + 1]?.normalized === 'اشد');
        assert.ok(wawIdx >= 0, `Warsh ${s2}:${v2} should split وَأَشَد into waw_prefix + word_body`);
        const wawB = unitsB[wawIdx];
        const bodyB = unitsB[wawIdx + 1];

        const phrasePair = comparePairLocations(loc(tokA.text, s1, v1), loc(wawB.text + bodyB.text, s2, v2));
        assert.strictEqual(phrasePair.tokensA[0].status, 'shared');
        assert.strictEqual(phrasePair.tokensA[0].matchKind, 'letter_identity');
        assert.strictEqual(phrasePair.tokensB[0].kind, 'waw_prefix');
        assert.strictEqual(phrasePair.tokensB[0].status, 'added');
        assert.strictEqual(phrasePair.tokensB[1].kind, 'word_body');
        assert.strictEqual(phrasePair.tokensB[1].status, 'shared');
        assert.strictEqual(phrasePair.tokensB[1].matchKind, 'letter_identity');

        assert.strictEqual(b.textUthmani.slice(wawB.start, wawB.end), wawB.text);
        assert.strictEqual(b.textUthmani.slice(bodyB.start, bodyB.end), bodyB.text);
      }
    }

    // Full-verse Warsh 2:73 ↔ 4:76 aligns اَشَدُّ with اَشَدَّ
    const w273 = createQuranLocation(warsh, 2, 73, undefined, false)!;
    const w476 = createQuranLocation(warsh, 4, 76, undefined, false)!;
    const fullPair = comparePairLocations(w273, w476);
    assert.strictEqual(fullPair.tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');

    // Warsh 3:51 (إِنَّ) vs 19:36 (وَأَنَّ): body matches by letter identity, وَ remains added
    const w351 = createQuranLocation(warsh, 3, 51)!;
    const w1936 = createQuranLocation(warsh, 19, 36)!;
    const vis = buildPairVisualDiff(w351, w1936);
    assert.strictEqual(vis.wordsA[0].role, 'shared');
    assert.strictEqual(vis.wordsA[0].matchKind, 'letter_identity');
    assert.strictEqual(vis.wordsB[0].kind, 'waw_prefix');
    assert.strictEqual(vis.wordsB[0].role, 'added');
    assert.strictEqual(vis.wordsB[1].kind, 'word_body');
    assert.strictEqual(vis.wordsB[1].role, 'shared');
    assert.strictEqual(vis.wordsB[1].matchKind, 'letter_identity');
  });

  test('4. Negative prefix guards: radical waw, internal waw, and radical ف/ب/ك/ل stay intact', () => {
    const intactWords = [
      'وهن', 'وَهَنَ', 'وهم',
      'وعد', 'وَعْدَ', 'والد', 'وَالِدٌ', 'وجوه', 'وُجُوهٌ', 'ودود', 'وقود', 'وراءكم', 'واد', 'وزن', 'وتر',
      'قول', 'يقولون', 'موسى', 'داود', 'فرعون', 'نور', 'رسول',
      'فاسق', 'فتنة', 'فاطر', 'فالق', 'فرعون', 'فواكه', 'فأس', 'فئام',
      'بالغ', 'بالى', 'كالب', 'لكن', 'لعب', 'ليس',
    ];

    for (const w of intactWords) {
      const analysis = analyzeAttachedPrefixes(w);
      assert.strictEqual(analysis.hasPrefix, false, `${w} must NOT be split`);
      assert.strictEqual(analysis.segments.length, 1);
      assert.strictEqual(analysis.segments[0].text, w);

      const units = buildLogicalComparisonUnits(w);
      assert.strictEqual(units.length, 1, `buildLogicalComparisonUnits must keep ${w} intact`);
      assert.strictEqual(units[0].kind, 'word');
      assert.strictEqual(stripCoordinationPrefix(w, w), w, `stripCoordinationPrefix must agree on ${w}`);
    }
  });

  test('5. Multi-prefix & non-waw prefixes: وَبِالْحَقِّ / بِالْحَقِّ, فَأَشَدُّ / أَشَدُّ, وَلِلَّهِ / لِلَّهِ', () => {
    for (const [withWaw, withoutWaw] of [
      ['وَبِالْحَقِّ', 'بِالْحَقِّ'],
      ['وَبِٱلْحَقِّ', 'بِٱلْحَقِّ'],
    ] as const) {
      const pair = comparePairLocations(loc(withWaw), loc(withoutWaw));
      assert.strictEqual(pair.tokensA.length, 3);
      assert.strictEqual(pair.tokensA[0].kind, 'waw_prefix');
      assert.strictEqual(pair.tokensA[0].prefixChar, 'و');
      assert.strictEqual(pair.tokensA[0].status, 'added');
      assert.strictEqual(pair.tokensA[1].kind, 'prefix');
      assert.strictEqual(pair.tokensA[1].prefixChar, 'ب');
      assert.strictEqual(pair.tokensA[1].status, 'shared');
      assert.strictEqual(pair.tokensA[2].kind, 'word_body');
      assert.strictEqual(pair.tokensA[2].status, 'shared');

      assert.strictEqual(pair.tokensB.length, 2);
      assert.strictEqual(pair.tokensB[0].status, 'shared');
      assert.strictEqual(pair.tokensB[1].status, 'shared');
      assert.strictEqual(pair.tokensA.map(t => t.text).join(''), withWaw);
      assert.strictEqual(pair.tokensB.map(t => t.text).join(''), withoutWaw);
    }

    const faPair = comparePairLocations(loc('فَأَشَدُّ'), loc('أَشَدُّ'));
    assert.strictEqual(faPair.tokensA.length, 2);
    assert.strictEqual(faPair.tokensA[0].kind, 'prefix');
    assert.strictEqual(faPair.tokensA[0].prefixChar, 'ف');
    assert.strictEqual(faPair.tokensA[0].status, 'added');
    assert.strictEqual(faPair.tokensA[1].status, 'shared');
    assert.strictEqual(faPair.tokensB[0].status, 'shared');

    const faVis = buildPairVisualDiff(loc('فَأَشَدُّ'), loc('أَشَدُّ'));
    assert.ok(faVis.wordsA[0].title.includes('فاء بادئة'));
    assert.ok(faVis.wordsA[0].title.includes('موجودة'));

    const lamPair = comparePairLocations(loc('وَلِلَّهِ'), loc('لِلَّهِ'));
    assert.strictEqual(lamPair.tokensA.length, 3);
    assert.strictEqual(lamPair.tokensA[0].prefixChar, 'و');
    assert.strictEqual(lamPair.tokensA[0].status, 'added');
    assert.strictEqual(lamPair.tokensA[1].prefixChar, 'ل');
    assert.strictEqual(lamPair.tokensA[1].status, 'shared');
    assert.strictEqual(lamPair.tokensA[2].status, 'shared');
  });

  test('6. Multi-location prefix coupling & 100% input-order invariance across all permutations', () => {
    // Detached prefixes stay strictly coupled to owning word_body
    const waLocs = [
      loc('وَمَا كَانَ', 1, 1),
      loc('وَقَالَ كَانَ', 2, 1),
      loc('مَا لَهُ', 3, 1),
    ];
    for (const perm of [
      [waLocs[0], waLocs[1], waLocs[2]],
      [waLocs[2], waLocs[1], waLocs[0]],
      [waLocs[1], waLocs[0], waLocs[2]],
    ]) {
      const analysis = analyzeAllGroupLocations(perm);
      assert.strictEqual(
        analysis.flatMap(a => a.tokens).some(t => t.kind === 'waw_prefix' && t.status !== 'added'),
        false,
        'Detached waw prefixes must never match across unrelated bodies in any input order'
      );
    }

    // All 6 permutations of 3-way [اَشَدُّ, أَشَدُّ, وَأَشَدُّ] yield IDENTICAL results per location
    const items = [
      loc('اَشَدُّ قُوَّةً', 1, 1),
      loc('أَشَدُّ قُوَّةً', 2, 1),
      loc('وَأَشَدُّ قُوَّةً', 3, 1),
    ];
    const perms = [
      [0, 1, 2], [0, 2, 1],
      [1, 0, 2], [1, 2, 0],
      [2, 0, 1], [2, 1, 0],
    ];
    const snapshot = (order: number[]) => {
      const res = analyzeAllGroupLocations(order.map(i => items[i]));
      const bySurah = new Map<number, string>();
      for (const r of res) {
        bySurah.set(
          r.location.surahNumber,
          JSON.stringify({
            sharedCount: r.sharedCount,
            diffCount: r.diffCount,
            additionsCount: r.additionsCount,
            tokens: r.tokens.map(t => ({
              text: t.text,
              kind: t.kind,
              status: t.status,
              matchKind: t.matchKind,
              matchReason: t.matchReason,
            })),
          })
        );
      }
      return bySurah;
    };

    const baseline = snapshot(perms[0]);
    // Every body in the cluster must be shared + letter_identity identically
    const base1 = JSON.parse(baseline.get(1)!);
    const base2 = JSON.parse(baseline.get(2)!);
    const base3 = JSON.parse(baseline.get(3)!);
    assert.strictEqual(base1.tokens[0].matchKind, 'letter_identity');
    assert.strictEqual(base2.tokens[0].matchKind, 'letter_identity');
    assert.strictEqual(base3.tokens[0].status, 'added');
    assert.strictEqual(base3.tokens[1].matchKind, 'letter_identity');

    for (const p of perms.slice(1)) {
      const snap = snapshot(p);
      for (const surah of [1, 2, 3]) {
        assert.strictEqual(
          snap.get(surah),
          baseline.get(surah),
          `Permutation [${p.join(',')}] changed result for surah ${surah}`
        );
      }
    }
  });

  test('7. Pairwise alignment on Hafs 4:77 vs 4:66 aligns أَشَدَّ with body of وَأَشَدَّ', () => {
    const h477 = createQuranLocation(hafs, 4, 77)!;
    const h466 = createQuranLocation(hafs, 4, 66)!;

    const pair = comparePairLocations(h477, h466);
    const ashadd77 = pair.tokensA.find(t => t.normalized === 'اشد');
    const waw66 = pair.tokensB.find((t, idx) => t.kind === 'waw_prefix' && pair.tokensB[idx + 1]?.normalized === 'اشد');
    const ashadd66 = pair.tokensB.find(t => t.kind === 'word_body' && t.normalized === 'اشد');

    assert.ok(ashadd77 && waw66 && ashadd66);
    assert.strictEqual(ashadd77.status, 'shared');
    assert.strictEqual(ashadd66.status, 'shared');
    assert.strictEqual(waw66.status, 'added');

    const vis = buildPairVisualDiff(h477, h466);
    assert.strictEqual(vis.wordsA.find(w => w.text === 'أَشَدَّ')?.role, 'shared');
    assert.strictEqual(vis.wordsB.find(w => w.text === 'أَشَدَّ')?.role, 'shared');
    assert.strictEqual(h466.textUthmani.slice(ashadd66.start!, ashadd66.end!), 'أَشَدَّ');
  });

  test('8. Discovery unifies hamza/alif/diacritics while preserving raw textUthmani; pair & parallel exports expose metadata', () => {
    // Discovery unifies إِنَّ / أَنَّ / اَشَدُّ / أَشَدَّ / كِتَابٌ / كِتَابٍ
    const synthetic = makeCorpus([
      { surah: 1, verse: 1, text: 'إِنَّ أَشَدُّ كِتَابٌ عَلَيْهِمْ' },
      { surah: 2, verse: 1, text: 'أَنَّ اشد كِتَابٍ عَلَيْهِمْ' },
    ]);
    const synDisc = discoverCorpusMutashabihat(synthetic, 4, 4, 10);
    assert.ok(synDisc.groups.length >= 1, 'Discovery must group phrases matching by unified letter identity');
    assert.strictEqual(synDisc.groups[0].occurrences[0].textUthmani, 'إِنَّ أَشَدُّ كِتَابٌ عَلَيْهِمْ');
    assert.strictEqual(synDisc.groups[0].occurrences[1].textUthmani, 'أَنَّ اشد كِتَابٍ عَلَيْهِمْ');

    // Discovery on real Hafs surahs 1–2 preserves verbatim textUthmani
    const discovered = discoverCorpusMutashabihat(hafs.slice(0, 2));
    for (const g of discovered.groups.slice(0, 15)) {
      for (const occ of g.occurrences) {
        const ayah = hafs
          .find(s => s.number === occ.surahNumber)!
          .ayahs.find(a => a.numberInSurah === occ.verseNumber)!;
        assert.strictEqual(occ.textUthmani, ayah.textUthmani);
      }
    }

    const group: MutashabihatGroup = {
      id: 'unified_export_test',
      title: 'اختبار تصدير هوية الحروف والبادئات',
      commonPhrase: 'أَشَدُّ',
      category: 'exact',
      source: 'user',
      isApproved: true,
      surahs: [1, 2, 3],
      occurrences: [
        loc('اَشَدُّ بِٱلْحَقِّ قُوَّةً', 1, 1),
        loc('وَأَشَدُّ وَبِٱلْحَقِّ قُوَّةً', 2, 1),
        loc('فَأَشَدُّ بِٱلْحَقِّ قُوَّةً', 3, 1),
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Parallel export
    const parPayload = buildMutashabihatGroupComparisonExportPayload({
      group,
      viewMode: 'parallel',
      showDiff: true,
      isColoringMode: false,
      palette: DEFAULT_COLOR_PALETTE,
      referenceIndex: 0,
    });
    assert.ok(parPayload.sharedTable);
    const parShared = parPayload.sharedTable!.rows;
    assert.ok(parShared.some(r => r.matchKindLabel === 'تطابق بهوية الحروف (اختلاف رسم/تشكيل)'));
    assert.ok(parShared.some(r => typeof r.matchReason === 'string' && r.matchReason.length > 0));
    assert.ok(parShared.some(r => r.kindLabel === 'باء بادئة'));
    assert.ok(parPayload.diffsTable!.rows.some(r => r.kindLabel === 'فاء بادئة'));
    assert.ok(parPayload.diffsTable!.rows.some(r => r.kindLabel === 'واو بادئة'));

    // Pairwise export
    const pairPayload = buildMutashabihatGroupComparisonExportPayload({
      group,
      viewMode: 'pair',
      pairIndexA: 0,
      pairIndexB: 1,
      showDiff: true,
      isColoringMode: false,
      palette: DEFAULT_COLOR_PALETTE,
      referenceIndex: 0,
    });
    assert.ok(pairPayload.sharedTable);
    assert.ok(pairPayload.sharedTable!.rows.some(r => r.matchKindLabel === 'تطابق بهوية الحروف (اختلاف رسم/تشكيل)'));
    assert.ok(pairPayload.sharedTable!.rows.some(r => typeof r.matchReason === 'string' && r.matchReason.length > 0));
    assert.ok(pairPayload.diffsTable);
    assert.ok(pairPayload.diffsTable!.rows.some(r => r.kindLabel === 'واو بادئة'));

    // Verbatim original text preserved
    assert.strictEqual(parPayload.evidencesTable.rows[0].textUthmani, 'اَشَدُّ بِٱلْحَقِّ قُوَّةً');
    assert.strictEqual(parPayload.evidencesTable.rows[1].textUthmani, 'وَأَشَدُّ وَبِٱلْحَقِّ قُوَّةً');
    assert.strictEqual(parPayload.evidencesTable.rows[2].textUthmani, 'فَأَشَدُّ بِٱلْحَقِّ قُوَّةً');

    const par = buildAnchoredParallelVisualDiff(group.occurrences, 0);
    assert.strictEqual(par[0][0].matchKind, 'letter_identity');
    assert.ok(par[0][0].title.includes('تطابق هوية الحروف'));
    assert.strictEqual(par[2][0].prefixChar, 'ف');
    assert.strictEqual(par[2][0].role, 'added');
  });

  test('9. Full-corpus UTF-16 offsets and canonical waw counts remain unchanged (Hafs 8483 / Warsh 8457)', () => {
    for (const [label, corpus, expectedSplit, expectedUnsplit] of [
      ['Hafs', hafs, 8483, 1591],
      ['Warsh', warsh, 8457, 1613],
    ] as const) {
      let wawPrefixUnits = 0;
      let wawSplit = 0;
      let wawUnsplit = 0;
      let badSlices = 0;

      for (const surah of corpus) {
        for (const ayah of surah.ayahs) {
          const text = ayah.textUthmani;
          const units = buildLogicalComparisonUnits(text);
          for (const u of units) {
            if (text.slice(u.start, u.end) !== u.text) badSlices++;
            if (u.kind === 'waw_prefix') wawPrefixUnits++;
          }
          for (const rawTok of text.trim().split(/\s+/)) {
            const clean = rawTok.replace(/[ۖۗۚۛۜ۝۞۩]/g, '');
            if (!clean || !clean.startsWith('و')) continue;
            const res = analyzeWawToken(clean);
            if (res.wawPrefix) wawSplit++;
            else wawUnsplit++;
          }
        }
      }

      assert.strictEqual(badSlices, 0, `${label}: zero UTF-16 slice mismatches expected`);
      assert.strictEqual(wawPrefixUnits, expectedSplit, `${label}: waw_prefix unit count must stay ${expectedSplit}`);
      assert.strictEqual(wawSplit, expectedSplit, `${label}: analyzeWawToken split count must stay ${expectedSplit}`);
      assert.strictEqual(wawUnsplit, expectedUnsplit, `${label}: analyzeWawToken unsplit count must stay ${expectedUnsplit}`);
    }
  });

  test('10. Explicit maddah equivalence (آ / أٓ ↔ ءَا) without global alif collapsing or false matches', () => {
    // Core key invariant: normalizeTokenLetterIdentity is NOT altered (آدَم stays 'ادم', ءَادَمَ stays 'اادم')
    assert.strictEqual(normalizeTokenLetterIdentity('آدَم'), 'ادم');
    assert.strictEqual(normalizeTokenLetterIdentity('ادم'), 'ادم');
    assert.strictEqual(normalizeTokenLetterIdentity('ءَادَمَ'), 'اادم');
    assert.strictEqual(hasExplicitMaddahGlyph('آدَم'), true);
    assert.strictEqual(hasExplicitMaddahGlyph('لِأٓدَمَ'), true);
    assert.strictEqual(hasExplicitMaddahGlyph('ءَادَمَ'), false);
    assert.strictEqual(hasExplicitMaddahGlyph('ءَامَنَ'), false);
    assert.strictEqual(hasExplicitMaddahGlyph('ءَآللَّهُ'), false);

    // Positive explicit maddah pairs (both orders — symmetric, base keys differ!)
    const maddahPairs: Array<[string, string]> = [
      ['آدَم', 'ءَادَمَ'],
      ['ءَادَمَ', 'آدَم'],
      ['لِأٓدَمَ', 'لِءَادَمَ'],
      ['لَأٓيَٰتٖ', 'لَءَايَٰتٍۢ'],
      ['جَآءَنَا', 'جَآءَٰنَا'],
    ];
    for (const [a, b] of maddahPairs) {
      const res = compareUnifiedWordUnits(a, b);
      assert.strictEqual(res.matched, true, `Expected explicit maddah match: ${a} ↔ ${b}`);
      assert.strictEqual(res.matchKind, 'letter_identity');
      assert.strictEqual(res.reason, EXPLICIT_MADDAH_MATCH_REASON);
    }

    // جَآءَنَا vs جَآءَنَا already share the same base letter-identity key ('جاانا')
    const jaaDirect = compareUnifiedWordUnits('جَآءَنَا', 'جَآءَنَا');
    assert.strictEqual(jaaDirect.matched, true);
    assert.strictEqual(jaaDirect.matchKind, 'letter_identity');

    // Existing mandatory rule آدَم ↔ ادم remains intact via base key
    const adamUnvoc = compareUnifiedWordUnits('آدَم', 'ادم');
    assert.strictEqual(adamUnvoc.matched, true);
    assert.strictEqual(adamUnvoc.matchKind, 'letter_identity');

    // Pairwise visual & UTF-16 offset preservation on real Warsh 2:33 ↔ Hafs 2:34 (لِأٓدَمَ ↔ لِءَادَمَ)
    const w233 = createQuranLocation(warsh, 2, 33, undefined, false)!;
    const h234 = createQuranLocation(hafs, 2, 34, undefined, false)!;
    const adamPair = comparePairLocations(w233, h234);
    const wAdam = adamPair.tokensA.find(t => t.text === 'لِأٓدَمَ');
    const hAdam = adamPair.tokensB.find(t => t.text === 'لِءَادَمَ');
    assert.ok(wAdam && hAdam, 'Expected لِأٓدَمَ and لِءَادَمَ in Warsh 2:33 and Hafs 2:34');
    assert.strictEqual(wAdam.status, 'shared');
    assert.strictEqual(hAdam.status, 'shared');
    assert.strictEqual(wAdam.matchKind, 'letter_identity');
    assert.strictEqual(wAdam.matchReason, EXPLICIT_MADDAH_MATCH_REASON);
    assert.strictEqual(w233.textUthmani.slice(wAdam.start!, wAdam.end!), 'لِأٓدَمَ');
    assert.strictEqual(h234.textUthmani.slice(hAdam.start!, hAdam.end!), 'لِءَادَمَ');

    // Real Warsh 67:9 ↔ Hafs 67:9 (جَآءَنَا ↔ جَآءَنَا)
    const w679 = createQuranLocation(warsh, 67, 9, undefined, false)!;
    const h679 = createQuranLocation(hafs, 67, 9, undefined, false)!;
    const jaaPair = comparePairLocations(w679, h679);
    assert.strictEqual(jaaPair.tokensA.find(t => t.text === 'جَآءَنَا')?.status, 'shared');
    assert.strictEqual(jaaPair.tokensB.find(t => t.text === 'جَآءَنَا')?.status, 'shared');

    // Anti-false-positive guards: must NEVER match unrelated pairs
    const forbiddenMatches: Array<[string, string]> = [
      ['ءَامَنَ', 'أَمِنَ'],
      ['ءَامَنَّا', 'أَمْنًۭا'],
      ['ءَاتَى', 'أَتَىٰٓ'],
      ['ءَاتَتْ', 'أَتَتْ'],
      ['ءَاخَرَ', 'أُخَرَ'],
      ['ءَاخِذٌۢ', 'أَخَذَ'],
      ['ءَاثِمٌۭ', 'إِثْمَ'],
      ['ءَاثَرَ', 'أَثَرِ'],
      ['ءَانَسَ', 'إِنسٌۭ'],
      ['ءَالِ', 'إِلْ'],
      ['ءَآللَّهُ', 'ٱللَّهِ'],
      ['ءَأَنتَ', 'أَنتَ'],
      ['ءَادَمَ', 'ادم'],
      ['مَاءَ', 'مَا'],
      ['جَاءَ', 'جَا'],
      ['ءَادَمَ', 'أَدَمَ'],
      ['لِءَادَمَ', 'لَأَدَمَ'],
    ];
    for (const [a, b] of forbiddenMatches) {
      assert.strictEqual(
        compareUnifiedWordUnits(a, b).matched,
        false,
        `False match detected: ${a} ↔ ${b}`
      );
    }

    // Documented pre-existing base-rule invariant (NOT changed by this fix):
    // single codepoint آ (U+0622) maps to 'ا' and combining maddah U+0653 is stripped
    // in normalizeTokenLetterIdentity so آدَم ↔ ادم stays true (with 0 أٓ corpus collisions).
    assert.strictEqual(normalizeTokenLetterIdentity('آخِر'), normalizeTokenLetterIdentity('أُخَر'));
    assert.strictEqual(compareUnifiedWordUnits('ءَاخَرَ', 'أُخَرَ').matched, false);
  });

  test('11. Content-weighted LCS alignment preserves أشد in long Warsh & Hafs verses without regressions', () => {
    // Warsh 2:73 ↔ 4:65: must align اَشَدُّ with body of وَأَشَدَّ (not drop it for 3 function words)
    const w273 = createQuranLocation(warsh, 2, 73, undefined, false)!;
    const w465 = createQuranLocation(warsh, 4, 65, undefined, false)!;
    const p1 = comparePairLocations(w273, w465);
    assert.strictEqual(p1.tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');
    assert.strictEqual(p1.tokensB.find(t => t.kind === 'word_body' && t.normalized === 'اشد')?.status, 'shared');
    const waw465 = p1.tokensB.find((t, idx) => t.kind === 'waw_prefix' && p1.tokensB[idx + 1]?.normalized === 'اشد');
    assert.strictEqual(waw465?.status, 'added');
    assert.strictEqual(w273.textUthmani.slice(p1.tokensA.find(t => t.normalized === 'اشد')!.start!, p1.tokensA.find(t => t.normalized === 'اشد')!.end!), 'اَشَدُّ');

    // Warsh 2:199 ↔ 40:81: must align اَشَدَّ with body of وَأَشَدَّ (not drop it for 4 distant function words)
    const w2199 = createQuranLocation(warsh, 2, 199, undefined, false)!;
    const w4081 = createQuranLocation(warsh, 40, 81, undefined, false)!;
    const p2 = comparePairLocations(w2199, w4081);
    assert.strictEqual(p2.tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');
    assert.strictEqual(p2.tokensB.find(t => t.kind === 'word_body' && t.normalized === 'اشد')?.status, 'shared');
    const waw4081 = p2.tokensB.find((t, idx) => t.kind === 'waw_prefix' && p2.tokensB[idx + 1]?.normalized === 'اشد');
    assert.strictEqual(waw4081?.status, 'added');

    // Warsh 4:76 ↔ 4:65: MUST preserve عليهم + منهم + أشد (regression guard against un-weighted لهم)
    const w476 = createQuranLocation(warsh, 4, 76, undefined, false)!;
    const p3 = comparePairLocations(w476, w465);
    assert.strictEqual(p3.tokensA.find(t => t.normalized === 'عليهم')?.status, 'shared');
    assert.strictEqual(p3.tokensA.find(t => t.normalized === 'منهم')?.status, 'shared');
    assert.strictEqual(p3.tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');
    assert.strictEqual(p3.tokensB.find(t => t.normalized === 'عليهم')?.status, 'shared');
    assert.strictEqual(p3.tokensB.find(t => t.normalized === 'منهم')?.status, 'shared');
    assert.strictEqual(p3.tokensB.find(t => t.kind === 'word_body' && t.normalized === 'اشد')?.status, 'shared');

    // Hafs 4:77 ↔ 4:66: MUST also preserve عليهم + منهم + أشد
    const h477 = createQuranLocation(hafs, 4, 77)!;
    const h466 = createQuranLocation(hafs, 4, 66)!;
    const p4 = comparePairLocations(h477, h466);
    assert.strictEqual(p4.tokensA.find(t => t.normalized === 'عليهم')?.status, 'shared');
    assert.strictEqual(p4.tokensA.find(t => t.normalized === 'منهم')?.status, 'shared');
    assert.strictEqual(p4.tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');

    // Hafs 2:74 ↔ 4:66 & Hafs 2:200 ↔ 40:82: improved alignment keeps أَشَدُّ / أَشَدَّ shared
    const h274 = createQuranLocation(hafs, 2, 74)!;
    assert.strictEqual(comparePairLocations(h274, h466).tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');
    const h2200 = createQuranLocation(hafs, 2, 200)!;
    const h4082 = createQuranLocation(hafs, 40, 82)!;
    assert.strictEqual(comparePairLocations(h2200, h4082).tokensA.find(t => t.normalized === 'اشد')?.status, 'shared');

    // Anti-regression: canonical short/long Hafs pairs remain fully intact
    const h12 = createQuranLocation(hafs, 1, 2)!;
    const h37182 = createQuranLocation(hafs, 37, 182)!;
    assert.strictEqual(comparePairLocations(h12, h37182).tokensA.every(t => t.status === 'shared'), true);
    const h227 = createQuranLocation(hafs, 2, 27)!;
    const h1325 = createQuranLocation(hafs, 13, 25)!;
    assert.ok(comparePairLocations(h227, h1325).tokensA.filter(t => t.status === 'shared').length >= 15);
  });

  test('12. Pairwise, anchored-parallel, and multi-location parity for explicit maddah & non-transitive [ءَادَمَ, آدَم, ادم]', () => {
    const perms3 = [
      [0, 1, 2], [0, 2, 1],
      [1, 0, 2], [1, 2, 0],
      [2, 0, 1], [2, 1, 0],
    ];

    // A) [لِأٓدَمَ, لِءَادَمَ, لِءَادَمَ]: MUST be 'shared' in pairwise, anchored-parallel, AND multi-location
    const adamTriplet = [
      loc('لِأٓدَمَ', 1, 1),
      loc('لِءَادَمَ', 2, 1),
      loc('لِءَادَمَ', 3, 1),
    ];
    for (const p of perms3) {
      const res = analyzeAllGroupLocations(p.map(i => adamTriplet[i]));
      for (const item of res) {
        assert.strictEqual(item.tokens[0].status, 'shared', `Perm [${p}] dropped match for ${item.location.textUthmani}`);
        assert.strictEqual(item.tokens[0].matchKind, 'letter_identity');
        assert.strictEqual(item.tokens[0].matchReason, EXPLICIT_MADDAH_MATCH_REASON);
      }
    }
    const adamPar = buildAnchoredParallelVisualDiff(adamTriplet, 0);
    assert.strictEqual(adamPar[0][0].role, 'shared');
    assert.strictEqual(adamPar[1][0].role, 'shared');
    assert.strictEqual(adamPar[2][0].role, 'shared');

    // B) [ءَادَمَ, آدَم, ادم]: exact non-transitive bridge & 100% permutation invariance
    const bridge = [
      loc('ءَادَمَ', 1, 1),
      loc('آدَم', 2, 1),
      loc('ادم', 3, 1),
    ];
    assert.strictEqual(comparePairLocations(bridge[0], bridge[1]).tokensA[0].status, 'shared');
    assert.strictEqual(comparePairLocations(bridge[1], bridge[2]).tokensA[0].status, 'shared');
    assert.strictEqual(comparePairLocations(bridge[0], bridge[2]).tokensA[0].status, 'substituted');

    let baselineSnap: Map<number, string> | null = null;
    for (const p of perms3) {
      const multi = analyzeAllGroupLocations(p.map(i => bridge[i]));
      const bySurah = new Map(multi.map(m => [m.location.surahNumber, m.tokens[0]]));
      const t0 = bySurah.get(1)!; // ءَادَمَ
      const t1 = bySurah.get(2)!; // آدَم
      const t2 = bySurah.get(3)!; // ادم

      // ءَادَمَ matches آدَم (2/3) — NOT 'added', NOT falsely 'shared' with ادم
      assert.strictEqual(t0.status, 'substituted', `Perm [${p}]: ءَادَمَ should be partial (2/3)`);
      // آدَم directly matches BOTH ءَادَمَ and ادم (3/3)
      assert.strictEqual(t1.status, 'shared', `Perm [${p}]: آدَم should match both`);
      assert.strictEqual(t1.matchKind, 'letter_identity');
      assert.ok(t1.matchReason?.includes(EXPLICIT_MADDAH_MATCH_REASON));
      assert.ok(t1.matchReason?.includes(LETTER_IDENTITY_MATCH_REASON));
      // ادم matches آدَم (2/3) — NOT 'added', NOT falsely bridged to ءَادَمَ
      assert.strictEqual(t2.status, 'substituted', `Perm [${p}]: ادم should be partial (2/3)`);

      const snap = new Map(
        multi.map(m => [
          m.location.surahNumber,
          JSON.stringify({ s: m.tokens[0].status, mk: m.tokens[0].matchKind, mr: m.tokens[0].matchReason }),
        ])
      );
      if (!baselineSnap) baselineSnap = snap;
      else {
        for (const s of [1, 2, 3]) {
          assert.strictEqual(snap.get(s), baselineSnap.get(s), `Order variance on surah ${s} for perm [${p}]`);
        }
      }
    }

    // Anchored parallel visual diff respects direct pairwise match against selected anchor
    const parRef0 = buildAnchoredParallelVisualDiff(bridge, 0); // anchor = ءَادَمَ
    assert.strictEqual(parRef0[0][0].role, 'deleted');
    assert.strictEqual(parRef0[1][0].role, 'shared'); // آدَم matches ءَادَمَ
    assert.strictEqual(parRef0[2][0].role, 'added');  // ادم does NOT match ءَادَمَ

    const parRef1 = buildAnchoredParallelVisualDiff(bridge, 1); // anchor = آدَم
    assert.strictEqual(parRef1[0][0].role, 'shared');
    assert.strictEqual(parRef1[1][0].role, 'shared');
    assert.strictEqual(parRef1[2][0].role, 'shared');

    const parRef2 = buildAnchoredParallelVisualDiff(bridge, 2); // anchor = ادم
    assert.strictEqual(parRef2[0][0].role, 'added');  // ءَادَمَ does NOT match ادم
    assert.strictEqual(parRef2[1][0].role, 'shared'); // آدَم matches ادم
    assert.strictEqual(parRef2[2][0].role, 'deleted');

    // C) Without bridge word [ءَادَمَ, ادم, كِتَابٌ]: zero false matches
    const noBridge = analyzeAllGroupLocations([loc('ءَادَمَ', 1, 1), loc('ادم', 2, 1), loc('كِتَابٌ', 3, 1)]);
    assert.ok(noBridge.every(m => m.tokens[0].status === 'added'));

    // D) Prefix coupling across explicit maddah bodies [وَآدَمَ, وَءَادَمَ, ءَادَمَ]
    const prefixed = analyzeAllGroupLocations([
      loc('وَآدَمَ', 1, 1),
      loc('وَءَادَمَ', 2, 1),
      loc('ءَادَمَ', 3, 1),
    ]);
    assert.strictEqual(prefixed[0].tokens[0].kind, 'waw_prefix');
    assert.strictEqual(prefixed[0].tokens[0].status, 'added');
    assert.strictEqual(prefixed[0].tokens[1].status, 'shared');
    assert.strictEqual(prefixed[0].tokens[1].matchReason, EXPLICIT_MADDAH_MATCH_REASON);
    assert.strictEqual(prefixed[1].tokens[0].kind, 'waw_prefix');
    assert.strictEqual(prefixed[1].tokens[0].status, 'added');
    assert.strictEqual(prefixed[1].tokens[1].status, 'shared');
    assert.strictEqual(prefixed[2].tokens[0].status, 'shared');

    // E) commonPhrase with explicit maddah matches consistently
    const withCommon = analyzeAllGroupLocations([loc('لِأٓدَمَ', 1, 1), loc('لِأٓدَمَ', 2, 1), loc('قَالَ', 3, 1)], 'لِءَادَمَ');
    assert.strictEqual(withCommon[0].tokens[0].status, 'shared');
    assert.strictEqual(withCommon[0].tokens[0].matchReason, EXPLICIT_MADDAH_MATCH_REASON);
    assert.strictEqual(withCommon[2].tokens[0].status, 'added');
  });

  test('13. Contiguity-aware content-weighted LCS protects contiguous phrases while keeping content anchors', () => {
    const sharedBodies = (corpus: QuranSurahCorpus[], s1: number, v1: number, s2: number, v2: number): string[] => {
      const a = createQuranLocation(corpus, s1, v1, undefined, false)!;
      const b = createQuranLocation(corpus, s2, v2, undefined, false)!;
      return comparePairLocations(a, b)
        .tokensA.filter(t => t.status === 'shared' && t.kind !== 'waw_prefix' && t.kind !== 'prefix')
        .map(t => t.normalized);
    };

    // Warsh 6:15 ↔ 39:12: 6-word contiguous phrase must NOT be broken by isolated الله
    const w615 = sharedBodies(warsh, 6, 15, 39, 12);
    assert.deepStrictEqual(w615, ['قل', 'اني', 'امرت', 'ان', 'اكون', 'اول']);

    // Hafs 3:22 ↔ 9:69: 6-word contiguous phrase must stay intact
    const h322 = sharedBodies(hafs, 3, 22, 9, 69);
    assert.deepStrictEqual(h322, ['الذين', 'حبطت', 'اعمالهم', 'فى', 'الدنيا', 'الااخرة']);

    // Hafs 3:72 ↔ 5:93: contiguous على الذين آمنوا must NOT collapse to scattered verbs
    const h372 = sharedBodies(hafs, 3, 72, 5, 93);
    assert.deepStrictEqual(h372, ['على', 'الذين', 'اامنوا']);

    // Hafs 4:69 ↔ 6:53: contiguous عليهم من must stay intact
    const h469 = sharedBodies(hafs, 4, 69, 6, 53);
    assert.deepStrictEqual(h469, ['من', 'الله', 'عليهم', 'من']);

    // Hafs 2:214 ↔ 9:32: contiguous ألا إن must stay intact
    const h2214 = sharedBodies(hafs, 2, 214, 9, 32);
    assert.deepStrictEqual(h2214, ['ان', 'الله', 'الا', 'ان']);

    // Hafs 2:48 ↔ 2:123: preserves شفاعة over repeated لا (12-word run!)
    const h248 = sharedBodies(hafs, 2, 48, 2, 123);
    assert.ok(h248.includes('شفاعة'), 'Expected شفاعة to stay matched in Hafs 2:48 ↔ 2:123');
    assert.strictEqual(h248.length, 15);

    // Hafs 2:136 ↔ 3:52: aligns آمنا بالله ... مسلمون
    const h2136 = sharedBodies(hafs, 2, 136, 3, 52);
    assert.deepStrictEqual(h2136, ['اامنا', 'الله', 'مسلمون']);

    // Prior Warsh/Hafs أشد anchors remain intact
    assert.ok(sharedBodies(warsh, 2, 73, 4, 65).includes('اشد'));
    assert.ok(sharedBodies(warsh, 2, 199, 40, 81).includes('اشد'));
    assert.deepStrictEqual(sharedBodies(warsh, 4, 76, 4, 65), ['عليهم', 'منهم', 'اشد']);
    assert.deepStrictEqual(sharedBodies(hafs, 4, 77, 4, 66), ['عليهم', 'منهم', 'اشد']);
  });
});
