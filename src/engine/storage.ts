import { EngineConfig, SavedPreset } from './types';

const STORAGE_KEY = 'motorsynth_saved_presets_v1';
const SEEDS_STORAGE_KEY = 'motorsynth_saved_seeds_v1';

export interface SavedSoundSeed {
  id: string;
  name: string;
  seed: string;
  savedAt: string;
  summary: string;
}

export function loadSavedPresets(): SavedPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p.id === 'string' && p.config);
  } catch {
    return [];
  }
}

export function saveUserPreset(name: string, config: EngineConfig): SavedPreset[] {
  const existing = loadSavedPresets();
  const now = Date.now();
  const id = `custom-${now}`;
  const cleanName = name.trim() || config.name;
  const preset: SavedPreset = {
    id,
    name: cleanName,
    savedAt: new Date(now).toISOString(),
    config: { ...config, id, name: cleanName, shortName: cleanName },
  };
  const next = [preset, ...existing].slice(0, 24);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteUserPreset(id: string): SavedPreset[] {
  const next = loadSavedPresets().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadSavedSeeds(): SavedSoundSeed[] {
  try {
    const raw = window.localStorage.getItem(SEEDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.id === 'string' && typeof s.seed === 'string');
  } catch {
    return [];
  }
}

export function saveUserSoundSeed(
  name: string,
  seed: string,
  config: EngineConfig
): SavedSoundSeed[] {
  const existing = loadSavedSeeds().filter((item) => item.seed !== seed);
  const summary = `${config.cylinders} cyl · ${config.displacementL.toFixed(1)}L · ${config.redlineRpm} RPM`;
  const entry: SavedSoundSeed = {
    id: `seed-${Date.now()}`,
    name: name.trim() || config.name,
    seed: seed.trim(),
    savedAt: new Date().toISOString(),
    summary,
  };
  const next = [entry, ...existing].slice(0, 32);
  try {
    window.localStorage.setItem(SEEDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteUserSoundSeed(id: string): SavedSoundSeed[] {
  const next = loadSavedSeeds().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(SEEDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
