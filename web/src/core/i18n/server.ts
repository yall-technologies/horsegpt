import "server-only";
import { cookies } from "next/headers";
import { asLang, asLook, LANG_COOKIE, LOOK_COOKIE, makeT, type Lang, type Look, type T } from "@core/i18n/index";

/** The member's language, from the cookie kept in step with their settings. */
export async function getLang(): Promise<Lang> {
  return asLang((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getLook(): Promise<Look> {
  return asLook((await cookies()).get(LOOK_COOKIE)?.value);
}

export async function getT(): Promise<T> {
  return makeT(await getLang());
}
