import {
  QuranLocation,
  DiffToken,
  DiffLogicalUnitKind,
  DiffMatchKind,
  LocationDiffAnalysis,
  DiffTokenStatus,
} from '../types/mutashabihat';
import {
  analyzeAttachedPrefixes,
  compareUnifiedWordUnits,
  expandExplicitMaddahKey,
  hasExplicitMaddahGlyph,
  normalizeTokenLetterIdentity,
  type PrefixAnalysisConfidence,
} from './arabicPrefixAnalyzer';

export { normalizeTokenLetterIdentity, compareUnifiedWordUnits, hasExplicitMaddahGlyph, expandExplicitMaddahKey };

/**
 * Explicit list of verified non-lexical Quranic marks present in Hafs / Warsh corpora
 * that should be excluded from word alignment and diff highlight spans ONLY when standalone
 * or trailing (never mutating textUthmani):
 * - U+06D6 (ۖ)  صَلى / فاصلة وقف ورش (also precedes U+06E9 in Warsh sajdah tokens)
 * - U+06D7 (ۗ)  قَلى
 * - U+06D8 (ۘ)  ميم الوقف اللازم
 * - U+06D9 (ۙ)  لا (عدم الوقف)
 * - U+06DA (ۚ)  جيم الوقف الجائز
 * - U+06DB (ۛ)  تعانق الوقف
 * - U+06DC (ۜ)  علامة السكت عند استقلالها (تبقى محفوظة وسط الكلمة في 2:245 و7:69)
 * - U+06DE (۞)  بداية ربع الحزب
 * - U+06E9 (۩)  موضع السجدة
 *
 * Intentionally excludes U+0610–U+061A (0 occurrences; U+0618–U+061A are small vowel marks)
 * and U+06DD (0 occurrences in both corpora).
 */
export const NON_LEXICAL_TRAILING_MARKS = [
  '\u06D6',
  '\u06D7',
  '\u06D8',
  '\u06D9',
  '\u06DA',
  '\u06DB',
  '\u06DC',
  '\u06DE',
  '\u06E9',
] as const;

const TRAILING_WAQF_MARKS_RE = new RegExp(`[${NON_LEXICAL_TRAILING_MARKS.join('')}]+$`);

export interface LogicalComparisonUnit {
  /** Verbatim slice from raw textUthmani */
  text: string;
  /** Unified letter-identity comparison key (strictly non-empty) */
  normalized: string;
  /** Role of this unit within its parent whitespace token */
  kind: DiffLogicalUnitKind;
  /** Attached prefix character when kind is 'waw_prefix' or 'prefix' (و/ف/ب/ك/ل) */
  prefixChar?: string;
  /** 0-indexed parent whitespace token index (matches /\S+/g) */
  tokenIndex: number;
  /** 0-indexed position in the filtered logical unit stream */
  unitIndex: number;
  /** Exact UTF-16 [start, end) offset inside unmodified textUthmani */
  start: number;
  end: number;
  /** Exact UTF-16 [start, end) offset of the full parent lexical word (without trailing waqf) */
  parentStart: number;
  parentEnd: number;
  /** True when the parent token had an initial Waw prefix detached */
  hasDetachedWaw: boolean;
  /** True when the parent token had any attached prefix detached (و/ف/ب/ك/ل) */
  hasDetachedPrefix: boolean;
  /** Linguistic evidence code from the unified prefix analyzer */
  evidence?: string;
  /** Confidence tier from the unified prefix analyzer */
  confidence?: PrefixAnalysisConfidence;
}

export function isDetachedPrefixKind(kind?: DiffLogicalUnitKind): boolean {
  return kind === 'waw_prefix' || kind === 'prefix';
}

/**
 * الطبقة الثانية: التطبيع المحافظ (Conservative Normalization)
 * المفتاح المعتمد للمقارنة النصية الدقيقة ومحاذاة التوكنات (LCS Diffing)
 * 
 * القواعد الصارمة:
 * 1. الحفاظ الصارم على هوية التاء المربوطة (ة) ومنع تحويلها إلى هاء (ه).
 * 2. الحفاظ الصارم على تمييز صور الهمزات (ء، أ، إ، آ، ؤ، ئ) لمنع مساواة كان بكأن وبدا ببدأ وسئل بسيل.
 * 3. الحفاظ على الفرق بين الألف المقصورة (ى) والياء (ي).
 * 4. إزالة الكشيدة/التطويل (\u0640).
 * 5. معالجة الهمزة العثمانية المركبة فوق الكشيدة أو النبرة (ـ\u0654 -> ئ).
 * 6. معالجة الألف الخنجرية (\u0670): على الياء/المقصورة تؤكد المقصورة دون تكرار (موسىٰ -> موسى)، وفي وسط الكلمة تعيد الألف المعجمية (كِتَٰب -> كتاب، ٱلصَّٰبِـِٔينَ -> الصابئين).
 * 7. تحويل همزة الوصل (\u0671) إلى ألف مجردة (ا).
 * 8. تجريد التشكيل والرموز المصحفية والتنوين وعلامات الوقف والضبط.
 */
