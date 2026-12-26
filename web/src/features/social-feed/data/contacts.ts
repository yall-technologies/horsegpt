import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { getMemberProfile } from "@/lib/data/social";
import type { Contact } from "../domain/csv";
import { ask } from "./call";

/** Whether I share my contact with this page, and whether I may: only followers, never members under 18. */
export async function myContactShare(page: string): Promise<{ shared: boolean; allowed: boolean }> {
  const { sb, userId } = await db();
  const [row, follow, account] = await Promise.all([
    loadRows<{ shared_at: string }>(sb.from("follow_contacts").select("shared_at").eq("profile_id", page).limit(1)),
    loadRows<{ created_at: string }>(sb.from("follows").select("created_at").eq("follower", userId).eq("target_kind", "profile").eq("target_id", page).limit(1)),
    userId ? getMemberProfile(userId) : null,
  ]);
  const since = follow.rows[0]?.created_at, yes = row.rows[0]?.shared_at;
  return { shared: Boolean(since && yes && Date.parse(yes) >= Date.parse(since)), allowed: Boolean(since) && account?.rows[0]?.is_minor === false };
}

export const pageContacts = (page: string) => ask<Contact>("page_contacts", { p_page: page });

export type OwnPage = { id: string; name: string; slug: string };
/** Whether I may post for a page and see its contacts and numbers: its owner and team admins. */
export async function speaksFor(page: string): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.rpc("speaks_for_page", { p_page: page });
  return data === true;
}

/** Pages I can post as. */
export async function myPages(): Promise<OwnPage[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const [own, team] = await Promise.all([
    loadRows<OwnPage>(sb.from("profiles").select("id,name,slug").eq("owner_id", userId).neq("visibility", "private").order("name")),
    loadRows<{ profiles: OwnPage | null }>(sb.from("org_members").select("profiles(id,name,slug)").eq("user_id", userId).eq("role", "admin").eq("status", "active")),
  ]);
  const all = new Map([...own.rows, ...team.rows.flatMap((t) => t.profiles ?? [])].map((p) => [p.id, p]));
  return [...all.values()];
}

export async function pageBySlug(slug: string): Promise<OwnPage | null> {
  const { sb } = await db();
  return (await loadRows<OwnPage>(sb.from("profiles").select("id,name,slug").eq("slug", slug).limit(1))).rows[0] ?? null;
}
