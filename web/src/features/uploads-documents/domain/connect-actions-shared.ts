

export type FormResult = { ok: boolean; message: string; id?: string } | null;

export const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