export function normalizeTokenConservative(token: string): string {
  if (!token) return '';
  return token
    .replace(/[\uFEFF\u200B-\u200D]/g, '')
    .replace(/[ۖۗۚۛۜ۝۞۩]/g, '')
    .replace(/[.,/#!$%^&*;:{}=\-_~()؟،؛«»"'\uFD3E\uFD3F]/g, '')
    // معالجة الهمزة المركبة فوق الكشيدة العثمانية إلى همزة على نبرة
    .replace(/ـ\u0654/g, 'ئ')
    // إزالة الكشيدة والتطويل
    .replace(/\u0640/g, '')
    // الألف الخنجرية على الياء أو الألف المقصورة تؤكد بقاء المقصورة
    .replace(/([ىي])\u0670/g, '$1')
    // الألف الخنجرية في متن الكلمات لتمثيل الألف المعجمية الصحيحة
    .replace(/\u0670/g, 'ا')
    // همزة الوصل
    .replace(/\u0671/g, 'ا')
    // تجريد حركات التشكيل والتنوين وعلامات الضبط المصحفي
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\uFE70-\uFEFF\u0610-\u061A]/g, '')
    .trim();
}

/**
 * الطبقة الثالثة: التطبيع الموسع (Expanded Search Normalization)
 * مخصصة حصراً لعمليات البحث والاستكشاف الميسر، ولا تستخدم بمفردها لإثبات تطابق لفظي
 */
export function normalizeTokenExpanded(token: string): { normalized: string; transformations: string[] } {
  if (!token) return { normalized: '', transformations: [] };
  const conservative = normalizeTokenConservative(token);
  const transformations: string[] = [];
  let exp = conservative;

  // 1. توحيد التاء المربوطة بالهاء
  if (exp.includes('ة')) {
    exp = exp.replace(/ة/g, 'ه');
    transformations.push('توحيد التاء المربوطة بالهاء (ة -> ه)');
  }

  // 2. توحيد سائر أشكال الهمزات
  if (/[أإآءؤئ]/.test(exp)) {
    exp = exp
      .replace(/[أإآء]/g, 'ا')
      .replace(/ئ/g, 'ي')
      .replace(/ؤ/g, 'و');
    transformations.push('توحيد صور الهمزات للألف والياء والواو');
  }

  // 3. توحيد الألف المقصورة والياء
  if (exp.includes('ى')) {
    exp = exp.replace(/ى/g, 'ي');
    transformations.push('توحيد الألف المقصورة والياء (ى -> ي)');
  }

  return { normalized: exp.trim(), transformations };
}

/**
 * مفتاح المقارنة الموحد المعتمد في MutashabihatLab — يعتمد على هوية الحروف الأساسية
 * (تجاهل التشكيل والوقف والرسم العثماني غير المؤثر، وتوحيد جميع صور الألف والهمزة،
 * مع الحفاظ على ة≠ه وى≠ي وو≠ؤ وترتيب الحروف).
 */
export function normalizeTokenForComparison(token: string): string {
  return normalizeTokenLetterIdentity(token);
}

/**
 * Split Uthmani text into words while keeping authentic Quranic glyphs
 */
export function tokenizeQuranText(text: string): string[] {
  if (!text) return [];
  return text.trim().split(/\s+/).filter(Boolean);
}

/**
 * Builds non-destructive logical comparison units from unmodified textUthmani:
 * 1. Standalone waqf/sajdah/symbol tokens (normalizeTokenConservative length === 0) are EXCLUDED
 *    from alignment and diff highlighting while remaining verbatim in textUthmani.
 * 2. Trailing glued waqf/sajdah marks (e.g. Warsh وَوَحْيِنَاۖ or يَسْجُدُونَۖ۩) are excluded from the
 *    comparison/highlight span without altering the source text.
 * 3. Uses `analyzeAttachedPrefixes` as the SINGLE source of truth for detached prefixes (و/ف/ب/ك/ل).
 *    - Preserves `kind: 'waw_prefix'` strictly for initial Waw (canonical count parity).
 *    - Uses `kind: 'prefix'` (with `prefixChar`) for `ف`, `ب`, `ك`, `ل`.
 *    - Keeps unsplit words intact as `kind: 'word'`.
 * 4. Every unit's [start, end) range satisfies `textUthmani.slice(start, end) === unit.text`.
 */
