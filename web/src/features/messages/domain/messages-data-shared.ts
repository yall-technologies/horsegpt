import "server-only";

export type Person = { user_id: string; display_name: string; context: string | null; follows_me?: boolean; can_message?: string };


export const MESSAGES_PAGE = 40;


// ---- writes ----
export type Sent<T = string> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };
