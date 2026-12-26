// Picks the words of a language. A word with no translation shows in English (34.4.17).

import { en } from './en.ts';
import { id } from './id.ts';

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
type Partly<T> = { [K in keyof T]?: T[K] extends string ? string : Partly<T[K]> };

export type Messages = Widen<typeof en>;
export type Translation = Partly<Messages>;
export type Language = 'en' | 'id';

/** The team adds a language with a new translation file and one line here (34.4.16). */
const translations: Record<Exclude<Language, 'en'>, Translation> = { id };

export const LANGUAGES: readonly Language[] = ['en', 'id'];

export function toLanguage(value: unknown): Language {
  return LANGUAGES.find((language) => language === value) ?? 'en';
}

interface Words {
  [key: string]: string | Words;
}

export function withFallback(base: Words, over: Words): Words {
  const merged: Words = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const under = base[key];
    if (typeof value === 'string') {
      if (value.trim() !== '') merged[key] = value;
    } else if (typeof under === 'object') merged[key] = withFallback(under, value);
  }
  return merged;
}

export function messages(language: Language): Messages {
  if (language === 'en') return en;
  return withFallback(en, translations[language] as Words) as unknown as Messages;
}

/** Fills {name} places. A place with no value stays as it is, so a test or a person sees it. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (place, name: string) => (name in values ? String(values[name]) : place));
}
