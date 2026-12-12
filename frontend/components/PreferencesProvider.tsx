"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { DICT, formatNum, Lang, Theme } from "@/lib/i18n";

interface PreferencesContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  t: (typeof DICT)[Lang];
  fmt: (value: number, decimals?: number) => string;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("bn");
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const savedLang = window.localStorage.getItem("floodsense_lang");
    const savedTheme = window.localStorage.getItem("floodsense_theme");
    if (savedLang === "en" || savedLang === "bn") setLangState(savedLang);
    if (savedTheme === "light" || savedTheme === "dark") setThemeState(savedTheme);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("lang", lang);
    document.title =
      lang === "bn"
        ? "FloodSense BD — কৃষক ও বন্যা পূর্বাভাস ড্যাশবোর্ড"
        : "FloodSense BD — Flood Forecast & Farmer Advisory";
    window.localStorage.setItem("floodsense_theme", theme);
    window.localStorage.setItem("floodsense_lang", lang);
  }, [theme, lang]);

  const setLang = (next: Lang) => setLangState(next);
  const setTheme = (next: Theme) => setThemeState(next);
  const toggleTheme = () => setThemeState((t) => (t === "light" ? "dark" : "light"));

  return (
    <PreferencesContext.Provider
      value={{
        lang,
        setLang,
        theme,
        setTheme,
        toggleTheme,
        t: DICT[lang],
        fmt: (v, d = 0) => formatNum(v, lang, d),
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePrefs() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePrefs must be used inside PreferencesProvider");
  return ctx;
}
