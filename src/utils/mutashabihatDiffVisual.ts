import {
  DiffLogicalUnitKind,
  DiffMatchKind,
  DiffToken,
  DiffTokenStatus,
  QuranLocation,
  UnifiedHighlightRole,
} from '../types/mutashabihat';
import {
  buildLogicalComparisonUnits,
  comparePairLocations,
} from './mutashabihatDiff';
import { formatSurahName } from './arabic';

export type VisualDiffRole = UnifiedHighlightRole;

export interface VisualDiffWord {
  tokenIndex: number;
  unitIndex?: number;
  kind?: DiffLogicalUnitKind;
  prefixChar?: string;
  matchKind?: DiffMatchKind;
  matchReason?: string;
  text: string;
  role: VisualDiffRole;
  /** Exact UTF-16 [start, end) range inside the unmodified textUthmani string */
  start: number;
  end: number;
  /** Informative hover title explaining the relationship */
  title: string;
}

export interface Utf16WordRange {
  tokenIndex: number;
  text: string;
  start: number;
  end: number;
}

export interface PairVisualDiffResult {
  wordsA: VisualDiffWord[];
  wordsB: VisualDiffWord[];
  pairDiff: ReturnType<typeof comparePairLocations>;
}

/**
 * Maps every whitespace-delimited token in textUthmani to its exact UTF-16 [start, end)
 * offsets without modifying, splitting, or re-encoding the authentic Quranic text.
 * Matches tokenizeQuranText(text) 1-to-1.
 */
