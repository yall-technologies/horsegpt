"use server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnOn } from "../data/barn-on";
import { MOST, SHORTEST, type Found } from "../domain/found";

/** Members by name, the same people "Find people" shows. */
export async function findMembers(words: string): Promise<Found[]> {
  if (words.trim().length < SHORTEST) return [];
  if (!(await barnOn())) return [];
  const { sb } = await db();
  const r = await loadRows<{ user_id: string; display_name: string; city: string | null; residence_state: string | null }>(sb.rpc("member_search", { p_q: words.trim(), p_limit: MOST }));
  return r.rows.map((m) => ({ id: m.user_id, name: m.display_name, more: [m.city, m.residence_state].filter(Boolean).join(", ") }));
}