export function buildLogicalComparisonUnits(textUthmani: string): LogicalComparisonUnit[] {
  if (!textUthmani) return [];
  const units: LogicalComparisonUnit[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = regex.exec(textUthmani)) !== null) {
    const rawToken = match[0];
    const tokStart = match.index;
    const currentTokenIdx = tokenIndex++;

    // Exclude standalone waqf marks, sajdah symbols, and pure non-lexical symbols
    const rawNorm = normalizeTokenLetterIdentity(rawToken);
    if (rawNorm.length === 0) {
      continue;
    }

    // Trim glued trailing waqf/sajdah marks from the comparison & highlight span only
    const lexicalText = rawToken.replace(TRAILING_WAQF_MARKS_RE, '');
    const lexicalNorm = lexicalText === rawToken ? rawNorm : normalizeTokenLetterIdentity(lexicalText);
    if (lexicalText.length === 0 || lexicalNorm.length === 0) {
      continue;
    }

    const parentStart = tokStart;
    const parentEnd = tokStart + lexicalText.length;

    const analysis = analyzeAttachedPrefixes(lexicalText);
    if (analysis.hasPrefix && analysis.segments.length >= 2) {
      const reconstructed = analysis.segments.map(s => s.text).join('');
      const allNonEmpty = analysis.segments.every(
        s => s.text.length > 0 && normalizeTokenLetterIdentity(s.text).length > 0
      );
      if (reconstructed === lexicalText && allNonEmpty) {
        for (const seg of analysis.segments) {
          const segStart = parentStart + seg.start;
          const segEnd = parentStart + seg.end;
          units.push({
            text: seg.text,
            normalized: normalizeTokenLetterIdentity(seg.text),
            kind: seg.kind,
            prefixChar: seg.prefixChar,
            tokenIndex: currentTokenIdx,
            unitIndex: units.length,
            start: segStart,
            end: segEnd,
            parentStart,
            parentEnd,
            hasDetachedWaw: analysis.hasDetachedWaw,
            hasDetachedPrefix: true,
            evidence: seg.evidence,
            confidence: seg.confidence,
          });
        }
        continue;
      }
    }

    units.push({
      text: lexicalText,
      normalized: lexicalNorm,
      kind: 'word',
      tokenIndex: currentTokenIdx,
      unitIndex: units.length,
      start: parentStart,
      end: parentEnd,
      parentStart,
      parentEnd,
      hasDetachedWaw: false,
      hasDetachedPrefix: false,
      evidence: analysis.segments[0]?.evidence,
      confidence: analysis.segments[0]?.confidence,
    });
  }

  return units;
}

const CONTENT_MATCH_SCORE = 1_000_000;
const FUNCTION_MATCH_SCORE = 400_000;
const CONTIGUITY_BONUS = 700_000;
const MAX_PROXIMITY_PENALTY = 200;

/**
 * Closed-class function words (prepositions, particles, pronouns, auxiliaries, and
 * preposition+pronoun cliticized forms) used strictly for LCS alignment weighting.
 * Kept local to mutashabihatDiff.ts to avoid circular imports with mutashabihatEngine.ts.
 *
 * Weighting invariants:
 * - 1 isolated content word (1_000_000) > 2 scattered function words (800_000)
 * - 1 contiguous function word extending a phrase (400_000 + 700_000 = 1_100_000)
 *   > 1 isolated content word (1_000_000)
 * Does NOT affect matching eligibility.
 */
const ALIGNMENT_FUNCTION_WORDS = new Set<string>(
  [
    // Core prepositions & particles
    'في', 'فى', 'من', 'عن', 'على', 'الى', 'ان', 'ما', 'لا', 'لم', 'لن', 'لو', 'او', 'ام',
    'بل', 'ثم', 'قد', 'كل', 'اذا', 'اذ', 'الا', 'حتى', 'كي', 'غير', 'سوى', 'بين', 'عند',
    'لدى', 'مع', 'منذ', 'رب', 'بلى', 'نعم', 'هلا', 'لولا', 'لوما', 'كما', 'مما', 'عما', 'فيما', 'بما',
    // Pronouns & demonstratives / relatives
    'هو', 'هي', 'هم', 'هن', 'هما', 'انت', 'انتم', 'انتن', 'انتما', 'انا', 'نحن',
    'هذا', 'هذه', 'هذان', 'هتين', 'هؤلاء', 'ذلك', 'ذلكم', 'تلك', 'اولئك', 'اولائك',
    'الذي', 'التي', 'الذين', 'اللاتي', 'اللائي', 'اللذين', 'من', 'ما',
    // Auxiliaries
    'كان', 'كانت', 'كانوا', 'كنت', 'كنتم', 'كنا', 'يكون', 'تكون', 'نكون', 'يكن', 'تكن',
    // Preposition + pronoun forms (critical to prevent e.g. لهم from outweighing عليهم + منهم)
    'لي', 'لك', 'له', 'لها', 'لهم', 'لكم', 'لنا', 'لهن', 'لهما', 'لكما',
    'بي', 'بك', 'به', 'بها', 'بهم', 'بكم', 'بنا', 'بهن', 'بهما',
    'مني', 'منك', 'منه', 'منها', 'منهم', 'منكم', 'منا', 'منهن', 'منهما',
    'عني', 'عنك', 'عنه', 'عنها', 'عنهم', 'عنكم', 'عنا', 'عنهن',
    'في', 'فينا', 'فيك', 'فيه', 'فيها', 'فيهم', 'فيكم', 'فيهن', 'فيهما',
    'علي', 'عليك', 'عليه', 'عليها', 'عليهم', 'عليكم', 'علينا', 'عليهن', 'عليهما',
    'الي', 'اليك', 'اليه', 'اليها', 'اليهم', 'اليكم', 'الينا', 'اليهن', 'اليهما',
    'معي', 'معك', 'معه', 'معها', 'معهم', 'معكم', 'معنا',
    'عندي', 'عندك', 'عنده', 'عندها', 'عندهم', 'عندكم', 'عندنا',
    'بينهم', 'بينكم', 'بيننا', 'بينهما', 'بينها', 'بينه',
    // Common particle + pronoun forms
    'اني', 'انك', 'انه', 'انها', 'انهم', 'انكم', 'انا', 'اننا', 'انما',
  ].map(w => normalizeTokenLetterIdentity(w))
);

