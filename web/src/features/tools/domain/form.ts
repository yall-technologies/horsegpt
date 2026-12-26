// What every Tools form gets back: plain words it shows and reads out.
export type ToolResult = { ok: boolean; message: string; id?: string } | null;

/** The longest text each box takes. The database has its own checks behind these. */
export const LONGEST = { id: 40, short: 10, time: 20, phone: 25, relation: 40, name: 80, event: 120, line: 300, splits: 400, details: 1000, notes: 2000 };
export const isUuid = (s: string | null | undefined): s is string => !!s && /^[0-9a-f-]{36}$/i.test(s);
export const uuidOrNull = (s: string) => (isUuid(s) ? s : null);
export const str = (f: FormData, k: string, max = LONGEST.line) => String(f.get(k) ?? "").trim().slice(0, max);
export const idIn = (f: FormData, k = "id") => uuidOrNull(str(f, k, LONGEST.id));
export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
