"use client";

// The website's own text in English, French and Dutch.
//
// The English sentence IS the key: `tr("Sign In")`. A string with no entry in
// fr.ts / nl.ts shows in English, so new copy works before it is translated.
// Values go in by name, never by joining strings: `tr("{n} events", { n })`.
// Event titles, descriptions and anything a person typed are never passed here.
import { useEffect } from "react";
import { useLanguageStore, type Language } from "@eventmind/store";
import { fr } from "./fr";
import { nl } from "./nl";

/** A value that itself depends on the language: another key, or a moment. Lets a
 *  server component hand a whole sentence to <T>. `en` is the English locale. */
type Localized = { tr: string } | ({ iso: string; en: string } & Intl.DateTimeFormatOptions);
type Vars = Record<string, string | number | null | undefined | Localized>;
export interface Translate {
  (text: string, vars?: Vars): string;
  /** The locale to format dates and numbers with: the caller's own for English. */
  locale: (english: string) => string;
}

const DICTIONARIES: Record<Language, Record<string, string>> = { en: {}, fr, nl };

const translator = (language: Language): Translate => {
  const locale = (english: string) => (language === "en" ? english : `${language}-BE`);
  const translate = (text: string, vars?: Vars) => {
    const dictionary = DICTIONARIES[language];
    const lookup = (key: string) => (Object.hasOwn(dictionary, key) ? dictionary[key] : key);
    const print = (value: Vars[string]) => {
      if (value === null || typeof value !== "object") return String(value ?? "");
      if ("tr" in value) return lookup(value.tr);
      const { iso, en, ...options } = value;
      return new Date(iso).toLocaleString(locale(en), options);
    };
    const found = lookup(text);
    return vars ? found.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? print(vars[name]) : whole)) : found;
  };
  return Object.assign(translate, { locale });
};

// One function per language, so `tr` is safe in a dependency list.
const TRANSLATORS: Record<Language, Translate> = { en: translator("en"), fr: translator("fr"), nl: translator("nl") };

export const useT = (): Translate => TRANSLATORS[useLanguageStore((s) => s.language)];

/** For text inside a server component. */
export function T({ children, vars }: { children: string; vars?: Vars }) {
  return useT()(children, vars);
}

/** Loads the saved language after hydration and keeps `<html lang>` in step. */
export function LanguageSync() {
  const language = useLanguageStore((s) => s.language);
  useEffect(() => { void useLanguageStore.persist.rehydrate(); }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return null;
}
