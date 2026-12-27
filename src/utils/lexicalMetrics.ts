import { contentId } from './statisticalIdentity';
import { QuranSurahCorpus } from '../types';
import {
  StatisticalStandardProfile,
  WordStatisticalRules,
} from '../types/statisticalStandards';
import { toCanonicalLexicalLemma, cleanQuranicWord, LexicalTokenStage } from './arabic';
import { normalizeOrthographicText, DEFAULT_ORTHOGRAPHIC_RULES } from '../search';
import {
  BASELINE_STANDARD_PROFILE,
  DEFAULT_WORD_RULES,
  getTerminalCategories,
  tokenizeStatisticalUnitsDetailed,
} from './statisticalStandardsEngine';
import { 
  ARABIC_PREPOSITIONS, 
  ARABIC_CONJUNCTIONS, 
  ARABIC_PARTICLES, 
  ARABIC_PRONOUNS_AND_RELATIVES 
} from './lexicalFilters';

export interface WordVariantCount {
  variant: string;
  count: number;
}

export interface SurahLexicalAnalysis {
  surahNumber: number;
  surahName: string;
  totalTokens: number; // N (total word occurrences)
  uniqueTypes: number; // V (distinct vocabulary count)
  ttr: number; // Type-Token Ratio (V / N * 100)
  guiraudIndex: number; // V / sqrt(N)
  hapaxCount: number; // Words appearing exactly once
  hapaxPercentage: number;
  topWords: { 
    word: string; 
    count: number; 
    percentage: number; 
    rank: number;
    variants?: WordVariantCount[];
  }[];
  stopwordsExcludedCount?: number;
  unifyLemmas?: boolean;
  rawWordCounts?: Record<string, number>;
  rawWordVariants?: Record<string, Record<string, number>>;
}

export interface QuranGlobalLexicalStats {
  totalTokens: number;
  uniqueTypes: number;
  ttr: number;
  topWords: { 
    word: string; 
    count: number; 
    percentage: number; 
    rank: number;
    variants?: WordVariantCount[];
  }[];
  surahRankings: {
    surahNumber: number;
    surahName: string;
    totalTokens: number;
    uniqueTypes: number;
    ttr: number;
    guiraudIndex: number;
  }[];
}

// Combined Stopwords / Function Words Set
const ALL_STOPWORDS_SET = new Set<string>([
  ...Array.from(ARABIC_PREPOSITIONS),
  ...Array.from(ARABIC_CONJUNCTIONS),
  ...Array.from(ARABIC_PARTICLES),
  ...Array.from(ARABIC_PRONOUNS_AND_RELATIVES)
]);