function isAlignmentFunctionWord(identityKey: string): boolean {
  return ALIGNMENT_FUNCTION_WORDS.has(identityKey);
}

function toDiffToken(
  unit: LogicalComparisonUnit,
  status: DiffTokenStatus,
  symbolTag: string,
  partnerWord?: string,
  matchKind?: DiffMatchKind,
  matchReason?: string
): DiffToken {
  const tok: DiffToken = {
    text: unit.text,
    normalized: unit.normalized,
    status,
    tokenIndex: unit.tokenIndex,
    unitIndex: unit.unitIndex,
    kind: unit.kind,
    ownerTokenIndex: unit.tokenIndex,
    start: unit.start,
    end: unit.end,
    symbolTag,
  };
  if (unit.prefixChar !== undefined) {
    tok.prefixChar = unit.prefixChar;
  }
  if (partnerWord !== undefined) {
    tok.partnerWord = partnerWord;
  }
  if (matchKind !== undefined) {
    tok.matchKind = matchKind;
  }
  if (matchReason !== undefined) {
    tok.matchReason = matchReason;
  }
  return tok;
}

interface BodyAlignmentResult {
  matchedPairs: Map<number, { partnerUnitIndex: number; matchKind: DiffMatchKind; matchReason?: string }>;
  matchedPairsB: Map<number, { partnerUnitIndex: number; matchKind: DiffMatchKind; matchReason?: string }>;
  bodyStatusA: Map<number, DiffToken>;
  bodyStatusB: Map<number, DiffToken>;
}

/**
 * Body-anchored unified LCS alignment between lexical word units (`word` and `word_body`).
 * Detached prefixes (`waw_prefix`, `prefix`) are NEVER aligned as standalone words —
 * they are resolved strictly relative to their owning `word_body` after body alignment.
 *
 * Uses the SINGLE unified letter-identity match rule (including explicit maddah `آ`/`أٓ`
 * equivalence via `compareUnifiedWordUnits`).
 *
 * Scoring hierarchy:
 * - Content words (`CONTENT_MATCH_SCORE = 1_000_000`) outweigh scattered function words
 *   (`FUNCTION_MATCH_SCORE = 400_000`) so scattered particles cannot displace content anchors
 *   like `أشد` in long Warsh/Hafs verses.
 * - `CONTIGUITY_BONUS = 700_000` rewards extending an immediately adjacent body match
 *   (`(i-1, j-1)`), so a contiguous phrase (`400k + 700k = 1.1M`) is never broken by an
 *   isolated distant content word (`1.0M`).
 * - Proximity penalty (`MAX_PROXIMITY_PENALTY = 200`) acts strictly as a tie-breaker.
 */
