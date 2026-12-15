import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  TRANSLATIONS,
  isSupportedLang,
  resolveInitialLang,
  type LangCode,
  type TranslationDict,
} from './index';

interface I18nContextValue {
  lang: LangCode;
  t: TranslationDict;
  setLang: (next: LangCode) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: DEFAULT_LANG,
  t: TRANSLATIONS[DEFAULT_LANG],
  setLang: () => undefined,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LangCode>(() => resolveInitialLang());

  const setLang = useCallback((next: LangCode) => {
    const normalized = isSupportedLang(next) ? next : DEFAULT_LANG;
    setLangState(normalized);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const t = TRANSLATIONS[lang] ?? TRANSLATIONS[DEFAULT_LANG];

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.title = t.meta.pageTitle;
    }
  }, [lang, t.meta.pageTitle]);

  const value = useMemo(() => ({ lang, t, setLang }), [lang, t, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