export function isArabicFunctionWord(
  word: string,
  options?: {
    inputStage?: LexicalTokenStage;
    surfaceL3?: string;
    stripDiacritics?: boolean;
    normalizeAlifs?: boolean;
    normalizeTaaMarbuta?: boolean;
    unifyLemmas?: boolean;
  }
): boolean {
  if (!word) return false;
  const clean = word.trim();
  if (!clean) return false;

  const stage: LexicalTokenStage = options?.inputStage ?? 'raw';
  const stripDiacritics = options?.stripDiacritics ?? true;
  const normalizeAlifs = options?.normalizeAlifs ?? true;
  const normalizeTaaMarbuta = options?.normalizeTaaMarbuta ?? false;
  const unifyLemmas = options?.unifyLemmas;

  const matchesStopwordSet = (candidate: string): boolean => {
    if (!candidate) return false;
    if (ALL_STOPWORDS_SET.has(candidate)) return true;

    // When diacritics are explicitly preserved, never strip vocalization harakat to force stopword matches
    if (!stripDiacritics) {
      if (normalizeAlifs) {
        const waslaFolded = candidate.replace(/\u0671/g, 'ا');
        if (ALL_STOPWORDS_SET.has(waslaFolded)) return true;
      }
      return false;
    }

    // Alef Wasla (ٱ -> ا) is recognized for closed-class function words (e.g., ٱلذى, تٱلله)
    // without collapsing distinct hamza letters (أ/إ/آ) into bare alef (protecting إنا vs أنا, كان vs كأن).
    const waslaFolded = candidate.replace(/\u0671/g, 'ا');
    if (ALL_STOPWORDS_SET.has(waslaFolded)) return true;

    const normalized = normalizeOrthographicText(waslaFolded, {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: false,
      unifyTaaMarbutaAndHaa: normalizeTaaMarbuta,
      unifyAlifMaqsuraAndYaa: true,
      unifyHamzaSeats: false,
    }).text;
    return ALL_STOPWORDS_SET.has(normalized);
  };

  if (stage === 'l5') {
    // لا يُعاد تطبيع مفتاح L5 محسوب مسبقاً أبداً (حماية وَهَمَّ -> وهم وهَمَّ -> هَمَّ)
    if (clean === 'هَمَّ') return false;
    // صيانة اتساق استبعاد «تالله» عند توحيدها إلى «الله» في L5 دون إعادة إدخالها
    if (clean === 'الله' && options?.surfaceL3 && matchesStopwordSet(options.surfaceL3)) {
      return true;
    }
    return matchesStopwordSet(clean);
  }

  if (stage === 'l3') {
    return matchesStopwordSet(clean);
  }

  // stage === 'raw'
  if (!stripDiacritics) {
    if (options?.surfaceL3 && matchesStopwordSet(options.surfaceL3)) {
      return true;
    }
    return matchesStopwordSet(clean);
  }

  if (unifyLemmas === false) {
    const surfaceL3 = options?.surfaceL3 ?? cleanQuranicWord(clean, { normalizeAlifs });
    return surfaceL3 ? matchesStopwordSet(surfaceL3) : false;
  }

  // استخراج L5 من التوكن الخام المشكول مع حماية الفعلين هَمَّ ووَهَمَّ
  const lemma = toCanonicalLexicalLemma(clean, { inputStage: 'raw', normalizeAlifs });
  if (lemma === 'هَمَّ' || lemma === 'وهم') {
    return false;
  }
  const surfaceL3 = options?.surfaceL3 ?? cleanQuranicWord(clean, { normalizeAlifs });
  if (surfaceL3 && matchesStopwordSet(surfaceL3)) {
    return true;
  }
  return matchesStopwordSet(lemma);
}

// Bounded LRU Caches for fast repeated queries without unbounded memory growth
const MAX_TOKEN_CACHE_ENTRIES = 25000;
const MAX_SURAH_CACHE_ENTRIES = 456;
const MAX_GLOBAL_CACHE_ENTRIES = 16;

const cleanWordCache = new Map<string, string>();
const lemmaCache = new Map<string, string>();
const surahAnalysisCache = new Map<string, SurahLexicalAnalysis>();
const globalLexiconCache = new Map<string, QuranGlobalLexicalStats>();

export function setBoundedCacheEntry<K, V>(
  cache: Map<K, V>,
  key: K,
  value: V,
  maxSize: number
): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

export function clearLexicalMetricsCache(): void {
  cleanWordCache.clear();
  lemmaCache.clear();
  surahAnalysisCache.clear();
  globalLexiconCache.clear();
}

export function getCorpusId(surahOrCorpus?: QuranSurahCorpus | QuranSurahCorpus[]): 'kufi' | 'madani' {
  if (!surahOrCorpus) return 'kufi';
  if (Array.isArray(surahOrCorpus)) {
    if (surahOrCorpus.length === 0) return 'kufi';
    const first = surahOrCorpus[0];
    if (first.mushaf) return first.mushaf;
    if (first.ayahs?.[0]?.numberInHafs !== undefined) return 'madani';
    return 'kufi';
  }
  if (surahOrCorpus.mushaf) return surahOrCorpus.mushaf;
  if (surahOrCorpus.ayahs?.[0]?.numberInHafs !== undefined) return 'madani';
  return 'kufi';
}

export function getSurahContentFingerprint(surah?: QuranSurahCorpus): string {
  return surah ? contentId(surah) : 'empty';
}

export function getCorpusContentFingerprint(corpus?: QuranSurahCorpus[]): string {
  return corpus?.length ? contentId(corpus) : 'empty';
}

export type LexicalStandardInput =
  | StatisticalStandardProfile
  | WordStatisticalRules['tokenizationStrategy'];

export function resolveLexicalProfile(
  standardOrStrategy?: LexicalStandardInput
): StatisticalStandardProfile {
  if (!standardOrStrategy) {
    return BASELINE_STANDARD_PROFILE;
  }
  if (typeof standardOrStrategy === 'string') {
    if (standardOrStrategy === BASELINE_STANDARD_PROFILE.wordRules.tokenizationStrategy) {
      return BASELINE_STANDARD_PROFILE;
    }
    return {
      ...BASELINE_STANDARD_PROFILE,
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        tokenizationStrategy: standardOrStrategy,
      },
    };
  }
  return standardOrStrategy;
}