function alignLexicalBodyUnits(
  bodiesA: LogicalComparisonUnit[],
  bodiesB: LogicalComparisonUnit[]
): BodyAlignmentResult {
  const m = bodiesA.length;
  const n = bodiesB.length;
  const hasMaddahA = bodiesA.map(u => hasExplicitMaddahGlyph(u.text));
  const hasMaddahB = bodiesB.map(u => hasExplicitMaddahGlyph(u.text));
  const isFuncA = bodiesA.map(u => isAlignmentFunctionWord(u.normalized));
  const isFuncB = bodiesB.map(u => isAlignmentFunctionWord(u.normalized));
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const dpM: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Number.NEGATIVE_INFINITY));
  const backM: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const matchCache: Array<Array<{ matched: boolean; matchKind?: DiffMatchKind; reason?: string; gain: number }>> =
    Array.from({ length: m }, () => new Array(n));

  for (let i = 1; i <= m; i++) {
    const unitA = bodiesA[i - 1];
    const mA = hasMaddahA[i - 1];
    const fA = isFuncA[i - 1];
    for (let j = 1; j <= n; j++) {
      const unitB = bodiesB[j - 1];
      const canMatch = unitA.normalized === unitB.normalized || mA !== hasMaddahB[j - 1];
      const res = canMatch ? compareUnifiedWordUnits(unitA.text, unitB.text) : { matched: false };
      if (res.matched && res.matchKind) {
        const baseScore = fA && isFuncB[j - 1] ? FUNCTION_MATCH_SCORE : CONTENT_MATCH_SCORE;
        const proxPenalty = Math.min(MAX_PROXIMITY_PENALTY, Math.abs(unitA.tokenIndex - unitB.tokenIndex));
        const gain = baseScore - proxPenalty;
        matchCache[i - 1][j - 1] = { matched: true, matchKind: res.matchKind, reason: res.reason, gain };
        const fromGap = dp[i - 1][j - 1] + gain;
        const fromRun = dpM[i - 1][j - 1] > Number.NEGATIVE_INFINITY
          ? dpM[i - 1][j - 1] + gain + CONTIGUITY_BONUS
          : Number.NEGATIVE_INFINITY;
        if (fromRun >= fromGap) {
          dpM[i][j] = fromRun;
          backM[i][j] = 2;
        } else {
          dpM[i][j] = fromGap;
          backM[i][j] = 1;
        }
        dp[i][j] = Math.max(dpM[i][j], dp[i - 1][j], dp[i][j - 1]);
      } else {
        matchCache[i - 1][j - 1] = { matched: false, gain: 0 };
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const matchedPairs = new Map<number, { partnerUnitIndex: number; matchKind: DiffMatchKind; matchReason?: string }>();
  const matchedPairsB = new Map<number, { partnerUnitIndex: number; matchKind: DiffMatchKind; matchReason?: string }>();
  const bodyStatusA = new Map<number, DiffToken>();
  const bodyStatusB = new Map<number, DiffToken>();

  let i = m;
  let j = n;
  let inRun = false;
  while (i > 0 || j > 0) {
    if (inRun) {
      const unitA = bodiesA[i - 1];
      const unitB = bodiesB[j - 1];
      const cached = matchCache[i - 1][j - 1];
      if (cached.matched && cached.matchKind) {
        matchedPairs.set(unitA.tokenIndex, {
          partnerUnitIndex: unitB.unitIndex,
          matchKind: cached.matchKind,
          matchReason: cached.reason,
        });
        matchedPairsB.set(unitB.tokenIndex, {
          partnerUnitIndex: unitA.unitIndex,
          matchKind: cached.matchKind,
          matchReason: cached.reason,
        });
        const tag = cached.matchKind === 'exact' ? '=' : '≈';
        bodyStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'shared', tag, undefined, cached.matchKind, cached.reason));
        bodyStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'shared', tag, undefined, cached.matchKind, cached.reason));
      }
      inRun = backM[i][j] === 2;
      i--;
      j--;
      continue;
    }

    if (i > 0 && j > 0 && matchCache[i - 1][j - 1].matched && dp[i][j] === dpM[i][j]) {
      inRun = true;
      continue;
    }

    if (
      i > 0 &&
      j > 0 &&
      dp[i - 1][j - 1] === dp[i][j] &&
      dp[i - 1][j - 1] >= dp[i - 1][j] &&
      dp[i - 1][j - 1] >= dp[i][j - 1]
    ) {
      const unitA = bodiesA[i - 1];
      const unitB = bodiesB[j - 1];
      bodyStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'substituted', '≠', unitB.text));
      bodyStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'substituted', '≠', unitA.text));
      i--;
      j--;
    } else if (i > 0 && (j === 0 || dp[i - 1][j] >= dp[i][j - 1])) {
      const unitA = bodiesA[i - 1];
      bodyStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'added', '+'));
      i--;
    } else if (j > 0) {
      const unitB = bodiesB[j - 1];
      bodyStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'added', '+'));
      j--;
    }
  }

  return { matchedPairs, matchedPairsB, bodyStatusA, bodyStatusB };
}

function groupPrefixesByTokenIndex(units: LogicalComparisonUnit[]): Map<number, LogicalComparisonUnit[]> {
  const map = new Map<number, LogicalComparisonUnit[]>();
  for (const u of units) {
    if (!isDetachedPrefixKind(u.kind)) continue;
    const arr = map.get(u.tokenIndex);
    if (arr) arr.push(u);
    else map.set(u.tokenIndex, [u]);
  }
  return map;
}

/**
 * Pairwise alignment between two Quranic locations using unified prefix logical units
 * and body-anchored letter-identity LCS matching.
 * - Excludes zero-normalized waqf marks from LCS & difference classification.
 * - Keeps detached prefixes (و/ف/ب/ك/ل) strictly bound to their owning `word_body`.
 * - Matches word bodies strictly by unified letter identity (ignoring diacritics & alif/hamza shapes).
 * - Preserves authentic textUthmani slices & exact UTF-16 ranges.
 */
