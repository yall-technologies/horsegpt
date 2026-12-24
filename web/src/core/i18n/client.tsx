"use client";
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { isLang, LANG_COOKIE, makeT, type Lang, type T } from "@core/i18n/index";

const LangContext = createContext<Lang>("en");

const never = () => () => {};
const cookieLang = (): string | undefined => document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=(\\w+)`))?.[1];

/**
 * Set once in the root layout from the hg_lang cookie. Pages built ahead of time (Help, Legal, No signal) can't
 * read a cookie on the server and always say English, so the phone reads it again and has the last word.
 */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const saved = useSyncExternalStore(never, cookieLang, () => lang);
  return <LangContext.Provider value={isLang(saved) ? saved : lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): T {
  const lang = useLang();
  return useMemo(() => makeT(lang), [lang]);
}