/**
 * Computes a deterministic signature of ONLY the profile parameters that actually
 * affect lexical tokenization & word normalization (ignoring unrelated letter-only rules).
 */
export function getEffectiveLexicalRulesSignature(
  profile: StatisticalStandardProfile,
  options?: { includeSpecialCategorySymbols?: boolean }
): string {
  const rules = profile.wordRules || DEFAULT_WORD_RULES;
  const parts = [
    rules.tokenizationStrategy || 'whitespace',
    rules.stripDiacriticsInLexical ? '1' : '0',
    rules.normalizeAlifsInLexical ? '1' : '0',
    rules.normalizeTaaMarbutaToHaaInLexical ? '1' : '0',
    rules.preserveStandaloneHamzaInLexical ? '1' : '0',
    rules.lemmatizationEnabled !== false ? '1' : '0',
  ];
  if (options?.includeSpecialCategorySymbols) {
    const terminalSymbols = getTerminalCategories(profile)
      .map(c => c.symbol)
      .join('');
    parts.push(terminalSymbols);
  }
  return parts.join(':');
}

export function buildSurahLexicalCacheKey(
  surah: QuranSurahCorpus,
  excludeStopwords: boolean,
  unifyLemmas: boolean,
  corpusId: string,
  profile: StatisticalStandardProfile
): string {
  const effectiveUnify = unifyLemmas && profile.wordRules?.lemmatizationEnabled !== false;
  const rulesSig = getEffectiveLexicalRulesSignature(profile, {includeSpecialCategorySymbols:true});
  const surahFp = getSurahContentFingerprint(surah);
  return `${corpusId}_s${surah.number}_${excludeStopwords ? 1 : 0}_${effectiveUnify ? 1 : 0}_${rulesSig}_${surahFp}`;
}

export function buildGlobalLexicalCacheKey(
  corpus: QuranSurahCorpus[],
  excludeStopwords: boolean,
  unifyLemmas: boolean,
  corpusId: string,
  profile: StatisticalStandardProfile
): string {
  const effectiveUnify = unifyLemmas && profile.wordRules?.lemmatizationEnabled !== false;
  const rulesSig = getEffectiveLexicalRulesSignature(profile, {includeSpecialCategorySymbols:true});
  const corpusFp = getCorpusContentFingerprint(corpus);
  return `${corpusId}_global_${excludeStopwords ? 1 : 0}_${effectiveUnify ? 1 : 0}_${rulesSig}_${corpusFp}`;
}

function isDefaultWordNormalizationRules(rules?: WordStatisticalRules): boolean {
  if (!rules) return true;
  return (
    rules.stripDiacriticsInLexical === DEFAULT_WORD_RULES.stripDiacriticsInLexical &&
    rules.normalizeAlifsInLexical === DEFAULT_WORD_RULES.normalizeAlifsInLexical &&
    rules.normalizeTaaMarbutaToHaaInLexical === DEFAULT_WORD_RULES.normalizeTaaMarbutaToHaaInLexical &&
    rules.preserveStandaloneHamzaInLexical === DEFAULT_WORD_RULES.preserveStandaloneHamzaInLexical
  );
}

/**
 * Central lexical token normalizer driven by active StatisticalStandardProfile.wordRules
 * and active special category symbols. Used across lexicalMetrics, lexicalWorker, and verseHeatmapAnalysis.
 */
interface LexicalTokenOptions {
  unifyLemmas?: boolean;
  preserveSpecialCategorySymbols?: boolean;
}

export function normalizeLexicalTokenWithStandard(
  rawToken: string,
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE,
  options?: LexicalTokenOptions,
): { clean: string; lemma: string } {
  return createLexicalTokenNormalizer(profile, options)(rawToken);
}

// Resolve transitive category mappings once for a batch, never once per word.
export function createLexicalTokenNormalizer(profile: StatisticalStandardProfile, options?: LexicalTokenOptions) {
  const rules = profile.wordRules || DEFAULT_WORD_RULES;
  const unifyLemmas = (options?.unifyLemmas ?? false) && rules.lemmatizationEnabled !== false;
  const specialChars = options?.preserveSpecialCategorySymbols
    ? getTerminalCategories(profile)
        .map(c => c.symbol)
        .filter(sym => sym.length === 1 && !/[\u0621-\u064A]/.test(sym))
    : [];
  return (rawToken: string) => normalizeToken(rawToken, rules, unifyLemmas, specialChars);
}

