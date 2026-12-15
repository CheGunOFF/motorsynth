import { EN_DICT, FR_DICT, RU_DICT, ES_DICT, DE_DICT } from './localesCore';
import { ZH_DICT, JA_DICT, PT_DICT, IT_DICT, KO_DICT } from './localesGlobal';
import { DEFAULT_LANG, SUPPORTED_LANGUAGES, type LangCode, type TranslationDict } from './types';

export { DEFAULT_LANG, SUPPORTED_LANGUAGES };
export type { LangCode, LanguageMeta, TranslationDict } from './types';
export { EN_PRESET_COPY, getPresetLocalized } from './presetTranslations';

export const LANG_STORAGE_KEY = 'motorsynth_lang_v1';

export const TRANSLATIONS: Record<LangCode, TranslationDict> = {
  en: EN_DICT,
  fr: FR_DICT,
  ru: RU_DICT,
  es: ES_DICT,
  de: DE_DICT,
  zh: ZH_DICT,
  ja: JA_DICT,
  pt: PT_DICT,
  it: IT_DICT,
  ko: KO_DICT,
};

export function isSupportedLang(value: string | null | undefined): value is LangCode {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(TRANSLATIONS, value.toLowerCase());
}

export function resolveInitialLang(): LangCode {
  if (typeof window === 'undefined') return DEFAULT_LANG;
  try {
    const urlLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (isSupportedLang(urlLang)) return urlLang;
  } catch {
    // Ignore URL parse errors
  }
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY)?.toLowerCase();
    if (isSupportedLang(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_LANG;
}

export function formatDisplacementLocalized(liters: number, t: TranslationDict): string {
  if (liters < 0.6) {
    return `${Math.round(liters * 1000)} ${t.units.cc}`;
  }
  return `${liters.toFixed(1)} ${t.units.liters}`;
}

export function formatFileSizeLocalized(bytes: number, t: TranslationDict): string {
  if (bytes < 1024) return `${bytes} ${t.units.bytes}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${t.units.kb}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${t.units.mb}`;
}
