// The answer of a data call: the rows, or a plain-words error (missing = the table or function isn't there yet).
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };
