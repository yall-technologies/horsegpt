"use server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Found = { id: string; name: string; more: string };
const SHORTEST = 2;
const MOST = 12;
const KINDS = ["farm", "business"];

/** Farm and business pages by name. */
export async function findFarms(words: string): Promise<Found[]> {
  if (words.trim().length < SHORTEST) return [];
  const { sb } = await db();
  const r = await loadRows<{ id: string; name: string; city: string | null; state: string | null }>(sb.rpc("page_search", { p_q: words.trim(), p_kinds: KINDS, p_limit: MOST }));
  return r.rows.map((p) => ({ id: p.id, name: p.name, more: [p.city, p.state].filter(Boolean).join(", ") }));
}
/** Members by name, the same people "Find people" shows. */
export async function findMembers(words: string): Promise<Found[]> {
  if (words.trim().length < SHORTEST) return [];
  const { sb } = await db();
  const r = await loadRows<{ user_id: string; display_name: string; city: string | null; residence_state: string | null }>(sb.rpc("member_search", { p_q: words.trim(), p_limit: MOST }));
  return r.rows.map((m) => ({ id: m.user_id, name: m.display_name, more: [m.city, m.residence_state].filter(Boolean).join(", ") }));
}
