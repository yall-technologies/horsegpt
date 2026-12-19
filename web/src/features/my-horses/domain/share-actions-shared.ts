

// One-horse share links for a vet, farrier, trainer or family member. The database checks the owner and the role.
export type ShareResult = { ok: boolean; message: string; link?: string };

export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
