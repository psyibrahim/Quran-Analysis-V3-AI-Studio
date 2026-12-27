import quranCorpusKufiRaw from '../data/quranCorpus.json';
import quranCorpusMadaniRaw from '../data/madani/quranCorpus_madani.json';
import { analyzeWawToken } from './statisticalStandardsEngine';
import type { DiffMatchKind } from '../types/mutashabihat';

export type AttachedPrefixChar = 'و' | 'ف' | 'ب' | 'ك' | 'ل';

export type AttachedSegmentKind = 'waw_prefix' | 'prefix' | 'word_body';

export type PrefixAnalysisConfidence = 'structural' | 'lexicon' | 'closed_class' | 'ambiguous' | 'intact';

export interface AttachedPrefixSegment {
  /** Verbatim slice from the input lexical token */
  text: string;
  /** Semantic role of this segment */
  kind: AttachedSegmentKind;
  /** Present when kind is 'waw_prefix' or 'prefix' */
  prefixChar?: AttachedPrefixChar;
  /** Exact UTF-16 [start, end) offset inside the input lexical token */
  start: number;
  /** Exact UTF-16 [start, end) offset inside the input lexical token */
  end: number;
  /** Linguistic evidence code explaining why this segment was split or kept intact */
  evidence: string;
  /** Confidence tier of this segmentation decision */
  confidence: PrefixAnalysisConfidence;
}

export interface AttachedPrefixAnalysis {
  /** Original lexical token passed in (unmodified) */
  raw: string;
  /** Lossless segments whose concatenated `.text` ALWAYS equals `raw` */
  segments: AttachedPrefixSegment[];
  /** True when at least one prefix segment was detached */
  hasPrefix: boolean;
  /** True specifically when an initial Waw prefix was detached */
  hasDetachedWaw: boolean;
}

/**
 * Closed-class unambiguous coordinated particles (و / ف).
 * Single source of truth shared between the unified prefix analyzer and mutashabihatEngine.
 */
export const COORDINATED_PARTICLES = new Set<string>([
  'والذين', 'فالذين', 'والذي', 'فالذي', 'والتي', 'فالتي',
  'وهو', 'فهو', 'وهي', 'فهي', 'وهم', 'فهم',
  'وانت', 'فانت', 'وأنت', 'فأنت', 'وانتم', 'فانتم', 'وأنتم', 'فأنتم',
  'وانا', 'فانا', 'وأنا', 'فأنا',
  'ونحن', 'فنحن',
  'وان', 'فان', 'وإن', 'فإن', 'وأن', 'فأن',
  'واذا', 'فاذا', 'وإذا', 'فإذا',
  'واذ', 'فاذ', 'وإذ', 'فإذ',
  'وانما', 'فانما', 'وإنما', 'فإنما', 'وأنما', 'فأنما',
  'واما', 'فاما', 'وأما', 'فأما', 'وإما', 'فإما',
  'وكان', 'فكان', 'وكانوا', 'فكانوا',
  'ولا', 'فلا', 'وما', 'فما', 'ولن', 'فلن',
]);

/**
 * Words with radical Waw or Fa that must NEVER have their initial letter stripped.
 * Single source of truth shared between the unified prefix analyzer and mutashabihatEngine.
 */
export const RADICAL_WAW_FA_STEMS = new Set<string>([
  'والد', 'والدة', 'والده', 'والدي', 'والدين', 'الوالدين', 'لوالديه', 'والدك', 'والديك', 'والدتي',
  'وهن',
  'فواكه', 'فواكهه', 'فاسق', 'فاسقين', 'فاسقون', 'فتنة', 'فتنتهم', 'فاطر', 'فالق', 'فرعون',
  'وجوه', 'وجوههم', 'ودود', 'وقود', 'وقودها', 'وعيد', 'وراءكم', 'وراءهم', 'وراء', 'واد', 'وادي', 'وعد', 'وزن', 'وتر',
]);

/**
 * Additional unvocalized/general root-initial protections for Fa, Ba, Kaf, Lam.
 * Prevents false splits on short root words that resemble prefix + article/hamza forms.
 */
const RADICAL_FA_PREFIX_STEMS = new Set<string>([
  'فاسق', 'فاسقين', 'فاسقون', 'فاسقا', 'فاسقة',
  'فاطر', 'فالق', 'فرعون', 'فتنة', 'فتن', 'فتنتهم',
  'فواكه', 'فواكهه', 'فاكهة', 'فاكهين', 'فاكهه',
  'فأس', 'فأر', 'فأل', 'فئام', 'فئة', 'فئتين', 'فؤاد', 'فؤادك',
  'فاعلم', // kept only when ambiguous unvocalized? handled below by cluster rules
]);

