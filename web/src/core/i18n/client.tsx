"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { makeT, type Lang, type T } from "@core/i18n/index";

const LangContext = createContext<Lang>("en");

/** Set once in the root layout from the hg_lang cookie. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): T {
  const lang = useLang();
  return useMemo(() => makeT(lang), [lang]);
}