function normalizeToken(
  rawToken: string,
  rules: StatisticalStandardProfile['wordRules'],
  unifyLemmas: boolean,
  specialChars: string[],
): { clean: string; lemma: string } {
  if (!rawToken) return { clean: '', lemma: '' };
  const hasSpecialGlyphInToken = specialChars.some(ch => rawToken.includes(ch));

  if (isDefaultWordNormalizationRules(rules) && !hasSpecialGlyphInToken) {
    const clean = getCachedCleanWord(rawToken);
    if (!clean) return { clean: '', lemma: '' };
    const lemma = unifyLemmas ? getCachedLemma(rawToken, true) : clean;
    return { clean, lemma };
  }

  if (rules.stripDiacriticsInLexical) {
    let clean = cleanQuranicWord(rawToken, {
      normalizeAlifs: rules.normalizeAlifsInLexical,
      allowedExtraChars: specialChars,
    });
    if (!clean) {
      return { clean: '', lemma: '' };
    }
    if (rules.normalizeTaaMarbutaToHaaInLexical) {
      clean = clean.replace(/ة/g, 'ه');
    }
    if (!rules.preserveStandaloneHamzaInLexical) {
      clean = clean.replace(/ء/g, '');
    }
    clean = clean.trim();
    if (!clean) {
      return { clean: '', lemma: '' };
    }

    let lemma = clean;
    if (unifyLemmas && !hasSpecialGlyphInToken) {
      lemma = toCanonicalLexicalLemma(rawToken, {
        inputStage: 'raw',
        normalizeAlifs: rules.normalizeAlifsInLexical,
      });
      if (rules.normalizeTaaMarbutaToHaaInLexical) {
        lemma = lemma.replace(/ة/g, 'ه');
      }
      if (!rules.preserveStandaloneHamzaInLexical) {
        lemma = lemma.replace(/ء/g, '');
      }
      lemma = lemma.trim() || clean;
    }

    return { clean, lemma };
  }

  // Strip invisible/waqf/sila marks while preserving vocalization diacritics and special category glyphs
  let text = rawToken
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640\u06E5\u06E6]/g, '')
    .replace(/[ۥۦ]/g, '')
    .replace(/ے/g, 'ي');

  const escapedSpecial = specialChars
    .map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('');

  if (rules.normalizeAlifsInLexical) {
    text = text.replace(/\u0671/g, 'ا');
  }
  const allowedWithMarksRe = new RegExp(`[^\\u0621-\\u064A\\u0671\\u064B-\\u065F\\u0670${escapedSpecial}]`, 'g');
  text = text.replace(allowedWithMarksRe, '').trim();

  if (rules.normalizeTaaMarbutaToHaaInLexical) {
    text = text.replace(/ة/g, 'ه');
  }
  if (!rules.preserveStandaloneHamzaInLexical) {
    text = text.replace(/ء/g, '');
  }

  text = text.trim();
  const hasArabicOrSpecialRe = new RegExp(`[\\u0621-\\u064A\\u0671${escapedSpecial}]`);
  if (!text || !hasArabicOrSpecialRe.test(text)) {
    return { clean: '', lemma: '' };
  }

  return { clean: text, lemma: text };
}

function getCachedCleanWord(raw: string): string {
  let res = cleanWordCache.get(raw);
  if (res === undefined) {
    res = cleanQuranicWord(raw);
    setBoundedCacheEntry(cleanWordCache, raw, res, MAX_TOKEN_CACHE_ENTRIES);
  }
  return res;
}

function getCachedLemma(rawToken: string, unify: boolean): string {
  if (!unify) {
    // استخدام الصيغة السطحية للكلمة بعد تنظيف محافظ وتطبيع إملائي معلن دون اشتقاق غير موثوق
    return rawToken;
  }
  let res = lemmaCache.get(rawToken);
  if (res === undefined) {
    res = toCanonicalLexicalLemma(rawToken, { inputStage: 'raw' });
    setBoundedCacheEntry(lemmaCache, rawToken, res, MAX_TOKEN_CACHE_ENTRIES);
  }
  return res;
}

