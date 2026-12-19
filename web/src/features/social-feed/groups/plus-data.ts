import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { call, type Done } from "./groups-data";

// Corral W37 (S21): a group's rules, join questions, channels, badges and auto rules, and the writes for them.
export type Rule = { id: string; title: string; body: string | null };
export type Question = { id: string; question: string; required: boolean };
export type Channel = { id: string; name: string };
export type Badge = { user_id: string; badge: string };
export type AutoRule = { kind: "approve_if_answered" | "hold_posts_with_words"; words: string[]; enabled: boolean };
export type GroupPlus = { rules: Rule[]; questions: Question[]; channels: Channel[]; badges: Badge[]; auto: AutoRule[]; parent_id: string | null; allow_anonymous: boolean; answered: string[] };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

async function write(fn: (sb: Sb) => PromiseLike<{ error: { message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? { ok: false, error: "That didn't save. Try again." } : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}

export async function groupPlus(groupId: string): Promise<GroupPlus> {
  const sb = await supabaseServer();
  const [r, q, c, b, a, g, mine] = await Promise.all([
    loadRows<Rule>(sb.from("group_rules").select("id, title, body").eq("group_id", groupId).order("position")),
    loadRows<Question>(sb.from("group_questions").select("id, question, required").eq("group_id", groupId).order("position")),
    loadRows<Channel>(sb.from("group_channels").select("id, name").eq("group_id", groupId).order("position")),
    loadRows<Badge>(sb.from("group_badges").select("user_id, badge").eq("group_id", groupId)),
    loadRows<AutoRule>(sb.from("group_auto_rules").select("kind, words, enabled").eq("group_id", groupId)),
    loadRows<{ parent_id: string | null; allow_anonymous: boolean }>(sb.from("groups").select("parent_id, allow_anonymous").eq("id", groupId).limit(1)),
    loadRows<{ question_id: string }>(sb.from("group_answers").select("question_id")),
  ]);
  return { rules: r.rows, questions: q.rows, channels: c.rows, badges: b.rows, auto: a.rows, parent_id: g.rows[0]?.parent_id ?? null,
    allow_anonymous: g.rows[0]?.allow_anonymous ?? false, answered: mine.rows.map((x) => x.question_id) };
}
export const postPlus = (group: string, body: string, anonymous: boolean, channel: string | null) =>
  call<string>("group_post_add_plus", { p_group: group, p_body: body, p_anonymous: anonymous, p_channel: channel });
export const setGroupSettings = (group: string, parent: string | null, anonymous: boolean) =>
  call("group_settings_plus", { p_group: group, p_parent: parent, p_allow_anonymous: anonymous });
export const saveAnswers = (answers: { question_id: string; answer: string }[]) =>
  write((sb) => sb.from("group_answers").upsert(answers, { onConflict: "question_id,user_id" }));
export const addRule = (group: string, title: string, body: string | null) => write((sb) => sb.from("group_rules").insert({ group_id: group, title, body }));
export const addQuestion = (group: string, question: string, required: boolean) => write((sb) => sb.from("group_questions").insert({ group_id: group, question, required }));
export const addChannel = (group: string, name: string) => write((sb) => sb.from("group_channels").insert({ group_id: group, name }));
export const removeItem = (table: "group_rules" | "group_questions" | "group_channels", id: string) => write((sb) => sb.from(table).delete().eq("id", id));
export const setAutoRule = (group: string, kind: AutoRule["kind"], enabled: boolean, words: string[]) =>
  write((sb) => sb.from("group_auto_rules").upsert({ group_id: group, kind, enabled, words }, { onConflict: "group_id,kind" }));
export const giveBadge = (group: string, user: string, badge: string) => write((sb) => sb.from("group_badges").upsert({ group_id: group, user_id: user, badge }, { onConflict: "group_id,user_id,badge" }));
