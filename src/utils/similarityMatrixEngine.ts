import { contentId, remember } from './statisticalIdentity';
import { letterMatrix } from './letterCosine';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * High-performance similarity matrix engine for the 114x114 Surah comparison network.
 * Pre-extracts per-surah feature vectors once (114 items instead of 12,882 redundant calls),
 * then executes vector operations in sub-milliseconds while maintaining 100.0% exact
 * mathematical fidelity to the canonical formulas.
 */

import { SurahData, MushafType } from '../types';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { getTerminalCategories } from './statisticalStandardsEngine';
import { calculatePhoneticStats } from './phonetics';
import { 
  calculateLettersSimilarity, calculateVerseEndingsSimilarity,
  getCadenceBounds, 
  getSurahWordFrequencyMap,
  getWordRulesSignature,
  isDefaultWordRules,
  resolveSurahMushaf,
  SimilarityCriterionId 
} from './similarityMetrics';

export interface PrecomputedSurahFeatures {
  // 1. Phonetics (14 dimensions including unclassifiedPercentage)
  phoneticVectors: Float64Array[];
  phoneticNorms: Float64Array;

  // 2. Verse Endings
  verseEndingMaps: Map<string, number>[];
  verseEndingNorms: Float64Array;

  // 3. Diacritics (9 dimensions)
  diacriticVectors: Float64Array[];
  diacriticNorms: Float64Array;

  // 4. Cadence (4 normalized coordinates)
  cadenceVectors: Float64Array[];

  // 5. Vocabulary
  vocabProbMaps: Map<string, number>[];
  vocabWordsList: string[][];
  vocabSumP: Float64Array;
}

// Per-array & per-profile/corpus feature cache to ensure extraction runs once per dataset+profile+corpus
const featureWeakCache = new WeakMap<SurahData[], Map<string, PrecomputedSurahFeatures>>();

/**
 * Extracts and normalizes feature vectors for all Surahs in O(N).
 */
