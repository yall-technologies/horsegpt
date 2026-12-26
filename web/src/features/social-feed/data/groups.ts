import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "./call";

export type GroupRules = { rules: string | null; join_questions: string[]; approve_posts: boolean; block_links: boolean; parent_id: string | null };
const NONE: GroupRules = { rules: null, join_questions: [], approve_posts: false, block_links: false, parent_id: null };
type Named = { id: string; name: string; slug: string };

export async function groupRules(id: string): Promise<GroupRules> {
  const { sb } = await db();
  return (await loadRows<GroupRules>(sb.from("groups").select("rules,join_questions,approve_posts,block_links,parent_id").eq("id", id).limit(1))).rows[0] ?? NONE;
}

export type GroupMore = { members_only: boolean; allow_anonymous: boolean; topics: string[] };
/** Who the group is for, posts without a name, and its topics. */
export async function groupMore(id: string): Promise<GroupMore> {
  const { sb } = await db();
  return (await loadRows<GroupMore>(sb.from("groups").select("members_only,allow_anonymous,topics").eq("id", id).limit(1))).rows[0] ?? { members_only: false, allow_anonymous: false, topics: [] };
}

/** The bigger group this one is a chapter of, and the chapters under it. */
export async function groupFamily(id: string, parent: string | null): Promise<{ parent: Named | null; chapters: Named[] }> {
  const { sb } = await db();
  const [up, down] = await Promise.all([
    parent ? loadRows<Named>(sb.from("groups").select("id,name,slug").eq("id", parent).limit(1)) : null,
    loadRows<Named>(sb.from("groups").select("id,name,slug").eq("parent_id", id).order("name")),
  ]);
  return { parent: up?.rows[0] ?? null, chapters: down.rows };
}

/** Groups I run, to pick the one this is a chapter of. */
export async function groupsIRun(except: string): Promise<{ id: string; name: string }[]> {
  const r = await ask<{ id: string; name: string; my_role: string; my_status: string }>("my_groups");
  return r.rows.filter((g) => g.id !== except && g.my_status === "active" && (g.my_role === "owner" || g.my_role === "admin")).map(({ id, name }) => ({ id, name }));
}

export type GroupNumbers = { members: number; joined: number; posts: number; comments: number; active: number };
export const groupNumbers = (id: string) => ask<GroupNumbers>("group_numbers", { p_group: id });
export async function groupBadges(id: string): Promise<Map<string, "new" | "top">> {
  const r = await ask<{ user_id: string; badge: "new" | "top" }>("group_badges", { p_group: id });
  return new Map(r.rows.map((b) => [b.user_id, b.badge]));
}
/** What somebody who asked to join answered. Admins only: the answers go once the person is in. */
export async function joinAnswers(id: string): Promise<Map<string, string[]>> {
  const { sb } = await db();
  const r = await loadRows<{ user_id: string; answers: string[] }>(sb.from("group_members").select("user_id,answers").eq("group_id", id).eq("status", "requested"));
  return new Map(r.rows.map((m) => [m.user_id, m.answers]));
}
/** Whether I keep this group at the top of my groups. */
export async function keptOnTop(id: string): Promise<boolean> {
  const { sb, userId } = await db();
  return (await loadRows<{ kept_on_top: boolean }>(sb.from("group_members").select("kept_on_top").eq("group_id", id).eq("user_id", userId).limit(1))).rows[0]?.kept_on_top === true;
}
