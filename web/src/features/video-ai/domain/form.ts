// Small helpers every form action of this app uses.
export type FormResult = { ok: boolean; message: string } | null;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_FIELD = 300;
export const str = (f: FormData, k: string, max = SHORT_FIELD) => String(f.get(k) ?? "").trim().slice(0, max);
export const cleanChip = (s: string) => s.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
