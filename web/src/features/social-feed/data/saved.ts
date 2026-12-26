import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

/** The names of my folders, by the alphabet. */
export async function savedFolders(): Promise<string[]> {
  const { sb } = await db();
  const r = await loadRows<{ folder: string }>(sb.from("post_saves").select("folder"));
  return [...new Set(r.rows.map((x) => x.folder))].sort((a, b) => a.localeCompare(b));
}

export type PastWords = { body: string | null; replaced_at: string };
/** What a post said before each change, newest first. */
export async function pastWords(post: string) {
  const { sb } = await db();
  return loadRows<PastWords>(sb.from("post_edits").select("body,replaced_at").eq("post_id", post).order("replaced_at", { ascending: false }));
}
