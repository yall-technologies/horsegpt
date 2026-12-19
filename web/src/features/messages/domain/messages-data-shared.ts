import "server-only";

export type Person = { user_id: string; display_name: string; context: string | null; follows_me?: boolean; can_message?: string };



// ---- writes ----
export type Sent<T = string> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };
