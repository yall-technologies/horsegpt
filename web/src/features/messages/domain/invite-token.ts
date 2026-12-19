// A group chat invite link's token (made by the database: letters, digits, - and _).
export const isInviteToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);
