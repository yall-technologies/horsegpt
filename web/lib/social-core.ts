// Shared words and helpers for the feed, messages and notifications (safe in client and server code).
import type { IconName } from "@/components/ui/icons";

export const AUDIENCES = [
  { value: "members", label: "Everyone on HorseGPT", hint: "Any signed-in member can see it. HorseGPT is invite-only, so it never shows on the open web." },
  { value: "followers", label: "Followers", hint: "Only people who follow you." },
  { value: "private", label: "Only me", hint: "A private note for yourself. Nobody else sees it." },
] as const;
export type Audience = (typeof AUDIENCES)[number]["value"];
export const AUDIENCE_LABEL: Record<string, string> = { members: "Everyone", followers: "Followers", private: "Only me", team: "Team" };
export const isAudience = (v: unknown): v is Audience => AUDIENCES.some((a) => a.value === v);

// Reactions are plain words, no emoji.
export const REACTIONS = [
  { value: "like", label: "Like" },
  { value: "well_done", label: "Well done" },
  { value: "helpful", label: "Helpful" },
] as const;
export type Reaction = (typeof REACTIONS)[number]["value"];
export const isReaction = (v: unknown): v is Reaction => REACTIONS.some((r) => r.value === v);

export const NOTIF_KINDS: Record<string, { label: string; icon: IconName }> = {
  follow: { label: "New follower", icon: "user" },
  comment: { label: "Comment", icon: "chat" },
  mention: { label: "Mention", icon: "pencil" },
  reaction: { label: "Reaction", icon: "heart" },
  message_request: { label: "Message request", icon: "envelope" },
  role_claim: { label: "Role claim", icon: "profiles" },
  result_dispute: { label: "Result dispute", icon: "ribbon" },
  safety: { label: "Safety", icon: "shield" },
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export const POST_MAX = 3000;
export const COMMENT_MAX = 1000;
export const MESSAGE_MAX = 2000;
export const POST_FILES_MAX = 6;

export function initials(name: string) {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

// "Just now", "5 min ago", "3 h ago", "Yesterday", "Dec 4", "Dec 4, 2025".
export function timeAgo(iso: string, now = new Date(), tz = "America/Chicago") {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const s = Math.max(0, (now.getTime() - t.getTime()) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 2 * 86400) return "Yesterday";
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`;
  const sameYear = t.getUTCFullYear() === now.getUTCFullYear();
  return t.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), timeZone: tz });
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

// Splits text into plain parts and @handles, so handles can be shown as tags.
export function splitHandles(text: string): { text: string; handle?: boolean }[] {
  const out: { text: string; handle?: boolean }[] = [];
  const re = /(^|[\s(])(@[A-Za-z0-9][A-Za-z0-9_.-]{1,40})/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = (m.index ?? 0) + m[1].length;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: m[2], handle: true });
    last = at + m[2].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
