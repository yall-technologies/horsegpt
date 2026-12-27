// Reading a posted form: trimmed, cut to length, and only what looks right.
export type FormResult = { ok: boolean; message: string } | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORDS_MARK = /^[0-9a-f]{32}$/;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string) => { const v = f.get(k); return isUuid(v) ? v : null; };
export const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
/** The fingerprint of the words that were on the screen. */
export const wordsMark = (f: FormData) => { const v = String(f.get("words") ?? ""); return WORDS_MARK.test(v) ? v : null; };
export const say = (ok: boolean, message: string): FormResult => ({ ok, message });
export const LOST = "That wasn't found. Refresh the page.";