export function extractSurahFeatures(
  allSurahs: SurahData[],
  profile?: StatisticalStandardProfile,
  corpusId?: string
): PrecomputedSurahFeatures {
  const categorySymbols = profile ? getTerminalCategories(profile).map(c => c.symbol) : undefined;
  const wordRulesSig = profile?.wordRules ? getWordRulesSignature(profile.wordRules) : 'default';
  const cacheKey = contentId([corpusId,profile,wordRulesSig,categorySymbols,allSurahs]);

  let innerCache = featureWeakCache.get(allSurahs);
  if (innerCache && innerCache.has(cacheKey)) {
    return innerCache.get(cacheKey)!;
  }

  const count = allSurahs.length;

  // 1. Phonetic 14-dimensional vectors (includes unclassifiedPercentage)
  const phoneticVectors: Float64Array[] = new Array(count);
  const phoneticNorms: Float64Array = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const s = allSurahs[i];
    const p = calculatePhoneticStats(s.letters?.plainCounts || {});
    const v = new Float64Array([
      p.makharij.halq.percentage,
      p.makharij.lisan.percentage,
      p.makharij.shafatan.percentage,
      p.makharij.jawf.percentage,
      p.voice.hams.percentage,
      p.voice.jahr.percentage,
      p.strength.shiddah.percentage,
      p.strength.bayniyyah.percentage,
      p.strength.rakhawah.percentage,
      p.elevation.istiila.percentage,
      p.elevation.istifal.percentage,
      p.specialTraits.qalqalah.percentage,
      p.specialTraits.ghunnah.percentage,
      p.unclassifiedPercentage
    ]);
    phoneticVectors[i] = v;
    let sumSq = 0;
    for (let k = 0; k < 14; k++) sumSq += v[k] * v[k];
    phoneticNorms[i] = Math.sqrt(sumSq);
  }

  // 2. Verse Endings distributions
  const verseEndingMaps: Map<string, number>[] = new Array(count);
  const verseEndingNorms: Float64Array = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const s = allSurahs[i];
    const map = new Map<string, number>();
    let sumSq = 0;
    const endings = s.ayahs?.verseEndings || [];
    for (let k = 0; k < endings.length; k++) {
      const e = endings[k];
      map.set(e.pattern, e.count ?? e.percentage);
      sumSq += (e.count ?? e.percentage) ** 2;
    }
    verseEndingMaps[i] = map;
    verseEndingNorms[i] = Math.sqrt(sumSq);
  }

  // 3. Diacritics 9-dimensional vectors
  const diacriticVectors: Float64Array[] = new Array(count);
  const diacriticNorms: Float64Array = new Float64Array(count);
  const marks = [
    'fatha', 'damma', 'kasra', 'sukun', 
    'tanweenFath', 'tanweenDamm', 'tanweenKasr', 
    'shaddah', 'maddah'
  ] as const;
  for (let i = 0; i < count; i++) {
    const s = allSurahs[i];
    const d = s.diacritics;
    const v = new Float64Array(9);
    let sumSq = 0;
    if (d && d.total && d.total > 0) {
      for (let k = 0; k < 9; k++) {
        const val = (d[marks[k]] as number || 0) / d.total;
        v[k] = val;
        sumSq += val * val;
      }
    }
    diacriticVectors[i] = v;
    diacriticNorms[i] = Math.sqrt(sumSq);
  }

  // 4. Cadence 4-coordinate normalized space
  const bounds = getCadenceBounds(allSurahs, corpusId);
  const cadenceVectors: Float64Array[] = new Array(count);
  const keys = ['avgAyahLengthWords', 'avgAyahLengthChars', 'verseLengthStdDev', 'avgWordLength'] as const;
  for (let i = 0; i < count; i++) {
    const s = allSurahs[i];
    const v = new Float64Array(4);
    for (let k = 0; k < 4; k++) {
      const key = keys[k];
      const range = (bounds[key].max - bounds[key].min) || 1;
      v[k] = ((s[key] || 0) - bounds[key].min) / range;
    }
    cadenceVectors[i] = v;
  }

  // 5. Vocabulary normalized word relative probabilities (respecting active profile wordRules & corpusId)
  const vocabProbMaps: Map<string, number>[] = new Array(count);
  const vocabWordsList: string[][] = new Array(count);
  const vocabSumP = new Float64Array(count);

  const explicitCorpusMushaf: MushafType | undefined =
    corpusId === 'kufi' || corpusId === 'madani' ? corpusId : undefined;
  const datasetMushaf = explicitCorpusMushaf || allSurahs[0]?.mushaf || resolveSurahMushaf(allSurahs[0]);

  for (let i = 0; i < count; i++) {
    const s = allSurahs[i];
    const sMushaf: MushafType = explicitCorpusMushaf || s.mushaf || datasetMushaf;
    const freq: Record<string, number> =
      (s as any)?.wordFrequencies ||
      (s?.number ? getSurahWordFrequencyMap(s.number, sMushaf, undefined, profile) : {});
    const nWords = Object.values(freq).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
    const probMap = new Map<string, number>();
    const words: string[] = [];
    let sumP = 0;
    if (nWords > 0) {
      for (const [w, c] of Object.entries(freq)) {
        const num = Number(c);
        if (Number.isFinite(num) && num > 0) {
          const p = num / nWords;
          probMap.set(w, p);
          words.push(w);
          sumP += p;
        }
      }
    }
    vocabProbMaps[i] = probMap;
    vocabWordsList[i] = words;
    vocabSumP[i] = sumP;
  }

  const features: PrecomputedSurahFeatures = {
    phoneticVectors,
    phoneticNorms,
    verseEndingMaps,
    verseEndingNorms,
    diacriticVectors,
    diacriticNorms,
    cadenceVectors,
    vocabProbMaps,
    vocabWordsList,
    vocabSumP
  };

  if (!innerCache) {
    innerCache = new Map<string, PrecomputedSurahFeatures>();
    featureWeakCache.set(allSurahs, innerCache);
  }
  remember(innerCache,cacheKey,features,6);
  return features;
}

/**
 * Computes the full N×N similarity matrix for any criterion.
 * Guarantees exact mathematical equivalence to the canonical pairwise functions.
 */
