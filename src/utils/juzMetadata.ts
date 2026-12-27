import type { QuranAyah } from '../types';
import warsh from '../data/madani/quranCorpus_madani.json';
import { getHizbForVerse } from '../data/quranHizbBoundaries';

// A comparative boundary is a reason to flag disagreement, never an authority
// for assigning a new juz. Raw data remain available for the source audit.
const disputed = new Set<number>();
for (const surah of warsh) {
  for (const ayah of surah.ayahs) {
    const hizb = getHizbForVerse(surah.number, ayah.numberInSurah, ayah.numberInHafs);
    if (Math.ceil(hizb / 2) !== ayah.juz) disputed.add(ayah.numberInQuran);
  }
}

export function availableJuz(ayah: QuranAyah, isWarsh = Array.isArray(ayah.numberInHafs)): number | null {
  if (!Number.isInteger(ayah.juz) || ayah.juz < 1 || ayah.juz > 30) return null;
  return isWarsh && disputed.has(ayah.numberInQuran) ? null : ayah.juz;
}

export function withJuzStatus(ayah: QuranAyah, isWarsh: boolean): QuranAyah {
  const juz = availableJuz(ayah, isWarsh);
  return juz === ayah.juz ? ayah : { ...ayah, juz };
}
