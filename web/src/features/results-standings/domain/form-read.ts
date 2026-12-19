// Small form readers shared by the results actions (format rules: length caps stay in code).
export const txt = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;
export const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
