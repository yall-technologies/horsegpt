// What a look at a member's account shows, and the words for it.

export const CONSENT_MIN = 5;
export const CONSENT_MAX = 500;
const MINUTE_MS = 60_000;

export type MemberLookData = {
  session: string; expires_at: string; consent: string;
  member: { no: number; name: string; city: string | null; state: string | null; roles: string[] | null; status: string;
    joined: string; setup_done: boolean; plan: string | null; questions_today: number };
  horses: { id: string; name: string; barn_name: string | null; seen_by: string; hidden: boolean }[];
  pages: { name: string; slug: string; hidden: boolean }[];
  uploads: { kind: string | null; status: string; at: string }[];
  notices: { category: string; at: string; read: boolean; email: string }[];
  tickets: { id: string; subject: string; status: string; at: string }[];
  switched_off: string[];
};

export function timeLeft(expiresAt: string, now: number = Date.now()): string {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "No time left";
  if (ms < MINUTE_MS) return "Less than a minute left";
  const min = Math.floor(ms / MINUTE_MS);
  return `About ${min} ${min === 1 ? "minute" : "minutes"} left`;
}

/** A stored short word ("needs_review") as words ("Needs review"). */
export function plain(word: string | null | undefined): string {
  const t = (word ?? "").replace(/[_-]+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Not known";
}

export const AUDIENCE_WORD: Record<string, string> = {
  public: "Anyone can see it", members: "Members can see it", team: "Their team can see it", owner: "Only they can see it",
};
export const UPLOAD_WORD: Record<string, string> = {
  queued: "Waiting to be read", reading: "Being read", needs_review: "Waiting for them to check it",
  needs_retake: "Needs a new picture", saved: "Saved", failed: "Could not be read", undone: "Undone",
};
export const EMAIL_WORD: Record<string, string> = { none: "No email", pending: "Email waiting", sent: "Email sent", failed: "Email failed" };

/** An app switch key ("app_horse_health") as the app's id ("horse-health"). */
export const appId = (key: string) => key.replace(/^app_/, "").replace(/_/g, "-");

export type PastLook = { ended_at: string | null; expires_at: string };
export function lookState(l: PastLook, now: number = Date.now()): "ended" | "ran out" | "open" {
  if (l.ended_at) return "ended";
  return new Date(l.expires_at).getTime() <= now ? "ran out" : "open";
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