export function analyzeSurahLexiconAdvanced(
  surah: QuranSurahCorpus, 
  excludeStopwords: boolean = false,
  unifyLemmas: boolean = true,
  corpusId?: string,
  standardOrStrategy: LexicalStandardInput = 'whitespace'
): SurahLexicalAnalysis {
  const resolvedProfile = resolveLexicalProfile(standardOrStrategy);
  const effectiveUnifyLemmas = unifyLemmas && resolvedProfile.wordRules?.lemmatizationEnabled !== false;
  const ayahs = surah.ayahs || [];
  const cid = corpusId || surah.mushaf || getCorpusId(surah);
  const cacheKey = buildSurahLexicalCacheKey(surah, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
  const cached = surahAnalysisCache.get(cacheKey);
  if (cached) {
    // Refresh LRU position
    setBoundedCacheEntry(surahAnalysisCache, cacheKey, cached, MAX_SURAH_CACHE_ENTRIES);
    return cached;
  }

  const wordCounts: Record<string, number> = {};
  const wordVariants: Record<string, Record<string, number>> = {};
  let totalTokens = 0;
  let stopwordsExcludedCount = 0;

  const activeWordRules = resolvedProfile.wordRules || DEFAULT_WORD_RULES;
  const isMorphClitics = activeWordRules.tokenizationStrategy === 'morphological_clitics';
  const stripDiacritics = activeWordRules.stripDiacriticsInLexical;
  const normalizeAlifs = activeWordRules.normalizeAlifsInLexical;
  const normalizeTaaMarbuta = activeWordRules.normalizeTaaMarbutaToHaaInLexical;

  const normalize = createLexicalTokenNormalizer(resolvedProfile, { unifyLemmas: effectiveUnifyLemmas });
  const processToken = (rawTok: string) => {
    const { clean, lemma } = normalize(rawTok);
    if (!clean || clean.length < 1 || !lemma || lemma.length < 1) return;

    if (
      excludeStopwords &&
      (effectiveUnifyLemmas && stripDiacritics
        ? isArabicFunctionWord(lemma, {
            inputStage: 'l5',
            surfaceL3: clean,
            stripDiacritics,
            normalizeAlifs,
            normalizeTaaMarbuta,
            unifyLemmas: true,
          })
        : isArabicFunctionWord(clean, {
            inputStage: 'l3',
            surfaceL3: clean,
            stripDiacritics,
            normalizeAlifs,
            normalizeTaaMarbuta,
            unifyLemmas: false,
          }))
    ) {
      stopwordsExcludedCount++;
      return;
    }

    wordCounts[lemma] = (wordCounts[lemma] || 0) + 1;
    totalTokens++;

    if (!wordVariants[lemma]) {
      wordVariants[lemma] = {};
    }
    wordVariants[lemma][clean] = (wordVariants[lemma][clean] || 0) + 1;
  };

  ayahs.forEach(ayah => {
    const text = ayah.textUthmani || ayah.textSimple || '';
    const units = tokenizeStatisticalUnitsDetailed(text, resolvedProfile);
    units.forEach(unit => {
      if (unit.isDetachedPrefix && isMorphClitics) return;
      processToken(unit.text);
    });
  });

  const uniqueTypes = Object.keys(wordCounts).length;
  const ttr = totalTokens > 0 ? uniqueTypes / totalTokens * 100 : null;
  const guiraudIndex = totalTokens > 0 ? uniqueTypes / Math.sqrt(totalTokens) : null;

  let hapaxCount = 0;
  const sortedWords = Object.entries(wordCounts)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'ar');
    });

  sortedWords.forEach(([_, count]) => {
    if (count === 1) hapaxCount++;
  });


  const hapaxPercentage = uniqueTypes > 0 
    ? hapaxCount / uniqueTypes * 100
    : null;

  // Average the one-based positions of words tied in frequency, including ties across the display limit.
  const rankMap = new Map<string, number>();
  for (let start = 0; start < sortedWords.length;) {
    let end = start + 1;
    while (end < sortedWords.length && sortedWords[end][1] === sortedWords[start][1]) end++;
    const rank = (start + 1 + end) / 2;
    for (let i = start; i < end; i++) rankMap.set(sortedWords[i][0], rank);
    start = end;
  }

  const topWords = sortedWords.slice(0, 30).map(([word, count]) => {
    const vMap = wordVariants[word];
    const variants: WordVariantCount[] | undefined = vMap && Object.keys(vMap).length > 1
      ? Object.entries(vMap)
          .map(([variant, vCount]) => ({ variant, count: vCount }))
          .sort((a, b) => b.count - a.count)
      : undefined;

    return {
      word,
      count,
      percentage: totalTokens > 0 ? Number(((count / totalTokens) * 100).toFixed(2)) : 0,
      rank: rankMap.get(word) || 1,
      variants
    };
  });

  const result: SurahLexicalAnalysis = {
    surahNumber: surah.number,
    surahName: surah.name,
    totalTokens,
    uniqueTypes,
    ttr,
    guiraudIndex,
    hapaxCount,
    hapaxPercentage,
    topWords,
    stopwordsExcludedCount,
    unifyLemmas: effectiveUnifyLemmas,
    rawWordCounts: wordCounts,
    rawWordVariants: wordVariants
  };

  setBoundedCacheEntry(surahAnalysisCache, cacheKey, result, MAX_SURAH_CACHE_ENTRIES);
  return result;
}

