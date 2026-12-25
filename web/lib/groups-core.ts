// Pure rules for groups, barn announcements, ride cards, Meet and the fan games. No server or React imports,
// so the unit tests (tests/unit/groups.test.mjs) can load this file directly.
import { limitIn } from "../src/core/policy/limit-in.ts";

import { YOUTH_RULE_TEXT } from "./social-core.ts";

/** What a sender reads when a group or barn team chat is small enough to count as private and the parent rule stops the message. */
export const PAIR_CHAT_TEXT = `With so few people here, this counts as a private chat. ${YOUTH_RULE_TEXT}`;

export const GROUP_KINDS = [
  { value: "club", label: "Club" },
  { value: "team", label: "Team" },
  { value: "riding_group", label: "Riding group" },
  { value: "ownership", label: "Horse owners group" },
  { value: "rescue", label: "Rescue" },
  { value: "therapy", label: "Therapy program" },
  { value: "other", label: "Something else" },
] as const;
export type GroupKind = (typeof GROUP_KINDS)[number]["value"];
export const isGroupKind = (v: unknown): v is GroupKind => GROUP_KINDS.some((k) => k.value === v);
export const kindLabel = (v: string) => GROUP_KINDS.find((k) => k.value === v)?.label ?? "Group";

export const JOIN_RULES = [
  { value: "open", label: "Anyone can join", hint: "Members join in one tap." },
  { value: "ask", label: "Ask to join", hint: "You or another group admin says yes to each person." },
  { value: "invite", label: "Invite only", hint: "Only people you invite can join." },
] as const;
export type JoinRule = (typeof JOIN_RULES)[number]["value"];
export const isJoinRule = (v: unknown): v is JoinRule => JOIN_RULES.some((k) => k.value === v);

export const AUDIENCES = [
  { value: "everyone", label: "Everyone on the barn" },
  { value: "clients", label: "Clients only" },
  { value: "staff", label: "Staff only" },
] as const;
export type BarnAudience = (typeof AUDIENCES)[number]["value"];
export const isBarnAudience = (v: unknown): v is BarnAudience => AUDIENCES.some((a) => a.value === v);
export const audienceLabel = (v: string) => AUDIENCES.find((a) => a.value === v)?.label ?? "Barn";

export const LOOKING_FOR = [
  { value: "riding_buddy", label: "Riding buddies" },
  { value: "friends", label: "Friends" },
  { value: "dating", label: "Dating" },
] as const;
export type LookingFor = (typeof LOOKING_FOR)[number]["value"];
export const lookingForLabel = (list: string[] | null | undefined) =>
  (list ?? []).map((v) => LOOKING_FOR.find((l) => l.value === v)?.label).filter(Boolean).join(", ");

export const GROUP_NAME_MAX = 80;
export const GROUP_ABOUT_MAX = 2000;
export const GROUP_POST_MAX = 3000;
export const GROUP_MESSAGE_MAX = 2000;
export const ANNOUNCE_TITLE_MAX = 120;
export const ANNOUNCE_BODY_MAX = 4000;
export const MEET_ABOUT_MAX = 500;

