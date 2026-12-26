// Small parts every Tools reader and writer shares.
export const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
export const isUuid = (s: string | null | undefined): s is string => !!s && /^[0-9a-f-]{36}$/i.test(s);
export const uuidOrNull = (s: string) => (isUuid(s) ? s : null);