export function computeGlobalQuranLexicon(
  corpus: QuranSurahCorpus[],
  excludeStopwords: boolean = false,
  unifyLemmas: boolean = true,
  corpusId?: string,
  standardOrStrategy: LexicalStandardInput = 'whitespace'
): QuranGlobalLexicalStats {
  const resolvedProfile = resolveLexicalProfile(standardOrStrategy);
  const effectiveUnifyLemmas = unifyLemmas && resolvedProfile.wordRules?.lemmatizationEnabled !== false;
  const cid = corpusId || getCorpusId(corpus);
  const globalCacheKey = buildGlobalLexicalCacheKey(corpus, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
  const cachedGlobal = globalLexiconCache.get(globalCacheKey);
  if (cachedGlobal) {
    setBoundedCacheEntry(globalLexiconCache, globalCacheKey, cachedGlobal, MAX_GLOBAL_CACHE_ENTRIES);
    return cachedGlobal;
  }

  const globalCounts: Record<string, number> = {};
  const globalVariants: Record<string, Record<string, number>> = {};
  let totalTokens = 0;
  const surahRankings: QuranGlobalLexicalStats['surahRankings'] = [];

  corpus.forEach(surah => {
    const analysis = analyzeSurahLexiconAdvanced(surah, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
    surahRankings.push({
      surahNumber: surah.number,
      surahName: surah.name,
      totalTokens: analysis.totalTokens,
      uniqueTypes: analysis.uniqueTypes,
      ttr: analysis.ttr,
      guiraudIndex: analysis.guiraudIndex
    });

    if (analysis.rawWordCounts) {
      for (const [w, count] of Object.entries(analysis.rawWordCounts)) {
        globalCounts[w] = (globalCounts[w] || 0) + count;
        totalTokens += count;
      }
    }
    if (analysis.rawWordVariants) {
      for (const [lemma, vMap] of Object.entries(analysis.rawWordVariants)) {
        if (!globalVariants[lemma]) {
          globalVariants[lemma] = {};
        }
        for (const [clean, cCount] of Object.entries(vMap)) {
          globalVariants[lemma][clean] = (globalVariants[lemma][clean] || 0) + cCount;
        }
      }
    }
  });

  const uniqueTypes = Object.keys(globalCounts).length;
  const ttr = totalTokens > 0 ? uniqueTypes / totalTokens * 100 : null;

  const sortedGlobal = Object.entries(globalCounts).sort((a, b) => b[1] - a[1]);

  const topWords = sortedGlobal.slice(0, 30).map(([word, count], idx) => {
    const vMap = globalVariants[word];
    const variants: WordVariantCount[] | undefined = vMap && Object.keys(vMap).length > 1
      ? Object.entries(vMap)
          .map(([variant, vCount]) => ({ variant, count: vCount }))
          .sort((a, b) => b.count - a.count)
      : undefined;

    return {
      word,
      count,
      percentage: Number(((count / totalTokens) * 100).toFixed(2)),
      rank: idx + 1,
      variants
    };
  });

  const result: QuranGlobalLexicalStats = {
    totalTokens,
    uniqueTypes,
    ttr,
    topWords,
    surahRankings: surahRankings.sort((a, b) => (b.ttr ?? -1) - (a.ttr ?? -1) || a.surahNumber - b.surahNumber)
  };

  setBoundedCacheEntry(globalLexiconCache, globalCacheKey, result, MAX_GLOBAL_CACHE_ENTRIES);
  return result;
}

