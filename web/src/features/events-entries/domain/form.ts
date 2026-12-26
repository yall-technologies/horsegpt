// Reading a posted form: trimmed, cut to length, and only what looks right.
export type FormResult = { ok: boolean; message: string } | null;

export const TEXT = { short: 80, line: 120, place: 160, long: 500, body: 1000 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{3,90}$/;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string) => { const v = f.get(k); return isUuid(v) ? v : null; };
export const text = (f: FormData, k: string, max: number = TEXT.line) => String(f.get(k) ?? "").trim().slice(0, max);
export const slug = (f: FormData) => { const s = String(f.get("slug") ?? ""); return SLUG.test(s) ? s : ""; };
/** Whole cents from "$1,250.50"; null when empty or not a price. */
export function cents(f: FormData, k: string): number | null {
  const raw = text(f, k).replace(/[$,\s]/g, "");
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
export const say = (ok: boolean, message: string): FormResult => ({ ok, message });
export const LOST = "That wasn't found. Refresh the page.";
/** Pages that show a member's entries, read again after a change. */
export const entryPages = (s: string) => [`/events/${s}`, "/events", "/events/mine"];
export const MIN_NAME = 2;
