export type UiExperienceMode = 'default' | 'classic-reader';

export const UI_EXPERIENCE_MODE_STORAGE_KEY = 'quran_ui_experience_mode';

// A missing preference is distinct from an explicit choice of "واجهة".
export function resolveUiExperienceMode(raw: unknown): UiExperienceMode | null {
  return raw === 'classic-reader' || raw === 'default' ? raw : null;
}

export function loadUiExperienceMode(
  storage?: Pick<Storage, 'getItem'> | null
): UiExperienceMode | null {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) return null;
    return resolveUiExperienceMode(targetStorage.getItem(UI_EXPERIENCE_MODE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveUiExperienceMode(
  mode: UiExperienceMode,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) return;
    targetStorage.setItem(UI_EXPERIENCE_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors in restricted contexts
  }
}
