import { en, type Key } from "@core/i18n/en";
import { es, ES_NAV } from "@core/i18n/es";

// A tiny translation layer: two dictionaries and t(). No library.
// The member's language is saved in their settings (settings_set {language}) and mirrored in the "hg_lang"
// cookie, so every page (server or client) knows it before it draws. Look (light / dark / system) works the
// same way with the "hg_look" cookie.
export type Lang = "en" | "es";
export type Look = "light" | "dark" | "system";
export const LANGS: { code: Lang; name: string }[] = [{ code: "en", name: "English" }, { code: "es", name: "Español" }];
export const LOOKS: Look[] = ["light", "dark", "system"];
export const LANG_COOKIE = "hg_lang";
export const LOOK_COOKIE = "hg_look";

export const isLang = (v: unknown): v is Lang => v === "en" || v === "es";
export const isLook = (v: unknown): v is Look => v === "light" || v === "dark" || v === "system";
export const asLang = (v: unknown): Lang => (isLang(v) ? v : "en");
export const asLook = (v: unknown): Look => (isLook(v) ? v : "light");

export type T = (key: Key, vars?: Record<string, string | number>) => string;

export function makeT(lang: Lang): T {
  const dict = lang === "es" ? es : en;
  return (key, vars) => {
    let s: string = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

/** A nav label or top-bar title from nav.ts (English) in the member's language. */
export function navLabel(lang: Lang, english: string): string {
  return lang === "es" ? (ES_NAV[english] ?? english) : english;
}

export type { Key };