export function comparePairLocations(
  locA: QuranLocation,
  locB: QuranLocation
): {
  tokensA: DiffToken[];
  tokensB: DiffToken[];
  sharedPhrases: string[];
  differences: Array<{
    wordA?: string;
    wordB?: string;
    type: DiffTokenStatus;
    index: number;
    kind?: DiffLogicalUnitKind;
    prefixChar?: string;
  }>;
} {
  const unitsA = buildLogicalComparisonUnits(locA.textUthmani);
  const unitsB = buildLogicalComparisonUnits(locB.textUthmani);

  const bodiesA = unitsA.filter(u => !isDetachedPrefixKind(u.kind));
  const bodiesB = unitsB.filter(u => !isDetachedPrefixKind(u.kind));
  const prefixesByTokA = groupPrefixesByTokenIndex(unitsA);
  const prefixesByTokB = groupPrefixesByTokenIndex(unitsB);

  const { matchedPairs, matchedPairsB, bodyStatusA, bodyStatusB } = alignLexicalBodyUnits(bodiesA, bodiesB);

  // Suffix-align prefix chains ONLY when their owning word_body units matched
  const prefixStatusA = new Map<number, DiffToken>();
  const prefixStatusB = new Map<number, DiffToken>();

  for (const unitA of unitsA) {
    if (!isDetachedPrefixKind(unitA.kind)) continue;
    const listA = prefixesByTokA.get(unitA.tokenIndex) || [];
    const ownerMatch = matchedPairs.get(unitA.tokenIndex);
    if (!ownerMatch) {
      prefixStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'added', '+'));
      continue;
    }
    const partnerBody = unitsB[ownerMatch.partnerUnitIndex];
    const listB = partnerBody ? prefixesByTokB.get(partnerBody.tokenIndex) || [] : [];
    const offsetFromBody = listA.length - 1 - listA.indexOf(unitA);
    const partnerPrefix = listB[listB.length - 1 - offsetFromBody];
    if (
      partnerPrefix &&
      (partnerPrefix.prefixChar || partnerPrefix.normalized) === (unitA.prefixChar || unitA.normalized)
    ) {
      prefixStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'shared', '=', undefined, 'exact'));
    } else {
      prefixStatusA.set(unitA.unitIndex, toDiffToken(unitA, 'added', '+'));
    }
  }

  for (const unitB of unitsB) {
    if (!isDetachedPrefixKind(unitB.kind)) continue;
    const listB = prefixesByTokB.get(unitB.tokenIndex) || [];
    const ownerMatch = matchedPairsB.get(unitB.tokenIndex);
    if (!ownerMatch) {
      prefixStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'added', '+'));
      continue;
    }
    const partnerBody = unitsA[ownerMatch.partnerUnitIndex];
    const listA = partnerBody ? prefixesByTokA.get(partnerBody.tokenIndex) || [] : [];
    const offsetFromBody = listB.length - 1 - listB.indexOf(unitB);
    const partnerPrefix = listA[listA.length - 1 - offsetFromBody];
    if (
      partnerPrefix &&
      (partnerPrefix.prefixChar || partnerPrefix.normalized) === (unitB.prefixChar || unitB.normalized)
    ) {
      prefixStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'shared', '=', undefined, 'exact'));
    } else {
      prefixStatusB.set(unitB.unitIndex, toDiffToken(unitB, 'added', '+'));
    }
  }

  const resultA: DiffToken[] = unitsA.map(
    u => bodyStatusA.get(u.unitIndex) || prefixStatusA.get(u.unitIndex) || toDiffToken(u, 'added', '+')
  );
  const resultB: DiffToken[] = unitsB.map(
    u => bodyStatusB.get(u.unitIndex) || prefixStatusB.get(u.unitIndex) || toDiffToken(u, 'added', '+')
  );

  // Build differences list preserving exact token order and prefix metadata
  const diffs: Array<{
    wordA?: string;
    wordB?: string;
    type: DiffTokenStatus;
    index: number;
    kind?: DiffLogicalUnitKind;
    prefixChar?: string;
  }> = [];
  for (const tokA of resultA) {
    if (tokA.status === 'substituted') {
      diffs.push({
        wordA: tokA.text,
        wordB: tokA.partnerWord,
        type: 'substituted',
        index: tokA.tokenIndex,
        kind: tokA.kind,
        prefixChar: tokA.prefixChar,
      });
    } else if (tokA.status === 'added') {
      diffs.push({
        wordA: tokA.text,
        type: 'added',
        index: tokA.tokenIndex,
        kind: tokA.kind,
        prefixChar: tokA.prefixChar,
      });
    }
  }
  for (const tokB of resultB) {
    if (tokB.status === 'added') {
      diffs.push({
        wordB: tokB.text,
        type: 'added',
        index: tokB.tokenIndex,
        kind: tokB.kind,
        prefixChar: tokB.prefixChar,
      });
    }
  }

  // Extract shared continuous phrases (rejoining adjacent prefix + word_body without inserting a space)
  const sharedPhrases: string[] = [];
  let currentParts: Array<{ text: string; isPrefix: boolean; tokenIndex: number }> = [];

  const flushPhrase = () => {
    if (currentParts.length >= 2) {
      let phrase = '';
      for (let k = 0; k < currentParts.length; k++) {
        const part = currentParts[k];
        const prev = k > 0 ? currentParts[k - 1] : null;
        if (prev && !(prev.isPrefix && prev.tokenIndex === part.tokenIndex)) {
          phrase += ' ';
        }
        phrase += part.text;
      }
      if (phrase) sharedPhrases.push(phrase);
    }
    currentParts = [];
  };

  for (const t of resultA) {
    if (t.status === 'shared') {
      currentParts.push({
        text: t.text,
        isPrefix: isDetachedPrefixKind(t.kind),
        tokenIndex: t.tokenIndex,
      });
    } else {
      flushPhrase();
    }
  }
  flushPhrase();

  return {
    tokensA: resultA,
    tokensB: resultB,
    sharedPhrases,
    differences: diffs,
  };
}

