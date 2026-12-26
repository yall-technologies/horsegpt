"use server";
import { searchMembers } from "@/lib/data/messages";
import { QUERY_MAX, SEARCH_MIN } from "../config/ui";
import type { Pick } from "../domain/types";

export async function findPeopleToAdd(words: string): Promise<{ list: Pick[]; error?: string }> {
  const q = words.trim().slice(0, QUERY_MAX);
  if (q.length < SEARCH_MIN) return { list: [] };
  const r = await searchMembers(q);
  return { list: r.rows.map((p) => ({ id: p.user_id, title: p.display_name, sub: p.context ?? undefined })), error: r.state === "error" ? "Search didn't work. Check your signal and try again." : undefined };
}
