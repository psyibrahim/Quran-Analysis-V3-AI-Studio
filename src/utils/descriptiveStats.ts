/** Complete observations only. CV is a percentage for a positive mean. */
export function describe(values: readonly number[]) {
  const n = values.length;
  if (!n || !values.every(Number.isFinite)) return null;
  const sorted = [...values].sort((a,b) => a-b);
  const mid = Math.floor(n/2);
  const median = n%2 ? sorted[mid] : sorted[mid-1]/2 + sorted[mid]/2;
  const origin = sorted[mid];
  const offset = sorted.reduce((sum,x) => sum + (x-origin)/n, 0);
  const mean = origin + offset;
  // Center before subtracting the mean, retaining small spreads around large values.
  const ss = sorted.reduce((sum,x) => sum + ((x-origin)-offset)**2, 0);
  if (!Number.isFinite(mean) || !Number.isFinite(ss)) return null;
  const populationVariance = ss/n;
  const sampleVariance = n>1 ? ss/(n-1) : null;
  const populationSD = Math.sqrt(populationVariance);
  const cv = mean > 0 ? populationSD/mean*100 : null;
  return { mean, median, min: sorted[0], max: sorted[n-1], populationVariance,
    populationSD, sampleVariance, sampleSD: sampleVariance === null ? null : Math.sqrt(sampleVariance),
    cv: Number.isFinite(cv) ? cv : null };
}

export function describeVerseLengths(words: number[], chars: number[], analyticalUnits: number[]) {
  return { words: describe(words), chars: describe(chars), analyticalUnits: describe(analyticalUnits) };
}