interface IndexedBodyUnit {
  locIndex: number;
  unit: LogicalComparisonUnit;
  hasMaddah: boolean;
  expandedKey: string;
}

/**
 * Multi-location alignment across all occurrences in a group using unified prefix units:
 * - Lexical word units (`word` / `word_body`) are matched directly via `compareUnifiedWordUnits`
 *   (including explicit maddah `آ`/`أٓ ↔ ءَا` equivalence) using inverted indexes — identical
 *   semantics to pairwise `comparePairLocations`, strictly NON-TRANSITIVE, and 100% invariant
 *   to input ordering.
 *   For example, on `[ءَادَمَ, آدَم, ادم]`:
 *   - `ءَادَمَ` matches `{0, 1}` (NOT `2`) -> `'substituted'` (partial match 2/3, never `'added'`)
 *   - `آدَم` matches `{0, 1, 2}` -> `'shared'` (`letter_identity`)
 *   - `ادم` matches `{1, 2}` (NOT `0`) -> `'substituted'` (partial match 2/3, never falsely bridged to `ءَادَمَ`)
 * - Detached prefixes (`waw_prefix` / `prefix`) are NEVER counted independently across unrelated words;
 *   each prefix matches another location ONLY if that location has a matching owning `word_body`
 *   (via `compareUnifiedWordUnits`) AND the same detached `prefixChar` at the same suffix offset.
 */
