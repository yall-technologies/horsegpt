// Shared words and helpers for the feed, messages, notifications, member pages and safety
// (safe in client and server code, and unit tested in tests/unit/social-core.test.mjs).
import type { IconName } from "@core/ui/icons";

// Who can see a post (posts.circle in the database). A farm team, one of my lists or a group is sent from the post
// form with its id: "team:<page id>", "list:<list id>", "group:<group id>".
export const AUDIENCES = [
  { value: "everyone", label: "Everyone on HorseGPT", hint: "Any signed-in member can see it. HorseGPT is invite-only, so it never shows on the open web." },
  { value: "followers", label: "My followers", hint: "Only people who follow you." },
  { value: "friends", label: "My friends", hint: "Only people you follow who follow you back." },
  { value: "list", label: "One of my lists", hint: "Only the people on a list you made, such as your Inner Circle. They aren't told which list." },
  { value: "team", label: "My farm team", hint: "Only the people on one farm or barn team you belong to." },
  { value: "only_me", label: "Only me", hint: "Nobody else can see it." },
] as const;
export type Audience = (typeof AUDIENCES)[number]["value"] | "group";
export const AUDIENCE_LABEL: Record<string, string> = { everyone: "Everyone", followers: "Followers", friends: "Friends", list: "One of my lists", team: "Farm team", group: "This group", only_me: "Only me" };
const PLAIN_AUDIENCES = ["everyone", "followers", "friends", "only_me"] as const;
const NAMED_AUDIENCE = /^(team|list|group):(.+)$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

// "friends" | "team:<uuid>" | "list:<uuid>" | "group:<uuid>" -> { audience, ref }; anything else -> null.
export function parseAudience(v: unknown): { audience: Audience; ref: string | null } | null {
  const plain = PLAIN_AUDIENCES.find((a) => a === v);
  if (plain) return { audience: plain, ref: null };
  const named = typeof v === "string" ? NAMED_AUDIENCE.exec(v) : null;
  return named && isUuid(named[2]) ? { audience: named[1] as Audience, ref: named[2].toLowerCase() } : null;
}
export const isAudience = (v: unknown): boolean => parseAudience(v) !== null;

// Reactions are plain words, no emoji (post_reactions.kind: like | love | congrats).
export const REACTIONS = [
  { value: "like", label: "Like" },
  { value: "love", label: "Love it" },
  { value: "congrats", label: "Congrats" },
] as const;
export type Reaction = (typeof REACTIONS)[number]["value"];
export const isReaction = (v: unknown): v is Reaction => REACTIONS.some((r) => r.value === v);

// Notification categories (notifications.category / notification_prefs.category).
export const NOTIF_CATEGORIES: Record<string, { label: string; icon: IconName; hint: string }> = {
  messages: { label: "Messages", icon: "envelope", hint: "Someone sends you a message." },
  follows: { label: "New followers", icon: "user", hint: "Someone starts following you." },
  mentions: { label: "Tags and mentions", icon: "pencil", hint: "Someone tags you in a post." },
  comments: { label: "Comments", icon: "chat", hint: "Someone comments on your post." },
  reactions: { label: "Reactions", icon: "heart", hint: "Someone reacts to your post." },
  results_alerts: { label: "Results alerts", icon: "ribbon", hint: "New results for riders, horses and events you follow with alerts on." },
  invites: { label: "Invites", icon: "invite", hint: "Someone joins with your invite." },
  invite_reminders: { label: "Invite reminders", icon: "clock", hint: "Reminders about invites you sent that haven't been used." },
  reminders: { label: "Care and calendar reminders", icon: "calendar", hint: "Farrier, vet and calendar reminders." },
  safety: { label: "Safety", icon: "shield", hint: "Reports, blocks and account safety. Always shown in the app." },
  account: { label: "Account", icon: "lock", hint: "Sign-in, email and plan changes." },
};
// Which categories need a look first on the notifications screen.
export const ACTION_CATEGORIES = new Set(["safety", "messages", "account"]);

// The database links posts as /posts/<id>; the app shows them at /feed/<id>. Only same-site paths are kept.
export function notificationHref(link: string | null | undefined): string {
  if (!link || !/^\/(?!\/)[^\s\\]*$/.test(link)) return "";
  const m = /^\/posts\/([0-9a-f-]{36})(.*)$/i.exec(link);
  return m ? `/feed/${m[1]}${m[2]}` : link;
}

// Kinnon's parent rule (D-44); the database enforces it on every message.
export const YOUTH_RULE_TEXT = "Members under 18 only get messages from people they follow or share a farm or team with. An adult also needs the teen's parent linked, so the parent can see the messages.";

// What dm_can_message answers, in plain words. null = you can write.
export function messageBlockedReason(code: string | null | undefined, name: string): string | null {
  switch (code) {
    case "ok": case null: case undefined: return null;
    case "youth_rule": return `You can't message ${name} yet. ${YOUTH_RULE_TEXT}`;
    case "self": return "That's you.";
    case "signed_out": return "Sign in again to send messages.";
    default: return `You can't message ${name} right now.`;
  }
}

/** The most one file on a post can weigh: the "post-media" storage box's own limit (a unit test keeps the two the same). */
export const POST_FILE_MAX_MB = 50;
export const postFileTooBig = (bytes: number) => bytes > POST_FILE_MAX_MB * 1024 * 1024;
export const POST_FILE_TOO_BIG = `A file over ${POST_FILE_MAX_MB} MB can't go on a post. Trim the video or pick a smaller file.`;

// Post media are storage paths ("<user>/<post>/<n>-<file name>"). Kind from the file ending.
export type MediaKind = "photo" | "video";
export function mediaKind(path: string): MediaKind {
  return /\.(mp4|mov|m4v|webm)$/i.test(path) ? "video" : "photo";
}
export function mediaName(path: string): string {
  const last = path.split("/").pop() ?? "file";
  return last.replace(/^(big-)?\d+-/, "") || last;
}
// What the post-media bucket accepts.
export const POST_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"];
export const isPostMediaType = (t: string) => POST_MEDIA_TYPES.includes(t);

export const MESSAGE_MAX = 2000;
export const NOTE_MAX = 4000;

export function initials(name: string) {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1] ?? "")[0] : "")).toUpperCase() || "?";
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

// Splits text into plain parts, @handles, #tags and web links, so each can be shown as what it is.
export type TextPart = { text: string; is?: "handle" | "topic" | "link" };
const SPECIAL = /(^|[\s(])(@[A-Za-z0-9][A-Za-z0-9_.-]{1,40}|#[\p{L}\p{N}_]{2,40}|https?:\/\/[^\s<>"]{3,500})/gu;
export function splitText(text: string): TextPart[] {
  const out: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(SPECIAL)) {
    const word = (m[2] ?? "").replace(/^(https?:.*?)[.,;:!?)]+$/, "$1");
    const at = (m.index ?? 0) + (m[1] ?? "").length;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: word, is: word.startsWith("@") ? "handle" : word.startsWith("#") ? "topic" : "link" });
    last = at + word.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// The text of an appeal for a hidden post or comment (goes to support as a ticket).
export function appealText(kind: "post" | "comment", id: string, reasonLabel: string, note: string) {
  return [
    `Please look again at my ${kind} that was hidden.`,
    `Rule given: ${reasonLabel}.`,
    `${kind === "post" ? "Post" : "Comment"} id: ${id}`,
    note.trim() ? `What I'd like you to know: ${note.trim()}` : "",
  ].filter(Boolean).join("\n");
}

/** What a follow button says when a follow is refused. */
export type FollowSaid = { error?: string };
