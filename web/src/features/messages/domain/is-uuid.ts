const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A thread, message or member id as the database writes it.
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
