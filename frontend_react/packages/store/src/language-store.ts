import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Language = "en" | "fr" | "nl";

export const LANGUAGES: { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "nl", name: "Nederlands" },
];

interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({ language: "en", setLanguage: (language) => set({ language }) }),
    {
      name: "eventmind-language",
      // The server always renders English. LanguageSync reads the saved choice
      // after hydration, so the first client render matches the HTML.
      skipHydration: true,
      partialize: ({ language }) => ({ language }),
      merge: (saved, current) => {
        const language = (saved as Partial<LanguageState> | undefined)?.language;
        return LANGUAGES.some((l) => l.code === language) ? { ...current, language: language! } : current;
      },
    }
  )
);
