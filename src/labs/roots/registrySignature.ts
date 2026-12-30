import type { OccurrenceRegistry } from '../wordFrequencies/types';
import { contentId } from '../../utils/statisticalIdentity';

export function registrySignature(registry: OccurrenceRegistry) {
  return contentId([registry.riwayah, registry.occurrences.map(w => [w.surah, w.ayah, w.wordIndex, w.rawText])]);
}