const RADICAL_BA_ALIF_LAAM_STEMS = new Set<string>([
  'بال', 'بالى', 'بالي', 'باليه', 'بالغ', 'بالغة', 'بالغون', 'بالغين',
]);

const RADICAL_KAF_ALIF_LAAM_STEMS = new Set<string>([
  'كال', 'كالب', 'كالئ', 'كالون', 'كالين',
]);

const UNVOCALIZED_WAW_AMBIGUOUS_KEEP_INTACT = new Set<string>([
  'وهن', // root وَهَنَ (weakness) vs وَهُنَّ (and they f.)
  'وهم', // root وَهْم (illusion) vs وَهُمْ (and they m.)
  'وال', // root وَلِيَ/والٍ vs وَالـ
  'والي', 'والى', 'واليا', 'واليه',
  'والد', 'والده', 'والدها', 'والدته', 'والدين', 'والدان', 'والدا', 'والدة', 'والدهم', 'والدكم', 'والديه', 'والدك', 'والديك', 'والدتي',
  'وجوه', 'وجوههم', 'وجه', 'وجهه', 'وجهك', 'وجهي', 'وجها',
  'ودود', 'وقود', 'وقودها', 'وعيد', 'وعود', 'وعد', 'وعده', 'وعدهم', 'وعدك', 'وعدنا', 'وعدا',
  'وراء', 'وراءكم', 'وراءهم', 'وراهم',
  'واد', 'وادي', 'وزن', 'وتر', 'ولد', 'ولده', 'ولدها', 'ولدا', 'ولدان', 'ولدين',
  'وضع', 'وصل', 'وقف', 'وجد', 'وقع', 'وصف', 'وحى', 'وحي', 'وقر', 'وسع', 'وطر',
]);

const CLITIC_ARABIC_LETTER_RE = /^[\u0621-\u063A\u0641-\u064A\u0671\u06CC\u06D2]$/;
const CLITIC_COMBINING_MARK_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\uFE70-\uFEFF]/;
const CLITIC_TASHKEEL_CHECK_RE = /[\u064B-\u0652\u0657\u0670]/;
const CLITIC_VOWEL_RE = /[\u064B-\u0650\u0657\u0670]/;
const PLAIN_STRIP_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u200B-\u200F\uFEFF]/g;
const CONSERVATIVE_STRIP_MARKS_RE = /[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\uFE70-\uFEFF\u0610-\u061A]/g;

interface GraphemeCluster {
  base: string;
  marks: string;
  raw: string;
  start: number;
  end: number;
}

function splitIntoClustersWithOffsets(token: string): GraphemeCluster[] {
  const clusters: GraphemeCluster[] = [];
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (clusters.length > 0 && CLITIC_COMBINING_MARK_RE.test(ch)) {
      const prev = clusters[clusters.length - 1];
      prev.marks += ch;
      prev.raw += ch;
      prev.end = i + 1;
    } else {
      clusters.push({ base: ch, marks: '', raw: ch, start: i, end: i + 1 });
    }
  }
  return clusters;
}

function stripForPlainLookup(token: string): string {
  return token
    .replace(PLAIN_STRIP_RE, '')
    .replace(/\u0671/g, 'ا')
    .replace(/ـ\u0654/g, 'ئ')
    .replace(/ے/g, 'ي')
    .trim();
}

