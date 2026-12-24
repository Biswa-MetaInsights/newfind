"use client";

// The website's language, beside the location in the navbar. A native select
// laid over the two-letter code: phones open their own picker with the full
// language names, while the bar only spends the width of "EN".
import { LANGUAGES, useLanguageStore, type Language } from "@eventmind/store";
import { useT } from "@/lib/i18n";
import { CaretIcon } from "./organizer/ConsoleIcons";

export function LanguageSelect() {
  const tr = useT();
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  return (
    <div className="relative flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-control font-medium text-[var(--brand-text)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--brand-text)]">
      <span aria-hidden>{language.toUpperCase()}</span>
      <CaretIcon className="w-4 h-4 shrink-0" />
      <select
        aria-label={tr("Website language")}
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
        className="absolute inset-0 w-full cursor-pointer opacity-0 text-body"
      >
        {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
      </select>
    </div>
  );
}
