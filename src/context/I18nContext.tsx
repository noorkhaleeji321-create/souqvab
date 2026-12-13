import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { translations } from '../translations.js';
import { Language } from '../../types.js';

export interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, fallback?: string) => string;
  translateCategory: (cat: string) => string;
  translateCondition: (cond: string) => string;
  isRTL: boolean;
  dir: 'rtl' | 'ltr';
  orderedLanguages: { code: Language; label: string; nativeName: string; shortCode: string; flag: string; order: number }[];
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const ORDERED_LANGUAGES: { code: Language; label: string; nativeName: string; shortCode: string; flag: string; order: number }[] = [
  { code: 'en', label: 'English', nativeName: 'English (Default)', shortCode: 'EN', flag: '🇬🇧', order: 1 },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية (المغرب)', shortCode: 'العربية', flag: '🇲🇦', order: 2 },
  { code: 'fr', label: 'French', nativeName: 'Français', shortCode: 'FR', flag: '🇫🇷', order: 3 },
];

const CATEGORY_KEY_MAP: Record<string, string> = {
  all: 'allCategories',
  electronics: 'catElectronics',
  fashion: 'catFashion',
  'home & garden': 'catHome',
  vehicles: 'catVehicles',
  appliances: 'catAppliances',
  'sports & hobbies': 'catSports',
  'beauty & care': 'catBeauty',
  'books & collectibles': 'catBooks'
};

const CONDITION_KEY_MAP: Record<string, string> = {
  all: 'allConditions',
  new: 'conditionNew',
  'like new': 'conditionLikeNew',
  good: 'conditionGood',
  used: 'usedProducts',
  fair: 'conditionFair'
};

export const I18nProvider = ({
  children,
  defaultLanguage = 'en'
}: {
  children: ReactNode;
  defaultLanguage?: Language;
}) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const stored = localStorage.getItem('souqvab_language') as Language;
      if (stored === 'en' || stored === 'ar' || stored === 'fr') {
        return stored;
      }
    } catch {}
    return defaultLanguage;
  });

  const applyDomAttributes = (lang: Language) => {
    try {
      const isArabic = lang === 'ar';
      document.documentElement.lang = lang;
      document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
      if (document.body) {
        document.body.dir = isArabic ? 'rtl' : 'ltr';
      }
    } catch {}
  };

  useEffect(() => {
    applyDomAttributes(language);
  }, [language]);

  const setLanguage = (lang: Language) => {
    if (lang !== 'en' && lang !== 'ar' && lang !== 'fr') return;
    setLanguageState(lang);
    try {
      localStorage.setItem('souqvab_language', lang);
    } catch {}
    applyDomAttributes(lang);
    try {
      window.dispatchEvent(new CustomEvent('language-changed', {
        detail: { language: lang, dir: lang === 'ar' ? 'rtl' : 'ltr' }
      }));
    } catch {}
  };

  const t = (key: string, fallback?: string): string => {
    const langDict = translations[language];
    if (langDict && langDict[key]) {
      return langDict[key];
    }
    if (language !== 'en' && translations['en'] && translations['en'][key]) {
      return translations['en'][key];
    }
    return fallback !== undefined ? fallback : key;
  };

  const translateCategory = (cat: string): string => {
    if (!cat) return '';
    const key = CATEGORY_KEY_MAP[cat.trim().toLowerCase()];
    return key ? t(key, cat) : cat;
  };

  const translateCondition = (cond: string): string => {
    if (!cond) return '';
    const key = CONDITION_KEY_MAP[cond.trim().toLowerCase()];
    return key ? t(key, cond) : cond;
  };

  const isRTL = language === 'ar';
  const dir = isRTL ? 'rtl' : 'ltr';

  return (
    <I18nContext.Provider
      value={{
        language,
        setLanguage,
        t,
        translateCategory,
        translateCondition,
        isRTL,
        dir,
        orderedLanguages: ORDERED_LANGUAGES
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useTranslation = () => {
  const context = useContext(I18nContext);
  if (!context) {
    return {
      language: 'en' as Language,
      setLanguage: () => {},
      t: (key: string, fallback?: string) => fallback || key,
      translateCategory: (cat: string) => cat,
      translateCondition: (cond: string) => cond,
      isRTL: false,
      dir: 'ltr' as const,
      orderedLanguages: ORDERED_LANGUAGES
    };
  }
  return context;
};
