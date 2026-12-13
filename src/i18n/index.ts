import AsyncStorage from '@react-native-async-storage/async-storage';
import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { I18nManager } from 'react-native';

import en from './en';
import he from './he';

export type Lang = 'en' | 'he';
export type LangPref = 'system' | Lang;

const PREF_KEY = 'breadbox.language';

export function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode?.toLowerCase();
  return code === 'he' || code === 'iw' ? 'he' : 'en';
}

export function resolveLang(pref: LangPref): Lang {
  return pref === 'system' ? deviceLang() : pref;
}

export async function getLangPref(): Promise<LangPref> {
  const v = await AsyncStorage.getItem(PREF_KEY);
  return v === 'en' || v === 'he' ? v : 'system';
}

/**
 * Makes the native layout direction match the language. React Native only
 * applies a direction change after a reload, so we reload once if needed.
 * Returns true when a reload was started.
 */
async function syncDirection(lang: Lang): Promise<boolean> {
  const wantRTL = lang === 'he';
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === wantRTL) return false;
  I18nManager.forceRTL(wantRTL);
  try {
    await reloadAppAsync('Switching text direction');
    return true;
  } catch {
    // reload not available (e.g. tests): direction applies on next launch
    return false;
  }
}

let initialized = false;

export async function initI18n(): Promise<void> {
  if (initialized) return;
  const lang = resolveLang(await getLangPref());
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, he: { translation: he } },
    lng: lang,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  initialized = true;
  await syncDirection(lang);
}

export async function setLangPref(pref: LangPref): Promise<void> {
  await AsyncStorage.setItem(PREF_KEY, pref);
  const lang = resolveLang(pref);
  await i18n.changeLanguage(lang);
  await syncDirection(lang);
}

export const isRTL = () => I18nManager.isRTL;

/** Plural helper that doesn't depend on Intl.PluralRules (not on every Android). */
export function usePlural() {
  const { t } = useTranslation();
  return (key: string, n: number, extra: Record<string, unknown> = {}) =>
    t(`${key}_${n === 1 ? 'one' : 'other'}`, { n, ...extra });
}

export { i18n };
