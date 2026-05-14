import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import hi from './hi.json';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

// Restore persisted language preference synchronously (storage-adapter uses
// 'medsync:settings:language' for browser mode, a plain string value).
try {
  const savedLang = localStorage.getItem('medsync:settings:language');
  if (savedLang && ['en', 'hi'].includes(savedLang)) {
    i18n.changeLanguage(savedLang);
  }
} catch {
  // ignore — localStorage may be unavailable in some environments
}

export default i18n;
