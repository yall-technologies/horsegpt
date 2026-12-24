import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type SavedNote = { id: string; label: string };
export type SavedNotes = { feed: SavedNote[]; words: SavedNote[]; failed: boolean };

/** Your saved feed notes and your saved words, newest first. */
export async function loadNotes(): Promise<SavedNotes> {
  const me = await getMe();
  if (!me) return { feed: [], words: [], failed: false };
  const sb = await supabaseServer();
  const [feed, words] = await Promise.all([
    sb.from("barnboss_outbox").select("id, payload_json").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("barnboss_free_text").select("id, kind, raw_label, canonical_label").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
  ]);
  const feedRows = (feed.data ?? []) as { id: string; payload_json: { note?: string } | null }[];
  const wordRows = (words.data ?? []) as { id: string; kind: string; raw_label: string; canonical_label: string | null }[];
  return {
    feed: feedRows.flatMap((r) => (r.payload_json?.note ? [{ id: r.id, label: r.payload_json.note }] : [])),
    words: wordRows.map((r) => ({ id: r.id, label: `${r.kind.replace(/^./, (c) => c.toUpperCase())}: ${r.canonical_label || r.raw_label}` })),
    failed: Boolean(feed.error || words.error),
  };
}