function stripForConservativeLookup(token: string): string {
  return token
    .replace(/[\uFEFF\u200B-\u200D]/g, '')
    .replace(/[ۖۗۚۛۜ۝۞۩]/g, '')
    .replace(/[.,/#!$%^&*;:{}=\-_~()؟،؛«»"'\uFD3E\uFD3F]/g, '')
    .replace(/ـ\u0654/g, 'ئ')
    .replace(/\u0640/g, '')
    .replace(/([ىي])\u0670/g, '$1')
    .replace(/\u0670/g, 'ا')
    .replace(/\u0671/g, 'ا')
    .replace(CONSERVATIVE_STRIP_MARKS_RE, '')
    .trim();
}

interface UnvocalizedWawLexicons {
  nonWawPlain: Set<string>;
  rootWawPlain: Set<string>;
}

let cachedUnvocalizedWawLexicons: UnvocalizedWawLexicons | null = null;

/**
 * Lazily indexes Hafs & Warsh plain-letter forms for safe unvocalized Waw splitting:
 * - `nonWawPlain`: words attested without initial Waw (e.g. `اشد`, `أشد`, `قلنا`, `كتبنا`)
 * - `rootWawPlain`: vocalized words starting with initial Waw where `analyzeWawToken` kept Waw as root/intact
 *   (e.g. `وهن`, `وعد`, `والد`, `وجوه`, `وجد`, `وقع`, `وهم`...)
 */
function getUnvocalizedWawLexicons(): UnvocalizedWawLexicons {
  if (cachedUnvocalizedWawLexicons) return cachedUnvocalizedWawLexicons;

  const nonWawPlain = new Set<string>();
  const rootWawPlain = new Set<string>();

  const indexCorpus = (rawCorpus: unknown) => {
    if (!Array.isArray(rawCorpus)) return;
    for (let s = 0; s < rawCorpus.length; s++) {
      const surah = rawCorpus[s] as { ayahs?: Array<{ textUthmani?: string; textSimple?: string }> };
      if (!surah?.ayahs) continue;
      for (let a = 0; a < surah.ayahs.length; a++) {
        const ayah = surah.ayahs[a];
        const text = ayah.textUthmani || ayah.textSimple;
        if (!text) continue;
        const parts = text.trim().split(/\s+/);
        for (let p = 0; p < parts.length; p++) {
          const clean = parts[p].replace(/[ۖۗۚۛۜ۝۞۩]/g, '');
          if (!clean) continue;
          const plain = stripForPlainLookup(clean);
          if (plain.length < 2) continue;

          if (plain.startsWith('و')) {
            const analysis = analyzeWawToken(clean);
            if (!analysis.wawPrefix) {
              rootWawPlain.add(plain);
            }
          } else {
            nonWawPlain.add(plain);
            // Also index bare-alif counterpart of hamza-on-alif (e.g. أشد -> اشد)
            // strictly for safe unvocalized lookup of length >= 3
            if (plain.length >= 3 && (plain[0] === 'أ' || plain[0] === 'إ')) {
              nonWawPlain.add('ا' + plain.slice(1));
            }
          }
        }
      }
    }
  };

  indexCorpus(quranCorpusKufiRaw);
  indexCorpus(quranCorpusMadaniRaw);
  cachedUnvocalizedWawLexicons = { nonWawPlain, rootWawPlain };
  return cachedUnvocalizedWawLexicons;
}

function isProtectedRadicalStem(plainToken: string): boolean {
  if (RADICAL_WAW_FA_STEMS.has(plainToken)) return true;
  if (plainToken.startsWith('والد')) return true;
  if (plainToken.startsWith('فواكه') || plainToken.startsWith('فاسق') || plainToken.startsWith('فاطر') || plainToken.startsWith('فالق') || plainToken.startsWith('فتنة')) {
    return true;
  }
  return false;
}

function checkDefiniteArticleAt(
  clusters: GraphemeCluster[],
  alifIdx: number,
  hasTashkeel: boolean
): boolean {
  if (alifIdx + 3 >= clusters.length) return false;
  const alif = clusters[alifIdx];
  const laam = clusters[alifIdx + 1];
  if (alif.base !== 'ا' && alif.base !== 'ٱ') return false;
  if (laam.base !== 'ل') return false;
  if (/[\u064B-\u0655\u0670\u06E1]/.test(alif.marks)) return false;

  const stemClusters = clusters.slice(alifIdx + 2);
  const stemLetterCount = stemClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
  if (stemLetterCount < 2) return false;

  const laamSukunOrShaddah = /[\u0652\u06E1\u0651]/.test(laam.marks);
  const laamHasVowel = CLITIC_VOWEL_RE.test(laam.marks);
  const nextCluster = stemClusters[0];
  const isWarshNaql =
    laamHasVowel &&
    (nextCluster?.base === 'ا' || nextCluster?.base === 'أ' || nextCluster?.base === 'ى' || nextCluster?.base === '۪');

  return alif.base === 'ٱ' || !hasTashkeel || laamSukunOrShaddah || !laamHasVowel || isWarshNaql;
}

function checkDoubleLamDefiniteAt(
  clusters: GraphemeCluster[],
  lamIdx: number,
  hasTashkeel: boolean
): boolean {
  if (lamIdx + 2 >= clusters.length) return false;
  const l1 = clusters[lamIdx];
  const l2 = clusters[lamIdx + 1];
  if (l1.base !== 'ل' || l2.base !== 'ل') return false;

  const stemAfterL2 = clusters.slice(lamIdx + 2);
  const stemLetterCount = stemAfterL2.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
  const isAllahForm = stemLetterCount === 1 && stemAfterL2[0]?.base === 'ه';
  if (stemLetterCount < 2 && !isAllahForm) return false;

  const l1Valid =
    !hasTashkeel ||
    (!/[\u0652\u06E1\u0651]/.test(l1.marks) && (l1.marks.includes('\u0650') || l1.marks.includes('\u064E')));
  if (!l1Valid) return false;

  const l2SukunOrShaddah = /[\u0652\u06E1\u0651]/.test(l2.marks);
  const l2HasVowel = CLITIC_VOWEL_RE.test(l2.marks);
  const isWarshNaql = l2HasVowel && stemAfterL2[0]?.base === 'ا';

  return !hasTashkeel || l2SukunOrShaddah || !l2HasVowel || isWarshNaql;
}

interface SinglePrefixDecision {
  detach: boolean;
  prefixChar?: AttachedPrefixChar;
  kind?: 'waw_prefix' | 'prefix';
  evidence: string;
  confidence: PrefixAnalysisConfidence;
  prefixEndOffset?: number;
}

/**
 * Evaluates whether the leading character at `startClusterIdx` is a separable attached prefix.
 * - For initial Waw (`و`): uses `analyzeWawToken` for vocalized tokens (preserving exact canonical
 *   Hafs 8483 / Warsh 8457 parity), fixes unvocalized `وهن`/`وهم` false splits, and supports safe
 *   unvocalized attested non-waw stems (e.g. `واشد` -> `و` + `اشد`).
 * - For `ف`, `ب`, `ك`, `ل`: applies strict structural/closed-class rules with radical protection.
 */
function decideLeadingPrefix(
  rawToken: string,
  clusters: GraphemeCluster[],
  startIdx: number,
  isTokenInitial: boolean
): SinglePrefixDecision {
  const remaining = clusters.slice(startIdx);
  if (remaining.length < 2) {
    return { detach: false, evidence: 'remainder_too_short', confidence: 'intact' };
  }

  const sliceText = rawToken.slice(remaining[0].start);
  const slicePlain = stripForPlainLookup(sliceText);
  const sliceHasTashkeel = CLITIC_TASHKEEL_CHECK_RE.test(sliceText);
  const first = remaining[0];
  const remainderClusters = remaining.slice(1);
  const remainderLetterCount = remainderClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;

  if (remainderLetterCount < 2) {
    return { detach: false, evidence: 'remainder_too_short', confidence: 'intact' };
  }

  // Only guard radical waw stems when unvocalized (or non-waw radical stems like فاسق/فتنة/فاطر/فواكه).
  // Vocalized initial-waw tokens (e.g. وَهُمْ، وَٱلدَّمَ، وَٱلدَّارَ) are classified strictly by analyzeWawToken.
  if ((!isTokenInitial || first.base !== 'و' || !sliceHasTashkeel) && isProtectedRadicalStem(slicePlain)) {
    return { detach: false, evidence: 'radical_stem_protected', confidence: 'intact' };
  }

  // ── 1. Initial Waw (و) ─────────────────────────────────────────────────────
  if (isTokenInitial && first.base === 'و') {
    // Hard unvocalized protection against known radical/ambiguous waw words (e.g. وهن، وهم، وعد، والد)
    if (!sliceHasTashkeel && UNVOCALIZED_WAW_AMBIGUOUS_KEEP_INTACT.has(slicePlain)) {
      return { detach: false, evidence: 'unvocalized_radical_or_ambiguous_waw', confidence: 'ambiguous' };
    }

    const waw = analyzeWawToken(sliceText);
    if (waw.wawPrefix && waw.segments.length === 2) {
      const [prefix, body] = waw.segments;
      const bodyPlain = stripForPlainLookup(body);
      // Safety net against false split on radical stems (e.g. unvocalized وهن via closed-class 'هن')
      if (!sliceHasTashkeel && (UNVOCALIZED_WAW_AMBIGUOUS_KEEP_INTACT.has(slicePlain) || RADICAL_WAW_FA_STEMS.has(slicePlain))) {
        return { detach: false, evidence: 'radical_waw_protected', confidence: 'ambiguous' };
      }
      if (prefix.length > 0 && body.length > 0 && prefix + body === sliceText && bodyPlain.length >= 2) {
        // Also ensure canonical closed-class unvocalized 'هم'/'هن' never splits radical 'وهم'/'وهن'
        const confidence: PrefixAnalysisConfidence =
          waw.evidence.startsWith('S') ? 'structural' : waw.evidence.startsWith('L2') ? 'lexicon' : 'closed_class';
        return {
          detach: true,
          prefixChar: 'و',
          kind: 'waw_prefix',
          evidence: waw.evidence,
          confidence,
          prefixEndOffset: first.start + prefix.length,
        };
      }
    }

    // Safe unvocalized Waw lexicon fallback (ONLY when token has NO tashkeel and is NOT a root-waw word)
    if (
      !sliceHasTashkeel &&
      !/[\u064B-\u0650\u0652-\u065F\u0670\u06E1]/.test(first.marks) &&
      remainderLetterCount >= 3
    ) {
      const bodyPlain = stripForPlainLookup(rawToken.slice(first.end));
      const { nonWawPlain, rootWawPlain } = getUnvocalizedWawLexicons();
      if (!rootWawPlain.has(slicePlain) && nonWawPlain.has(bodyPlain)) {
        return {
          detach: true,
          prefixChar: 'و',
          kind: 'waw_prefix',
          evidence: 'L2_unvocalized_non_waw_lexicon',
          confidence: 'lexicon',
          prefixEndOffset: first.end,
        };
      }
    }

    return { detach: false, evidence: waw.evidence, confidence: waw.evidence === 'ambiguous_kept_intact' ? 'ambiguous' : 'intact' };
  }

  // ── 2. Initial Fa (ف) ──────────────────────────────────────────────────────
  if (isTokenInitial && first.base === 'ف') {
    if (RADICAL_FA_PREFIX_STEMS.has(slicePlain)) {
      return { detach: false, evidence: 'radical_fa_protected', confidence: 'intact' };
    }
    if (sliceHasTashkeel) {
      // Vocalized conjunction Fa MUST carry fatha without sukun/shaddah/kasra/damma
      if (!first.marks.includes('\u064E') || /[\u064B-\u064D\u064F\u0650\u0651\u0652\u0670\u06E1]/.test(first.marks)) {
        return { detach: false, evidence: 'initial_fa_non_prefix_vowel', confidence: 'intact' };
      }
    } else if (/[\u064B-\u0650\u0652-\u065F\u0670\u06E1]/.test(first.marks)) {
      return { detach: false, evidence: 'initial_fa_unexpected_mark', confidence: 'intact' };
    }

    const remFirst = remainderClusters[0];
    if (/[\u0651]/.test(remFirst.marks)) {
      return { detach: false, evidence: 'fa_second_letter_shaddah_root', confidence: 'intact' };
    }

    // F1: فَ + ٱ (Hamzat al-Wasl in Uthmani Hafs)
    if (remFirst.base === 'ٱ') {
      return {
        detach: true,
        prefixChar: 'ف',
        kind: 'prefix',
        evidence: 'F1_hamzat_wasl',
        confidence: 'structural',
        prefixEndOffset: first.end,
      };
    }

    // F2: فَ + [أإآء] (Hamza-initial stem >= 3 letters, e.g. فَأَشَدُّ، فَإِذَا، فَأَنْزَلَ)
    if (remFirst.base === 'أ' || remFirst.base === 'إ' || remFirst.base === 'آ') {
      const bodyPlain = stripForPlainLookup(rawToken.slice(first.end));
      const isClosedParticle = COORDINATED_PARTICLES.has(slicePlain);
      if (isClosedParticle || (remainderLetterCount >= 3 && !/^[أإآ][سرلمت]$/.test(bodyPlain))) {
        return {
          detach: true,
          prefixChar: 'ف',
          kind: 'prefix',
          evidence: isClosedParticle ? 'F3_closed_class_particle' : 'F2_initial_hamza',
          confidence: isClosedParticle ? 'closed_class' : 'structural',
          prefixEndOffset: first.end,
        };
      }
    }

    // F3: فَ + ال... (Definite article)
    if (checkDefiniteArticleAt(clusters, startIdx + 1, sliceHasTashkeel)) {
      return {
        detach: true,
        prefixChar: 'ف',
        kind: 'prefix',
        evidence: 'F3_definite_article',
        confidence: 'structural',
        prefixEndOffset: first.end,
      };
    }

    // F4: فَ + [بك] + [اٱ]ل... (e.g. فَبِٱلْحَقِّ، فَبِالْحَقِّ)
    if (
      remainderClusters.length >= 5 &&
      (remFirst.base === 'ب' || remFirst.base === 'ك') &&
      checkDefiniteArticleAt(clusters, startIdx + 2, sliceHasTashkeel)
    ) {
      const prepValid =
        !sliceHasTashkeel ||
        (!/[\u0652\u06E1\u0651]/.test(remFirst.marks) &&
          (remFirst.base === 'ب' ? remFirst.marks.includes('\u0650') : remFirst.marks.includes('\u064E')));
      if (prepValid) {
        return {
          detach: true,
          prefixChar: 'ف',
          kind: 'prefix',
          evidence: 'F4_prep_definite_article',
          confidence: 'structural',
          prefixEndOffset: first.end,
        };
      }
    }

    // F5: فَ + لل... (e.g. فَلِلَّهِ)
    if (checkDoubleLamDefiniteAt(clusters, startIdx + 1, sliceHasTashkeel)) {
      return {
        detach: true,
        prefixChar: 'ف',
        kind: 'prefix',
        evidence: 'F5_prep_laam_definite',
        confidence: 'structural',
        prefixEndOffset: first.end,
      };
    }

    // F6: Closed-class unambiguous coordinated particles with ف
    if (COORDINATED_PARTICLES.has(slicePlain)) {
      return {
        detach: true,
        prefixChar: 'ف',
        kind: 'prefix',
        evidence: 'F6_closed_class_particle',
        confidence: 'closed_class',
        prefixEndOffset: first.end,
      };
    }

    return { detach: false, evidence: 'fa_ambiguous_kept_intact', confidence: 'ambiguous' };
  }

  // ── 3. Attached Prepositions ب / ك before definite article [اٱ]ل... ───────
  if (first.base === 'ب' || first.base === 'ك') {
    if (first.base === 'ب' && RADICAL_BA_ALIF_LAAM_STEMS.has(slicePlain)) {
      return { detach: false, evidence: 'radical_ba_protected', confidence: 'intact' };
    }
    if (first.base === 'ك' && RADICAL_KAF_ALIF_LAAM_STEMS.has(slicePlain)) {
      return { detach: false, evidence: 'radical_kaf_protected', confidence: 'intact' };
    }

    const prepValid =
      !sliceHasTashkeel ||
      (!/[\u0652\u06E1\u0651]/.test(first.marks) &&
        (first.base === 'ب' ? first.marks.includes('\u0650') : first.marks.includes('\u064E')));

    if (prepValid && checkDefiniteArticleAt(clusters, startIdx + 1, sliceHasTashkeel)) {
      return {
        detach: true,
        prefixChar: first.base,
        kind: 'prefix',
        evidence: first.base === 'ب' ? 'P_ba_definite_article' : 'P_kaf_definite_article',
        confidence: 'structural',
        prefixEndOffset: first.end,
      };
    }

    return { detach: false, evidence: 'prep_bk_intact', confidence: 'intact' };
  }

  // ── 4. Attached Preposition ل before elided definite article لل... ─────────
  if (first.base === 'ل' && checkDoubleLamDefiniteAt(clusters, startIdx, sliceHasTashkeel)) {
    return {
      detach: true,
      prefixChar: 'ل',
      kind: 'prefix',
      evidence: 'P_lam_definite_article',
      confidence: 'structural',
      prefixEndOffset: first.end,
    };
  }

  return { detach: false, evidence: 'not_prefix_candidate', confidence: 'intact' };
}

/**
 * Unified lossless analyzer for attached Arabic prefixes (`و`, `ف`, `ب`, `ك`, `ل`).
 *
 * Guarantees:
 * - `result.segments.map(s => s.text).join('') === rawToken`
 * - `rawToken.slice(seg.start, seg.end) === seg.text` for every segment
 * - Never mutates Quranic text; keeps ambiguous/radical letters intact.
 */
export function analyzeAttachedPrefixes(rawToken: string): AttachedPrefixAnalysis {
  if (!rawToken) {
    return { raw: rawToken, segments: [], hasPrefix: false, hasDetachedWaw: false };
  }

  const clusters = splitIntoClustersWithOffsets(rawToken);
  if (clusters.length < 2) {
    return {
      raw: rawToken,
      segments: [
        {
          text: rawToken,
          kind: 'word_body',
          start: 0,
          end: rawToken.length,
          evidence: 'token_too_short',
          confidence: 'intact',
        },
      ],
      hasPrefix: false,
      hasDetachedWaw: false,
    };
  }

  const segments: AttachedPrefixSegment[] = [];
  let cursor = 0;
  let hasDetachedWaw = false;

  // Step 1: Optional outer conjunction prefix (و or ف)
  const conjDecision = decideLeadingPrefix(rawToken, clusters, cursor, true);
  if (conjDecision.detach && conjDecision.kind && conjDecision.prefixChar) {
    const start = clusters[cursor].start;
    const end = conjDecision.prefixEndOffset ?? clusters[cursor].end;
    segments.push({
      text: rawToken.slice(start, end),
      kind: conjDecision.kind,
      prefixChar: conjDecision.prefixChar,
      start,
      end,
      evidence: conjDecision.evidence,
      confidence: conjDecision.confidence,
    });
    if (conjDecision.kind === 'waw_prefix') hasDetachedWaw = true;
    cursor += 1;

    // Step 2: Optional inner preposition (ب / ك before ال, or ل before ل) ONLY after conjunction
    if (conjDecision.prefixChar === 'و' || conjDecision.prefixChar === 'ف') {
      const innerDecision = decideLeadingPrefix(rawToken, clusters, cursor, false);
      if (innerDecision.detach && innerDecision.kind === 'prefix' && innerDecision.prefixChar) {
        const innerStart = clusters[cursor].start;
        const innerEnd = innerDecision.prefixEndOffset ?? clusters[cursor].end;
        segments.push({
          text: rawToken.slice(innerStart, innerEnd),
          kind: 'prefix',
          prefixChar: innerDecision.prefixChar,
          start: innerStart,
          end: innerEnd,
          evidence: innerDecision.evidence,
          confidence: innerDecision.confidence,
        });
        cursor += 1;
      }
    }
  } else if (clusters[0].base === 'ب' || clusters[0].base === 'ك' || clusters[0].base === 'ل') {
    // Direct token-initial preposition (بِٱلْحَقِّ، كَٱلَّذِي، لِلَّهِ)
    const prepDecision = decideLeadingPrefix(rawToken, clusters, 0, true);
    if (prepDecision.detach && prepDecision.kind === 'prefix' && prepDecision.prefixChar) {
      const start = clusters[0].start;
      const end = prepDecision.prefixEndOffset ?? clusters[0].end;
      segments.push({
        text: rawToken.slice(start, end),
        kind: 'prefix',
        prefixChar: prepDecision.prefixChar,
        start,
        end,
        evidence: prepDecision.evidence,
        confidence: prepDecision.confidence,
      });
      cursor = 1;
    }
  }

  const bodyStart = cursor < clusters.length ? clusters[cursor].start : rawToken.length;
  const bodyEnd = rawToken.length;

  // Fallback safeguard: never emit empty body segment
  if (segments.length === 0 || bodyEnd <= bodyStart) {
    return {
      raw: rawToken,
      segments: [
        {
          text: rawToken,
          kind: 'word_body',
          start: 0,
          end: rawToken.length,
          evidence: conjDecision.evidence,
          confidence: conjDecision.confidence,
        },
      ],
      hasPrefix: false,
      hasDetachedWaw: false,
    };
  }

  segments.push({
    text: rawToken.slice(bodyStart, bodyEnd),
    kind: 'word_body',
    start: bodyStart,
    end: bodyEnd,
    evidence: segments[segments.length - 1].evidence,
    confidence: segments[segments.length - 1].confidence,
  });

  return {
    raw: rawToken,
    segments,
    hasPrefix: true,
    hasDetachedWaw,
  };
}

export interface UnifiedMatchResult {
  matched: boolean;
  matchKind?: DiffMatchKind;
  reason?: string;
}

export const LETTER_IDENTITY_MATCH_REASON =
  'تطابق بهوية الحروف الأساسية مع اختلاف التشكيل أو رسم الألف/الهمزة';

export const EXPLICIT_MADDAH_MATCH_REASON =
  'تطابق بهوية الحروف (معادلة مدّ الهمزة الصريح آ/أٓ برسم ءَا العثماني)';

const EXPLICIT_MADDAH_RE = /\u0622|\u0623\u0653/;

/**
 * Detects explicit precomposed/maddah-marked alif glyphs that encode two sequential
 * alif/hamza slots (`آ` U+0622 in standard orthography / Warsh 67:9, and `أٓ` U+0623+U+0653
 * after `لِ`/`لَ` in Warsh). Does NOT match bare `ءَا` or `آ` sequences.
 */
export function hasExplicitMaddahGlyph(token: string): boolean {
  if (!token) return false;
  return EXPLICIT_MADDAH_RE.test(token);
}

/**
 * Expands ONLY explicit maddah glyphs (`آ` -> `اا`, `أٓ` -> `اا`) before applying
 * `normalizeTokenLetterIdentity`. Never merges or collapses adjacent alifs generally.
 */
export function expandExplicitMaddahKey(token: string): string {
  if (!token) return '';
  if (!hasExplicitMaddahGlyph(token)) return normalizeTokenLetterIdentity(token);
  return normalizeTokenLetterIdentity(
    token.replace(/\u0622/g, '\u0627\u0627').replace(/\u0623\u0653/g, '\u0627\u0627')
  );
}

/**
 * Unified canonical letter-identity key for MutashabihatLab comparison:
 * 1. Removes BOM, zero-width/bidi controls, punctuation, and waqf/sajdah marks.
 * 2. Converts tatweel+combining hamza (ـٔ / ــٔ / ـٕ) and decomposed carrier+hamza
 *    (أ / ؤ / ئ / إ ...) to base alif `'ا'` (so `ؤ` is never folded into `و`).
 * 3. Removes tatweel/kashida (`\u0640`).
 * 4. Maps Warsh yaa glyph variant (`ے` U+06D2) to standard yaa (`ي` U+064A),
 *    keeping alif maqsurah (`ى` U+0649) strictly distinct from `ي`.
 * 5. Preserves `ى`/`ي` before dagger alif (`\u0670`), and restores lexical `'ا'` from
 *    standalone dagger alif (e.g. `كِتَٰبٌ` -> `كتاب`).
 * 6. Unifies ALL alif & hamza forms (`ا`, `أ`, `إ`, `آ`, `ٱ`, `ء`, `ؤ`, `ئ`, `ٲ`, `ٳ`, `ٵ`)
 *    into one base letter `'ا'`.
 * 7. Strips ALL harakat, tanwin, shaddah, sukun, maddah, and non-letter Uthmani marks
 *    (including Warsh `U+0656`, `U+0657`, `U+065E`, `U+06DF`, `U+06EA`, `U+06EC`, etc.).
 * 8. Preserves all other letters and their exact order:
 *    - NEVER folds `ة` ↔ `ه`
 *    - NEVER folds `ى` ↔ `ي`
 *    - NEVER folds `و` ↔ `ؤ`
 *    - NEVER reorders letters or adds word-specific exceptions.
 */
export function normalizeTokenLetterIdentity(token: string): string {
  if (!token) return '';
  return token
    .replace(/[\uFEFF\u200B-\u200F]/g, '')
    .replace(/[\u06D6-\u06DC\u06DE\u06E9]/g, '')
    .replace(/[.,/#!$%^&*;:{}=\-_~()؟،؛«»"'\uFD3E\uFD3F]/g, '')
    .replace(/\u0640+[\u0654\u0655]/g, 'ا')
    .replace(/[\u0627\u0648\u064A][\u0654\u0655]/g, 'ا')
    .replace(/\u0640/g, '')
    .replace(/\u06D2/g, 'ي')
    .replace(/([ىي])\u0670/g, '$1')
    .replace(/\u0670/g, 'ا')
    .replace(/[\u0621-\u0627\u0671-\u0673\u0675]/g, 'ا')
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\uFE70-\uFEFF\u0610-\u061A]/g, '')
    .trim();
}

/**
 * Single unified word-matching rule across MutashabihatLab:
 * 1. Two lexical units match when their non-empty `normalizeTokenLetterIdentity` keys are equal.
 * 2. Otherwise, if EXACTLY ONE side contains an explicit maddah glyph (`آ` U+0622 or `أٓ` U+0623+U+0653),
 *    they match iff `expandExplicitMaddahKey(rawA) === expandExplicitMaddahKey(rawB)`
 *    (handling `آدَم ↔ ءَادَمَ`, Warsh `لِأٓدَمَ ↔ لِءَادَمَ`, `جَآءَنَا ↔ جَآءَٰنَا`, etc.
 *    without globally collapsing `ءَا -> ا` or breaking `آدَم ↔ ادم`).
 *
 * `matchKind` is purely descriptive and order-independent:
 * - `'exact'` when conservative letter shapes (preserving hamza/alif glyphs) also match.
 * - `'letter_identity'` when they match by base letter identity despite differing
 *   diacritics, alif/hamza glyphs, or explicit maddah representation.
 */
export function compareUnifiedWordUnits(rawA: string, rawB: string): UnifiedMatchResult {
  const keyA = normalizeTokenLetterIdentity(rawA);
  const keyB = normalizeTokenLetterIdentity(rawB);
  if (!keyA || !keyB) {
    return { matched: false };
  }

  if (keyA !== keyB) {
    const maddahA = hasExplicitMaddahGlyph(rawA);
    const maddahB = hasExplicitMaddahGlyph(rawB);
    if (maddahA !== maddahB) {
      const expA = maddahA ? expandExplicitMaddahKey(rawA) : keyA;
      const expB = maddahB ? expandExplicitMaddahKey(rawB) : keyB;
      if (expA && expA === expB) {
        return {
          matched: true,
          matchKind: 'letter_identity',
          reason: EXPLICIT_MADDAH_MATCH_REASON,
        };
      }
    }
    return { matched: false };
  }

  const consA = stripForConservativeLookup(rawA);
  const consB = stripForConservativeLookup(rawB);
  if (consA === consB) {
    return { matched: true, matchKind: 'exact' };
  }

  return {
    matched: true,
    matchKind: 'letter_identity',
    reason: LETTER_IDENTITY_MATCH_REASON,
  };
}

/**
 * Helper for tests & external consumers to inspect the conservative glyph-preserving key.
 */
export function getConservativeKey(token: string): string {
  return stripForConservativeLookup(token);
}
