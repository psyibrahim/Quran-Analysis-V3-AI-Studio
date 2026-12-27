import type { SurahData } from '../types';

// Ratios in [0,1]. -1 is the existing matrix sentinel for an undefined metric.
export function letterCosine(a: SurahData, b: SurahData, symbols?: string[]): number {
  const u = a.letters?.plainCounts ?? a.letters?.plainPercentages;
  const v = b.letters?.plainCounts ?? b.letters?.plainPercentages;
  if (!u || !v) return -1;
  const keys = symbols?.length ? symbols : [...new Set([...Object.keys(u), ...Object.keys(v)])].sort();
  let dot = 0, x2 = 0, y2 = 0;
  for (const k of keys) {
    const x = u[k] ?? 0, y = v[k] ?? 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return -1;
    dot += x * y;
    x2 += x * x;
    y2 += y * y;
  }
  if (!x2 || !y2) return -1;
  if (a === b) return 1;
  return Math.min(1, dot / (Math.sqrt(x2) * Math.sqrt(y2)));
}

export function letterMatrix(surahs: SurahData[], symbols?: string[]): number[][] {
  const matrix = surahs.map(() => new Array<number>(surahs.length));
  for (let i = 0; i < surahs.length; i++) {
    for (let j = i; j < surahs.length; j++) {
      matrix[i][j] = matrix[j][i] = letterCosine(surahs[i], surahs[j], symbols);
    }
  }
  return matrix;
}

export function includingTies<T>(items: T[], limit: number, score: (item: T) => number): T[] {
  let end = Math.max(0, Math.floor(limit));
  if (end === 0) return [];
  while (end < items.length && score(items[end]) === score(items[end - 1])) end++;
  return items.slice(0, end);
}