// Donation links: the group's OWN page, https only, no spaces or angle brackets (same rule as the database).
export function isHttpsUrl(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (s.length > 300 || !/^https:\/\/[^\s<>"]+$/.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

// Same slug rule as horsegpt.group_slug_for (before the "-1", "-2" for names already taken).
export function slugFromName(name: string) {
  let s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "group";
  s = s.slice(0, 48).replace(/-+$/g, "");
  return s.length < 3 ? `${s}-group` : s;
}

export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length >= 3 && v.length <= 60;
export const isState = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{2}$/.test(v);

// Fantasy points, same as horsegpt.fantasy_points: 1st = 10 down to 10th = 1, placed lower = 1, else 0.
export function fantasyPoints(place: number | null | undefined, noTimeCode?: string | null) {
  if (noTimeCode || place == null || place < 1) return 0;
  return place <= 10 ? 11 - place : 1;
}

// Same as horsegpt.pick_key: case and extra spaces don't matter.
export function pickKey(horse: string | null | undefined, rider: string | null | undefined) {
  const norm = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return `${norm(horse)}|${norm(rider)}`;
}

// A fan's score: a number from 0 to 1000, at most 2 decimals. Accepts "72.5" or "72,5".
export function parseScore(v: unknown): number | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 1000 ? n : null;
}

// "1.5 above the judges", "Same as the judges", "2 below the judges".
export function scoreVsJudges(mine: number | null | undefined, official: number | null | undefined) {
  if (mine == null || official == null) return null;
  const d = Math.round((Number(mine) - Number(official)) * 100) / 100;
  if (d === 0) return "Same as the judges";
  return `${Math.abs(d)} ${d > 0 ? "above" : "below"} the judges`;
}

export function milesFromMeters(m: number | null | undefined) {
  if (m == null || !Number.isFinite(Number(m))) return null;
  return Math.round((Number(m) / 1609.344) * 10) / 10;
}

export function minutesText(min: number | null | undefined) {
  if (min == null || min <= 0) return "0 min";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h} hr ${m} min` : `${h} hr`) : `${m} min`;
}

export type RideCard = { kind: "ride"; on_date?: string; ride_kind?: string; minutes?: number; distance_m?: number; what?: string; horse_name?: string };
export type StatsCard = { kind: "ride_stats"; month?: string; rides?: number; minutes?: number; distance_m?: number; horses?: number };

const RIDE_KIND: Record<string, string> = {
  ride: "Ride", workout: "Workout", run: "Run", pattern: "Pattern work", lesson: "Lesson", trail: "Trail ride", fitness: "Fitness",
};

// One line for a shared ride card: "Trail ride · Sample Bay · 45 min · 5 mi".
export function rideLine(c: RideCard) {
  const miles = milesFromMeters(c.distance_m);
  return [RIDE_KIND[c.ride_kind ?? "ride"] ?? "Ride", c.horse_name, c.minutes ? minutesText(c.minutes) : null, miles ? `${miles} mi` : null]
    .filter(Boolean).join(" · ");
}

export function statsLine(c: StatsCard) {
  const miles = milesFromMeters(c.distance_m);
  return [`${c.rides ?? 0} ${c.rides === 1 ? "ride" : "rides"}`, minutesText(c.minutes ?? 0), miles ? `${miles} mi` : null]
    .filter(Boolean).join(" · ");
}

export function monthName(iso: string | null | undefined) {
  if (!iso) return "This month";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? "This month" : d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

// Plain words for the database's HG_ codes. {n} is the number Admin set, as the database names it. Unknown errors get a safe retry line.
const ERRORS: [RegExp, string][] = [
  [/HG_ADULTS_ONLY/, "This is for members 18 or older."],
  [/HG_RATE_LIMIT/, "You've done that a lot today. Try again tomorrow."],
  [/HG_INVITE_ONLY/, "This group is invite only. Ask someone in it to invite you."],
  [/HG_NOT_MEMBER/, "Join the group first."],
  [/HG_NOT_OWNER/, "Only an owner of this horse can start its owners group."],
  [/HG_PICK_HORSE/, "Pick the horse this group is for."],
  [/HG_DM_NOT_ALLOWED: youth_rule/, PAIR_CHAT_TEXT],
  [/HG_YOUTH_RULE/, "This member is under 18. They can ask to join, or be invited by someone they follow."],
  [/HG_OWNER_STAYS/, "The owner can't leave or be removed."],
  [/HG_NOT_MATCHED/, "You can message once you both tap Interested."],
  [/HG_PICKS_CLOSED/, "Picks closed when the event started."],
  [/HG_PICKS_FULL/, "You can pick up to {n}. Take one off first."],
  [/HG_NOT_IN_FIELD/, "Pick a horse and rider entered in this event."],
  [/HG_LOCKED/, "The official score is posted, so your score is locked."],
  [/HG_BAD_SCORE/, "Enter a score from 0 to 1000."],
  [/HG_REPORT_LIMIT/, "You've sent all the reports you can today. You can send more tomorrow."],
  [/HG_OWN_ITEM/, "You can't report yourself."],
  [/HG_NOT_ALLOWED/, "You don't have permission to do that."],
  [/HG_NOT_FOUND/, "That isn't here any more. Reload the page."],
  [/check constraint|violates/, "Something in the form isn't right. Check it and try again."],
];
export function friendlyError(message: string | null | undefined, fallback = "That didn't work. Check your signal and try again.") {
  const m = message ?? "";
  return (ERRORS.find(([re]) => re.test(m))?.[1] ?? fallback).replace("{n}", limitIn(m) ?? "the limit");
}