export function computeSimilarityMatrix(
  criterion: SimilarityCriterionId,
  allSurahs: SurahData[],
  baseLettersMatrix?: number[][],
  features?: PrecomputedSurahFeatures,
  profile?: StatisticalStandardProfile,
  corpusId?: string
): number[][] {
  const count = allSurahs.length;

  if (criterion === 'letters') {
    return letterMatrix(allSurahs, profile && getTerminalCategories(profile).map(c => c.symbol));
  }

  const feat = features || extractSurahFeatures(allSurahs, profile, corpusId);
  const mat: number[][] = Array.from({ length: count }, () => new Array(count).fill(0));

  // Initialize diagonal identity (100.0)
  for (let i = 0; i < count; i++) {
    mat[i][i] = 100;
  }

  switch (criterion) {
    case 'phonetics': {
      const { phoneticVectors, phoneticNorms } = feat;
      for (let i = 0; i < count; i++) {
        const v1 = phoneticVectors[i];
        const norm1 = phoneticNorms[i];
        for (let j = i + 1; j < count; j++) {
          const v2 = phoneticVectors[j];
          const norm2 = phoneticNorms[j];
          if (norm1 === 0 || norm2 === 0) {
            mat[i][j] = 0;
            mat[j][i] = 0;
            continue;
          }
          let dot = 0;
          for (let k = 0; k < 14; k++) {
            dot += v1[k] * v2[k];
          }
          const sim = ((dot / (norm1 * norm2)) * 100);
          mat[i][j] = sim;
          mat[j][i] = sim;
        }
      }
      break;
    }

    case 'verse_endings': {
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          mat[i][j] = mat[j][i] = calculateVerseEndingsSimilarity(allSurahs[i], allSurahs[j]).similarity;
        }
      }
      break;
    }

    case 'diacritics': {
      const { diacriticVectors, diacriticNorms } = feat;
      for (let i = 0; i < count; i++) {
        const v1 = diacriticVectors[i];
        const norm1 = diacriticNorms[i];
        for (let j = i + 1; j < count; j++) {
          const v2 = diacriticVectors[j];
          const norm2 = diacriticNorms[j];
          if (norm1 === 0 || norm2 === 0) {
            mat[i][j] = 0;
            mat[j][i] = 0;
            continue;
          }
          let dot = 0;
          for (let k = 0; k < 9; k++) {
            dot += v1[k] * v2[k];
          }
          const sim = ((dot / (norm1 * norm2)) * 100);
          mat[i][j] = sim;
          mat[j][i] = sim;
        }
      }
      break;
    }

    case 'cadence': {
      const { cadenceVectors } = feat;
      for (let i = 0; i < count; i++) {
        const v1 = cadenceVectors[i];
        for (let j = i + 1; j < count; j++) {
          const v2 = cadenceVectors[j];
          let sumSq = 0;
          for (let k = 0; k < 4; k++) {
            const diff = v1[k] - v2[k];
            sumSq += diff * diff;
          }
          const dist = Math.sqrt(sumSq) / 2; // Math.sqrt(4) === 2
          const sim = (Math.max(0, 1 - dist) * 100);
          mat[i][j] = sim;
          mat[j][i] = sim;
        }
      }
      break;
    }

    case 'vocabulary': {
      const { vocabProbMaps, vocabWordsList, vocabSumP } = feat;
      for (let i = 0; i < count; i++) {
        const map1 = vocabProbMaps[i];
        if (map1.size === 0) mat[i][i] = -1;
        const words1 = vocabWordsList[i];
        for (let j = i + 1; j < count; j++) {
          const map2 = vocabProbMaps[j];
          const words2 = vocabWordsList[j];

          if (map1.size === 0 || map2.size === 0) {
            mat[i][j] = -1;
            mat[j][i] = -1;
            continue;
          }

          const [smallerWords, smallerMap, largerMap] = words1.length < words2.length
            ? [words1, map1, map2]
            : [words2, map2, map1];

          let intersectionSum = 0;
          for (let k = 0; k < smallerWords.length; k++) {
            const w = smallerWords[k];
            const p2 = largerMap.get(w);
            if (p2 !== undefined) {
              const p1 = smallerMap.get(w)!;
              intersectionSum += Math.min(p1, p2);
            }
          }

          const unionSum = vocabSumP[i] + vocabSumP[j] - intersectionSum;
          let similarity = 0;
          if (unionSum > 0) {
            if (Math.abs(unionSum - intersectionSum) < 1e-12) {
              similarity = 100.0;
            } else {
              similarity = (intersectionSum / unionSum) * 100;
            }
          }

          if (!Number.isFinite(similarity) || similarity < 0) similarity = 0;
          else if (similarity > 100) similarity = 100;

          mat[i][j] = similarity;
          mat[j][i] = similarity;
        }
      }
      break;
    }

    case 'composite': {
      // Composite is linear combination of all 6 dimensions:
      // (0.25 * l) + (0.15 * p) + (0.20 * e) + (0.15 * d) + (0.15 * c) + (0.10 * v)
      const pMat = computeSimilarityMatrix('phonetics', allSurahs, baseLettersMatrix, feat, profile, corpusId);
      const eMat = computeSimilarityMatrix('verse_endings', allSurahs, baseLettersMatrix, feat, profile, corpusId);
      const dMat = computeSimilarityMatrix('diacritics', allSurahs, baseLettersMatrix, feat, profile, corpusId);
      const cMat = computeSimilarityMatrix('cadence', allSurahs, baseLettersMatrix, feat, profile, corpusId);
      const vMat = computeSimilarityMatrix('vocabulary', allSurahs, baseLettersMatrix, feat, profile, corpusId);

      const categorySymbols = profile ? getTerminalCategories(profile).map(c => c.symbol) : undefined;

      for (let i = 0; i < count; i++) {
        mat[i][i] = vMat[i][i] < 0 || calculateLettersSimilarity(allSurahs[i], allSurahs[i], categorySymbols) < 0 ? -1 : 100;
        for (let j = i + 1; j < count; j++) {
          const l = calculateLettersSimilarity(allSurahs[i], allSurahs[j], categorySymbols);
          const p = pMat[i][j];
          const e = eMat[i][j];
          const d = dMat[i][j];
          const c = cMat[i][j];
          const v = vMat[i][j];

          if (v === -1 || l < 0) {
            mat[i][j] = -1;
            mat[j][i] = -1;
            continue;
          }

          const score = (0.25 * l) + (0.15 * p) + (0.20 * e) + (0.15 * d) + (0.15 * c) + (0.10 * v);
          mat[i][j] = score;
          mat[j][i] = score;
        }
      }
      break;
    }

    default: {
      return baseLettersMatrix || mat;
    }
  }

  return mat;
}
