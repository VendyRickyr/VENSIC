import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';

import en from './locales/en.json';
import id from './locales/id.json';
import ms from './locales/ms.json';
import es from './locales/es.json';
import pt from './locales/pt.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import it from './locales/it.json';
import nl from './locales/nl.json';
import ru from './locales/ru.json';
import uk from './locales/uk.json';
import pl from './locales/pl.json';
import tr from './locales/tr.json';
import ar from './locales/ar.json';
import fa from './locales/fa.json';
import hi from './locales/hi.json';
import bn from './locales/bn.json';
import th from './locales/th.json';
import vi from './locales/vi.json';
import fil from './locales/fil.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import zhHans from './locales/zh-Hans.json';
import zhHant from './locales/zh-Hant.json';

export const RTL_LANGUAGES = ['ar', 'fa'];

export const AVAILABLE_LANGUAGES: { code: string; native: string }[] = [
  { code: 'id', native: 'Bahasa Indonesia' },
  { code: 'en', native: 'English' },
  { code: 'ms', native: 'Melayu' },
  { code: 'es', native: 'Español' },
  { code: 'pt', native: 'Português' },
  { code: 'fr', native: 'Français' },
  { code: 'de', native: 'Deutsch' },
  { code: 'it', native: 'Italiano' },
  { code: 'nl', native: 'Nederlands' },
  { code: 'ru', native: 'Русский' },
  { code: 'uk', native: 'Українська' },
  { code: 'pl', native: 'Polski' },
  { code: 'tr', native: 'Türkçe' },
  { code: 'ar', native: 'العربية' },
  { code: 'fa', native: 'فارسی' },
  { code: 'hi', native: 'हिन्दी' },
  { code: 'bn', native: 'বাংলা' },
  { code: 'th', native: 'ไทย' },
  { code: 'vi', native: 'Tiếng Việt' },
  { code: 'fil', native: 'Filipino' },
  { code: 'ja', native: '日本語' },
  { code: 'ko', native: '한국어' },
  { code: 'zh-Hans', native: '中文简体' },
  { code: 'zh-Hant', native: '中文繁體' },
];

export const resources = {
  id: { translation: id },
  en: { translation: en },
  ms: { translation: ms },
  es: { translation: es },
  pt: { translation: pt },
  fr: { translation: fr },
  de: { translation: de },
  it: { translation: it },
  nl: { translation: nl },
  ru: { translation: ru },
  uk: { translation: uk },
  pl: { translation: pl },
  tr: { translation: tr },
  ar: { translation: ar },
  fa: { translation: fa },
  hi: { translation: hi },
  bn: { translation: bn },
  th: { translation: th },
  vi: { translation: vi },
  fil: { translation: fil },
  ja: { translation: ja },
  ko: { translation: ko },
  'zh-Hans': { translation: zhHans },
  'zh-Hant': { translation: zhHant },
};

function deviceLanguage(): string {
  const locales = Localization.getLocales();
  const code = locales[0]?.languageTag || 'en-US';
  // Map device locale to available code.
  const map: Record<string, string> = {
    'id': 'id', 'id-ID': 'id',
    'ms': 'ms', 'ms-MY': 'ms',
    'es': 'es',
    'pt': 'pt', 'pt-BR': 'pt', 'pt-PT': 'pt',
    'fr': 'fr',
    'de': 'de',
    'it': 'it',
    'nl': 'nl',
    'ru': 'ru',
    'uk': 'uk',
    'pl': 'pl',
    'tr': 'tr',
    'ar': 'ar',
    'fa': 'fa',
    'hi': 'hi',
    'bn': 'bn',
    'th': 'th',
    'vi': 'vi',
    'fil': 'fil', 'tl': 'fil',
    'ja': 'ja',
    'ko': 'ko',
    'zh': 'zh-Hans', 'zh-CN': 'zh-Hans', 'zh-SG': 'zh-Hans',
    'zh-TW': 'zh-Hant', 'zh-HK': 'zh-Hant', 'zh-MO': 'zh-Hant',
  };
  if (map[code]) return map[code];
  const lang = code.split('-')[0];
  return map[lang] || (AVAILABLE_LANGUAGES.some((l) => l.code === lang) ? lang : 'en');
}

export async function applyLanguage(lang: string, rtlOverride?: boolean) {
  const resolved = lang === 'auto' ? deviceLanguage() : lang;
  await i18n.changeLanguage(resolved);
  const rtl = RTL_LANGUAGES.includes(resolved);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
    // Reload not triggered; UI updates partially.
  }
  await AsyncStorage.setItem('vensic.language.resolved', resolved);
}

export function initI18n(initialLanguage: string = 'auto') {
  const resolved = initialLanguage === 'auto' ? deviceLanguage() : initialLanguage;
  i18n.use(initReactI18next).init({
    resources,
    lng: resolved,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
  const rtl = RTL_LANGUAGES.includes(resolved);
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return i18n;
}
