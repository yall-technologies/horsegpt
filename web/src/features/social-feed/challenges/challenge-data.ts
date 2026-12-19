import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Done } from "../feed/social-data";

// Corral W42 (S26, change file 20261219112600): challenges, badges, streaks, club totals, season recap.
export type Challenge = { id: string; slug: string; title: string; about: string | null; kind: "posts" | "checkins" | "days"; goal: number; starts_on: string; ends_on: string; sponsor_name: string | null; joined: boolean; progress: number; completed_at: string | null; entrants: number };
export type BoardRow = { member: string; progress: number; completed: boolean };
export type Streak = { friend: string; days: number; counted_at: string; at_risk: boolean };
export type Badge = { badge_id: string; shown: boolean; awarded_at: string; badges: { name: string; icon: string; about: string | null } | null };
export type Recap = { posts: number; checkins: number; reactions: number; challenges_done: number; badges: number; top_friends: string[] };
export type ClubTotals = { posts: number; checkins: number; challenge_days: number };
export const SCOPES = [["all", "Everyone"], ["friends", "Friends"], ["state", "My state"]] as const;
export type Scope = (typeof SCOPES)[number][0] | "group";
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Err = { message?: string } | null;

const SAY: [RegExp, string][] = [
  [/HG_TOO_LATE/, "This challenge has ended."], [/HG_BAD_DAY/, "Pick a day inside the challenge, up to today."],
  [/HG_NOT_FOUND/, "Join the challenge first."], [/HG_OFF/, "That's switched off right now."],
  [/duplicate key/, "That's already done."], [/row-level security/, "Only admins can do that."],
];
const say = (e: Err) => SAY.find(([re]) => re.test(e?.message ?? ""))?.[1] ?? "That didn't save. Try again.";
async function run(fn: (sb: Sb) => PromiseLike<{ error: Err }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? { ok: false, error: say(error) } : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}
const rows = async <T,>(q: (sb: Sb) => PromiseLike<unknown>): Promise<Loaded<T>> => loadRows<T>(q(await supabaseServer()) as never);

export const myChallenges = () => rows<Challenge>((sb) => sb.rpc("my_challenges"));
export const board = (c: string, scope: Scope, group: string | null, limit: number) => rows<BoardRow>((sb) => sb.rpc("challenge_board", { p_challenge: c, p_scope: scope, p_group: group, p_limit: limit }));
export const myStreaks = () => rows<Streak>((sb) => sb.rpc("my_streaks"));
export const badgesOf = (member: string) => rows<Badge>((sb) => sb.from("member_badges").select("badge_id,shown,awarded_at,badges(name,icon,about)").eq("member", member).order("awarded_at", { ascending: false }));
export const recap = (year: number) => rows<Recap>((sb) => sb.rpc("my_season_recap", { p_year: year }));
export const clubTotals = (group: string) => rows<ClubTotals>((sb) => sb.from("club_totals").select("posts,checkins,challenge_days").eq("group_id", group));
export async function streaksOn(me: string): Promise<boolean> {
  const r = await rows<{ streaks_on: boolean }>((sb) => sb.from("social_member_prefs").select("streaks_on").eq("user_id", me));
  return r.rows[0]?.streaks_on ?? true;
}

export const join = (c: string) => run((sb) => sb.from("challenge_entries").insert({ challenge_id: c }));
export const leave = (c: string, me: string) => run((sb) => sb.from("challenge_entries").delete().eq("challenge_id", c).eq("member", me));
export const logDay = (c: string, day: string, note: string | null) => run((sb) => sb.from("challenge_logs").insert({ challenge_id: c, day, note }));
export const recount = (c: string) => run((sb) => sb.rpc("challenge_check", { p_challenge: c }));
export const setStreaks = (me: string, on: boolean) => run((sb) => sb.from("social_member_prefs").upsert({ user_id: me, streaks_on: on }, { onConflict: "user_id" }));
export const showBadge = (badge: string, me: string, shown: boolean) => run((sb) => sb.from("member_badges").update({ shown }).eq("badge_id", badge).eq("member", me));
export async function newChallenge(c: { slug: string; title: string; about: string | null; kind: string; goal: number; starts_on: string; ends_on: string; sponsor_name: string | null; badge: string }): Promise<Done> {
  try {
    const sb = await supabaseServer();
    const b = await sb.from("badges").insert({ slug: c.slug, name: c.badge }).select("id").single();
    if (b.error) return { ok: false, error: say(b.error) };
    const { error } = await sb.from("challenges").insert({ slug: c.slug, title: c.title, about: c.about, kind: c.kind, goal: c.goal, starts_on: c.starts_on, ends_on: c.ends_on, sponsor_name: c.sponsor_name, badge_id: (b.data as { id: string }).id });
    return error ? { ok: false, error: say(error) } : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}
