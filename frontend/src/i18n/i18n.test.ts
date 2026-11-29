import { describe, expect, it } from 'vitest';
import { LANGUAGES, textDirection, translations, type Language } from './index';

const EXPECTED_LANGUAGES: Language[] = [
  'en', 'ru', 'uk', 'es', 'de', 'fr', 'pt', 'pl', 'tr', 'it', 'ar', 'zh', 'ko', 'ja',
];

describe('i18n dictionaries', () => {
  it('registers exactly the 14 supported languages', () => {
    expect(LANGUAGES.map((language) => language.code)).toEqual(EXPECTED_LANGUAGES);
    expect(Object.keys(translations).sort()).toEqual([...EXPECTED_LANGUAGES].sort());
  });

  it('has a substantial English base dictionary', () => {
    expect(Object.keys(translations.en).length).toBeGreaterThan(100);
  });

  it('translates every English key in all 14 languages with non-empty strings', () => {
    const baseKeys = Object.keys(translations.en);
    const missing: string[] = [];
    const blank: string[] = [];
    for (const code of EXPECTED_LANGUAGES) {
      const dictionary = translations[code] as Record<string, string | undefined>;
      for (const key of baseKeys) {
        const value = dictionary[key];
        if (typeof value !== 'string') {
          missing.push(`${code}.${key}`);
        } else if (value.trim() === '') {
          blank.push(`${code}.${key}`);
        }
      }
    }
    expect(missing, `missing translations: ${missing.join(', ')}`).toEqual([]);
    expect(blank, `blank translations: ${blank.join(', ')}`).toEqual([]);
  });

  it('sets RTL direction for Arabic only', () => {
    expect(textDirection('ar')).toBe('rtl');
    for (const code of EXPECTED_LANGUAGES) {
      if (code === 'ar') continue;
      expect(textDirection(code)).toBe('ltr');
    }
    expect(translations.ar.dashboard).toBe('لوحة التحكم');
  });
});
