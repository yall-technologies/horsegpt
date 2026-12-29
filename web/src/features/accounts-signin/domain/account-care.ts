export type SignIn = { id: string; device: string; started_at: string; last_used_at: string; this_one: boolean };
export type Helper = { person: string; name: string; handle: string | null; helps_me: boolean; since: string; pages: { slug: string; name: string }[] };
export type Consent = { child_id: string; purpose: string; version: string; given_at: string; withdrawn_at: string | null };
/** How a small form on these pages answers. */
export type CareState = { error?: string; done?: string };

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SECURITY_PATH = "/settings/security";
export const HELPERS_PATH = "/settings/helpers";

/** What a parent agreed to, in words. */
export const CONSENT_WORDS: Record<string, string> = {
  child_account: "A rider page run by you", child_photos: "Photos of your child", child_full_name: "Showing their full name", ai_training: "AI training",
};

/** Accepts @name, name, or a pasted profile link. */
export function cleanHandle(typed: string): string {
  return (typed.trim().split(/[?#]/, 1)[0] ?? "").replace(/\/+$/, "").replace(/^.*\/members\//, "").replace(/^@/, "").toLowerCase();
}
