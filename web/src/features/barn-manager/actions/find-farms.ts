"use server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnOn } from "../data/barn-on";
import { MOST, SHORTEST, type Found } from "../domain/found";

const KINDS = ["farm", "business"];
/** Farm and business pages by name. */
export async function findFarms(words: string): Promise<Found[]> {
  if (words.trim().length < SHORTEST) return [];
  if (!(await barnOn())) return [];
  const { sb } = await db();
  const r = await loadRows<{ id: string; name: string; city: string | null; state: string | null }>(sb.rpc("page_search", { p_q: words.trim(), p_kinds: KINDS, p_limit: MOST }));
  return r.rows.map((p) => ({ id: p.id, name: p.name, more: [p.city, p.state].filter(Boolean).join(", ") }));
}