export function mapUthmaniTokensToUtf16Ranges(textUthmani: string): Utf16WordRange[] {
  if (!textUthmani) return [];
  const ranges: Utf16WordRange[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(textUthmani)) !== null) {
    ranges.push({
      tokenIndex: idx++,
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  return ranges;
}

function formatLocationLabel(loc: QuranLocation): string {
  return `${formatSurahName(loc.surahName)} ${loc.verseNumber}`;
}

function getPrefixLabelAr(kind: DiffLogicalUnitKind, prefixChar?: string): string {
  if (kind === 'waw_prefix' || prefixChar === 'و') return 'واو بادئة';
  if (kind === 'prefix') {
    if (prefixChar === 'ف') return 'فاء بادئة';
    if (prefixChar === 'ب') return 'باء بادئة';
    if (prefixChar === 'ك') return 'كاف بادئة';
    if (prefixChar === 'ل') return 'لام بادئة';
    return 'بادئة متصلة';
  }
  if (kind === 'word_body') return 'جسم الكلمة';
  return '';
}

function buildDiffTitle(
  kind: DiffLogicalUnitKind,
  status: DiffTokenStatus,
  isReference: boolean,
  partnerLabel?: string,
  partnerWord?: string,
  prefixChar?: string,
  matchKind?: DiffMatchKind,
  matchReason?: string
): string {
  const isPrefix = kind === 'waw_prefix' || kind === 'prefix';
  const unitLabel = getPrefixLabelAr(kind, prefixChar);

  if (status === 'shared') {
    if (matchKind === 'letter_identity') {
      const reasonSuffix = matchReason ? ` — ${matchReason}` : '';
      return kind === 'word_body'
        ? `جسم الكلمة مشترك بتطابق هوية الحروف${reasonSuffix}`
        : `لفظ مشترك بتطابق هوية الحروف${reasonSuffix}`;
    }
    if (isPrefix) return `${unitLabel} مشتركة مطابقة`;
    return kind === 'word_body' ? 'جسم الكلمة مشترك مطابق' : 'لفظ مشترك مطابق';
  }

  const prefixLabel = isPrefix ? `${unitLabel} ` : kind === 'word_body' ? 'جسم كلمة ' : '';
  const presentWord = isPrefix ? 'موجودة' : 'موجود';
  const absentWord = isPrefix ? 'غائبة' : 'غائب';
  const deletedWord = isPrefix ? 'محذوفة' : 'محذوف';
  const addedWord = isPrefix ? 'زائدة' : 'زائد';

  if (status === 'deleted' || (isReference && (status === 'added' || status === 'substituted'))) {
    if (status === 'substituted' && partnerWord) {
      return partnerLabel
        ? `${prefixLabel}${presentWord} في الآية المرجعية و${absentWord} عن ${partnerLabel} (ورد بدله: «${partnerWord}»)`
        : `${prefixLabel}${presentWord} في الآية المرجعية و${absentWord} عن الآية المقارنة (ورد بدله: «${partnerWord}»)`;
    }
    return partnerLabel
      ? `${prefixLabel}${presentWord} في الآية المرجعية و${deletedWord} من ${partnerLabel}`
      : `${prefixLabel}${presentWord} في الآية المرجعية و${deletedWord} من الآية المقارنة`;
  }

  if (status === 'substituted' && partnerWord) {
    return partnerLabel
      ? `${prefixLabel}${addedWord} في الآية المقارنة و${absentWord} عن ${partnerLabel} (ورد بدل: «${partnerWord}»)`
      : `${prefixLabel}${addedWord} في الآية المقارنة و${absentWord} عن الآية المرجعية (ورد بدل: «${partnerWord}»)`;
  }
  return partnerLabel
    ? `${prefixLabel}${addedWord} عن الآية المرجعية (${partnerLabel})`
    : `${prefixLabel}${addedWord} عن الآية المرجعية`;
}

function mapComparedTokensToVisualWords(
  textUthmani: string,
  tokens: DiffToken[],
  isReference: boolean,
  partnerLabel?: string
): VisualDiffWord[] {
  const fallbackRanges = mapUthmaniTokensToUtf16Ranges(textUthmani);
  const results: VisualDiffWord[] = [];

  for (const tok of tokens) {
    let start: number;
    let end: number;
    let text: string;

    if (typeof tok.start === 'number' && typeof tok.end === 'number' && tok.end > tok.start) {
      start = tok.start;
      end = tok.end;
      text = textUthmani.slice(start, end);
    } else {
      const range = fallbackRanges[tok.tokenIndex];
      if (!range) continue;
      start = range.start;
      end = range.end;
      text = range.text;
    }

    let role: VisualDiffRole | null = null;
    if (tok.status === 'shared') {
      role = 'shared';
    } else if (tok.status === 'deleted') {
      role = 'deleted';
    } else if (tok.status === 'added' || tok.status === 'substituted') {
      role = isReference ? 'deleted' : 'added';
    }

    if (!role) continue;

    const kind: DiffLogicalUnitKind = tok.kind || 'word';
    results.push({
      tokenIndex: tok.tokenIndex,
      unitIndex: tok.unitIndex,
      kind,
      prefixChar: tok.prefixChar,
      matchKind: tok.matchKind,
      matchReason: tok.matchReason,
      text,
      role,
      start,
      end,
      title: buildDiffTitle(
        kind,
        tok.status,
        isReference,
        partnerLabel,
        tok.partnerWord,
        tok.prefixChar,
        tok.matchKind,
        tok.matchReason
      ),
    });
  }

  return results;
}

/**
 * Pairwise visual diff mapping (Option A):
 * locA is treated as the reference verse; locB is compared against locA.
 * Emits independent VisualDiffWord spans for detached waw prefixes and their word bodies,
 * while excluding zero-normalized waqf marks.
 */
export function buildPairVisualDiff(
  locA: QuranLocation,
  locB: QuranLocation
): PairVisualDiffResult {
  const pairDiff = comparePairLocations(locA, locB);
  const labelA = formatLocationLabel(locA);
  const labelB = formatLocationLabel(locB);

  return {
    wordsA: mapComparedTokensToVisualWords(locA.textUthmani, pairDiff.tokensA, true, labelB),
    wordsB: mapComparedTokensToVisualWords(locB.textUthmani, pairDiff.tokensB, false, labelA),
    pairDiff,
  };
}

/**
 * Parallel visual diff mapping anchored to a configurable reference verse (default: occurrences[0]):
 * - Every other verse (idx !== safeRefIndex) is compared pairwise against occurrences[safeRefIndex].
 * - For the reference verse, per-logical-unit statuses across all pairwise comparisons are merged
 *   deterministically into a SINGLE non-overlapping role within the 3 unified criteria:
 *     1) 'deleted' if absent from at least one compared verse (omitted or replaced)
 *     2) else 'shared' if matched across all compared verses
 * - Detached waw prefixes and word bodies are tracked independently by `unitIndex`,
 *   while waqf marks are excluded from diff highlighting.
 */
export function buildAnchoredParallelVisualDiff(
  occurrences: QuranLocation[],
  referenceIndex = 0
): VisualDiffWord[][] {
  if (!occurrences || occurrences.length < 2) {
    return [];
  }

  const safeRefIndex =
    Number.isInteger(referenceIndex) && referenceIndex >= 0 && referenceIndex < occurrences.length
      ? referenceIndex
      : 0;

  const refLoc = occurrences[safeRefIndex];
  const refUnits = buildLogicalComparisonUnits(refLoc.textUthmani);
  const refLabel = formatLocationLabel(refLoc);

  interface RefUnitAccumulator {
    deletedIn: string[];
    replacedIn: Array<{ partnerWord: string; verseLabel: string }>;
    statuses: DiffTokenStatus[];
    hasLetterIdentityMatch: boolean;
    matchReasons: string[];
  }

  const refAccumulators: RefUnitAccumulator[] = refUnits.map(() => ({
    deletedIn: [],
    replacedIn: [],
    statuses: [],
    hasLetterIdentityMatch: false,
    matchReasons: [],
  }));

  const perLocationWords: VisualDiffWord[][] = new Array(occurrences.length);

  for (let idx = 0; idx < occurrences.length; idx++) {
    if (idx === safeRefIndex) continue;

    const targetLoc = occurrences[idx];
    const targetLabel = formatLocationLabel(targetLoc);
    const pair = comparePairLocations(refLoc, targetLoc);

    perLocationWords[idx] = mapComparedTokensToVisualWords(
      targetLoc.textUthmani,
      pair.tokensB,
      false,
      refLabel
    );

    for (const tokA of pair.tokensA) {
      const accIdx = typeof tokA.unitIndex === 'number' ? tokA.unitIndex : -1;
      const acc = accIdx >= 0 ? refAccumulators[accIdx] : undefined;
      if (!acc) continue;
      acc.statuses.push(tokA.status);
      if (tokA.status === 'shared' && tokA.matchKind === 'letter_identity') {
        acc.hasLetterIdentityMatch = true;
        if (tokA.matchReason && !acc.matchReasons.includes(tokA.matchReason)) {
          acc.matchReasons.push(tokA.matchReason);
        }
      }
      if (tokA.status === 'added' || tokA.status === 'deleted') {
        acc.deletedIn.push(targetLabel);
      } else if (tokA.status === 'substituted') {
        acc.replacedIn.push({
          partnerWord: tokA.partnerWord || '',
          verseLabel: targetLabel,
        });
      }
    }
  }

  perLocationWords[safeRefIndex] = refUnits.map((unit, uIdx) => {
    const acc = refAccumulators[uIdx];
    const isPrefix = unit.kind === 'waw_prefix' || unit.kind === 'prefix';
    const unitLabel = getPrefixLabelAr(unit.kind, unit.prefixChar);
    const prefixLabel = isPrefix || unit.kind === 'word_body' ? `${unitLabel}: ` : '';

    if (acc.deletedIn.length > 0 || acc.replacedIn.length > 0) {
      const parts: string[] = [];
      if (acc.deletedIn.length > 0) {
        parts.push(`${prefixLabel}محذوف من: ${acc.deletedIn.join('، ')}`);
      }
      if (acc.replacedIn.length > 0) {
        parts.push(
          `${prefixLabel}غائب عن: ${acc.replacedIn
            .map((s) => (s.partnerWord ? `${s.verseLabel} (ورد بدله: «${s.partnerWord}»)` : s.verseLabel))
            .join('، ')}`
        );
      }
      return {
        tokenIndex: unit.tokenIndex,
        unitIndex: unit.unitIndex,
        kind: unit.kind,
        prefixChar: unit.prefixChar,
        text: unit.text,
        role: 'deleted',
        start: unit.start,
        end: unit.end,
        title: parts.join(' · '),
      };
    }

    const matchKind: DiffMatchKind = acc.hasLetterIdentityMatch ? 'letter_identity' : 'exact';
    const matchReason = acc.matchReasons.length > 0 ? acc.matchReasons.join('؛ ') : undefined;
    let title: string;
    if (matchKind === 'letter_identity') {
      const reasonSuffix = matchReason ? ` — ${matchReason}` : '';
      title =
        unit.kind === 'word_body'
          ? `جسم الكلمة مشترك في جميع المواضع (تطابق هوية الحروف${reasonSuffix})`
          : `لفظ مشترك في جميع المواضع (تطابق هوية الحروف${reasonSuffix})`;
    } else {
      title = isPrefix
        ? `${unitLabel} مشتركة في جميع المواضع`
        : unit.kind === 'word_body'
          ? 'جسم الكلمة مشترك في جميع المواضع'
          : 'لفظ مشترك مطابق في جميع المواضع';
    }

    return {
      tokenIndex: unit.tokenIndex,
      unitIndex: unit.unitIndex,
      kind: unit.kind,
      prefixChar: unit.prefixChar,
      matchKind,
      matchReason,
      text: unit.text,
      role: 'shared',
      start: unit.start,
      end: unit.end,
      title,
    };
  });

  return perLocationWords;
}