export function analyzeAllGroupLocations(
  locations: QuranLocation[],
  commonPhrase?: string
): LocationDiffAnalysis[] {
  if (!locations || locations.length === 0) return [];

  // If we have 2 locations, use pairwise alignment
  if (locations.length === 2) {
    const pair = comparePairLocations(locations[0], locations[1]);
    return [
      {
        location: locations[0],
        tokens: pair.tokensA,
        sharedCount: pair.tokensA.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensA.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensA.filter(t => t.status === 'added').length,
      },
      {
        location: locations[1],
        tokens: pair.tokensB,
        sharedCount: pair.tokensB.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensB.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensB.filter(t => t.status === 'added').length,
      },
    ];
  }

  const totalLocs = locations.length;
  const allUnitLists = locations.map(loc => buildLogicalComparisonUnits(loc.textUthmani));
  const prefixMaps = allUnitLists.map(units => groupPrefixesByTokenIndex(units));
  const bodyUnitByToken = new Map<string, IndexedBodyUnit>();

  // 1. Index lexical word units by base key and (for explicit maddah glyphs) expanded key
  const byBaseKey = new Map<string, IndexedBodyUnit[]>();
  const byMaddahExpKey = new Map<string, IndexedBodyUnit[]>();

  const pushToMap = (map: Map<string, IndexedBodyUnit[]>, key: string, item: IndexedBodyUnit) => {
    const arr = map.get(key);
    if (arr) arr.push(item);
    else map.set(key, [item]);
  };

  for (let locIdx = 0; locIdx < allUnitLists.length; locIdx++) {
    for (const u of allUnitLists[locIdx]) {
      if (isDetachedPrefixKind(u.kind)) continue;
      const hasMaddah = hasExplicitMaddahGlyph(u.text);
      const expandedKey = hasMaddah ? expandExplicitMaddahKey(u.text) : u.normalized;
      const entry: IndexedBodyUnit = { locIndex: locIdx, unit: u, hasMaddah, expandedKey };
      pushToMap(byBaseKey, u.normalized, entry);
      if (hasMaddah) {
        pushToMap(byMaddahExpKey, expandedKey, entry);
      }
      bodyUnitByToken.set(`${locIdx}:${u.tokenIndex}`, entry);
    }
  }

  const getDirectBodyMatches = (
    rawText: string,
    baseKey: string,
    hasMaddah: boolean,
    expandedKey: string
  ): Array<{ entry: IndexedBodyUnit; matchKind: DiffMatchKind; reason?: string }> => {
    const candidates: IndexedBodyUnit[] = [];
    const seen = new Set<string>();
    const collect = (list?: IndexedBodyUnit[]) => {
      if (!list) return;
      for (const item of list) {
        const id = `${item.locIndex}:${item.unit.unitIndex}`;
        if (seen.has(id)) continue;
        seen.add(id);
        candidates.push(item);
      }
    };

    collect(byBaseKey.get(baseKey));
    if (hasMaddah) {
      collect(byBaseKey.get(expandedKey));
    } else {
      collect(byMaddahExpKey.get(baseKey));
    }

    const matches: Array<{ entry: IndexedBodyUnit; matchKind: DiffMatchKind; reason?: string }> = [];
    for (const entry of candidates) {
      const res = compareUnifiedWordUnits(rawText, entry.unit.text);
      if (res.matched && res.matchKind) {
        matches.push({ entry, matchKind: res.matchKind, reason: res.reason });
      }
    }
    return matches;
  };

  // 2. Common phrase body units (matched via the same unified compareUnifiedWordUnits rule)
  const commonBodyUnits = commonPhrase
    ? buildLogicalComparisonUnits(commonPhrase).filter(u => !isDetachedPrefixKind(u.kind))
    : [];

  return locations.map((loc, locIndex) => {
    const units = allUnitLists[locIndex];
    const localPrefixMap = prefixMaps[locIndex];

    const tokens: DiffToken[] = units.map(u => {
      if (isDetachedPrefixKind(u.kind)) {
        const ownerEntry = bodyUnitByToken.get(`${locIndex}:${u.tokenIndex}`);
        const listA = localPrefixMap.get(u.tokenIndex) || [];
        const offsetFromBody = listA.length - 1 - listA.indexOf(u);
        const wantedPrefix = u.prefixChar || u.normalized;
        const matchedPrefixLocs = new Set<number>([locIndex]);

        if (ownerEntry) {
          const bodyMatches = getDirectBodyMatches(
            ownerEntry.unit.text,
            ownerEntry.unit.normalized,
            ownerEntry.hasMaddah,
            ownerEntry.expandedKey
          );
          for (const { entry } of bodyMatches) {
            if (entry.locIndex === locIndex) continue;
            const listB = prefixMaps[entry.locIndex].get(entry.unit.tokenIndex) || [];
            const partnerPrefix = listB[listB.length - 1 - offsetFromBody];
            if (
              partnerPrefix &&
              (partnerPrefix.prefixChar || partnerPrefix.normalized) === wantedPrefix
            ) {
              matchedPrefixLocs.add(entry.locIndex);
            }
          }
        }

        if (matchedPrefixLocs.size === totalLocs) {
          return toDiffToken(u, 'shared', '=', undefined, 'exact');
        }
        // A detached prefix that isn't shared across all locations on a matching word_body
        // is reported strictly as 'added' (never falsely 'substituted' against unrelated words).
        return toDiffToken(u, 'added', '+');
      }

      const hasMaddah = hasExplicitMaddahGlyph(u.text);
      const expandedKey = hasMaddah ? expandExplicitMaddahKey(u.text) : u.normalized;
      const directMatches = getDirectBodyMatches(u.text, u.normalized, hasMaddah, expandedKey);

      const matchedLocs = new Set<number>([locIndex]);
      let hasLetterIdentity = false;
      const reasonSet = new Set<string>();

      for (const m of directMatches) {
        matchedLocs.add(m.entry.locIndex);
        if (m.entry.locIndex !== locIndex && m.matchKind === 'letter_identity') {
          hasLetterIdentity = true;
          if (m.reason) reasonSet.add(m.reason);
        }
      }

      let isCommonPhraseUnit = false;
      for (const cu of commonBodyUnits) {
        const res = compareUnifiedWordUnits(u.text, cu.text);
        if (res.matched) {
          isCommonPhraseUnit = true;
          if (res.matchKind === 'letter_identity') {
            hasLetterIdentity = true;
            if (res.reason) reasonSet.add(res.reason);
          }
          break;
        }
      }

      let status: DiffTokenStatus = 'shared';
      let symbolTag = '=';
      let matchKind: DiffMatchKind | undefined;
      let matchReason: string | undefined;

      if (matchedLocs.size === totalLocs || isCommonPhraseUnit) {
        status = 'shared';
        matchKind = hasLetterIdentity ? 'letter_identity' : 'exact';
        matchReason =
          hasLetterIdentity && reasonSet.size > 0
            ? Array.from(reasonSet).sort((a, b) => a.localeCompare(b)).join('؛ ')
            : undefined;
        symbolTag = matchKind === 'exact' ? '=' : '≈';
      } else if (matchedLocs.size === 1) {
        status = 'added';
        symbolTag = '+';
      } else {
        status = 'substituted';
        symbolTag = '≠';
      }

      return toDiffToken(u, status, symbolTag, undefined, matchKind, matchReason);
    });

    return {
      location: loc,
      tokens,
      sharedCount: tokens.filter(t => t.status === 'shared').length,
      diffCount: tokens.filter(t => t.status === 'substituted').length,
      additionsCount: tokens.filter(t => t.status === 'added').length,
    };
  });
}
