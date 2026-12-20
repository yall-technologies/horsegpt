"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isLang, isLook, LANG_COOKIE, LOOK_COOKIE, makeT, type Lang, type Look } from "@core/i18n/index";

const BARE_24 = 24;
const BARE_60 = 60;
const BARE_365 = 365;
export type PrefsState = { saved?: boolean; error?: string; look?: Look; lang?: Lang };

const YEAR = BARE_60 * BARE_60 * BARE_24 * BARE_365;
const opts = { path: "/", maxAge: YEAR, sameSite: "lax" as const, httpOnly: false, secure: process.env.NODE_ENV === "production" };

/** Save look and language to the member's settings and mirror them in cookies (read on first paint). */
export async function savePrefs(_: PrefsState, form: FormData): Promise<PrefsState> {
  const look = form.get("look");
  const lang = form.get("lang");
  const store = await cookies();
  const t = makeT(isLang(lang) ? lang : isLang(store.get(LANG_COOKIE)?.value) ? (store.get(LANG_COOKIE)!.value as Lang) : "en");
  if ((look !== null && !isLook(look)) || (lang !== null && !isLang(lang)) || (look === null && lang === null))
    return { error: t("prefs.failed") };
  const me = await getMe();
  if (!me) return { error: t("prefs.failed") };
  const sb = await supabaseServer();
  const p: Record<string, string> = {};
  if (look !== null) p.look = String(look);
  if (lang !== null) p.language = String(lang);
  const { error } = await sb.rpc("settings_set", { p });
  if (error) return { error: t("prefs.failed") };
  if (isLook(look)) store.set(LOOK_COOKIE, look, opts);
  if (isLang(lang)) store.set(LANG_COOKIE, lang, opts);
  revalidatePath("/", "layout");
  return { saved: true, look: isLook(look) ? look : undefined, lang: isLang(lang) ? lang : undefined };
}

/** After sign-in: copy the saved look and language into the cookies on this device. */
export async function syncPrefCookies(): Promise<void> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("settings_get");
  const row = (Array.isArray(data) ? data[0] : data) as { look?: string | null; language?: string | null } | null;
  if (!row) return;
  const store = await cookies();
  if (isLook(row.look)) store.set(LOOK_COOKIE, row.look, opts);
  if (isLang(row.language)) store.set(LANG_COOKIE, row.language, opts);
}

/** Signed-out pages (sign in, reset): switch the language on this device only. */
export async function setLangCookie(form: FormData): Promise<void> {
  const lang = form.get("lang");
  if (isLang(lang)) (await cookies()).set(LANG_COOKIE, lang, opts);
  revalidatePath("/", "layout");
}
