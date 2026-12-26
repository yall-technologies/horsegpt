// Reading a form on the server: trimmed text, whole numbers, dates and ids, never trusted as typed.
import { isUuid } from "@/lib/learn-core";

/** What a form's action answers: words to show, and where to go next if anywhere. */
export type Told = { ok?: string; error?: string; go?: string };

export const field = (f: FormData, name: string) => String(f.get(name) ?? "").trim();
export const orNull = (v: string) => v || null;
export const ticked = (f: FormData, name: string) => ["1", "on", "true"].includes(field(f, name));
export const idOf = (f: FormData, name: string) => { const v = field(f, name); return isUuid(v) ? v : null; };
export const idsOf = (f: FormData, name: string) => f.getAll(name).map(String).filter(isUuid);
export function whole(f: FormData, name: string): number | null {
  const v = field(f, name);
  return /^-?\d{1,9}$/.test(v) ? Number(v) : null;
}
export const dayOf = (f: FormData, name: string) => { const v = field(f, name); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
/** Rows sent as JSON in one hidden box. Anything that isn't a list comes back empty; the database checks each row. */
export function rowsOf(f: FormData, name: string): unknown[] {
  try { const v: unknown = JSON.parse(field(f, name)); return Array.isArray(v) ? v : []; } catch { return []; }
}
