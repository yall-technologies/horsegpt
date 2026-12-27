import "server-only";
import { db } from "@core/data/db";
import type { House } from "./load-house";

/** The people of the household this member answers for, as the database decides it: themselves being an adult isn't enough for someone else's child. */
export async function answersFor(h: House): Promise<Set<string>> {
  if (!h.adult) return new Set();
  const { sb } = await db();
  const all = [...h.people, ...h.waiting], yes = await Promise.all(all.map(async (p) => (await sb.rpc("home_answers_for", { p_person: p.id })).data === true));
  return new Set(all.filter((_, i) => yes[i]).map((p) => p.id));
}
