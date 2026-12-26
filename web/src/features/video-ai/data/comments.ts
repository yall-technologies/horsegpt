import "server-only";
import { cache } from "react";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { Comment, Drawing } from "../domain/drawing";
import { runErrorWords } from "../domain/run-errors";

type Row = {
  id: string; parent_id: string | null; at_ms: number; body: string; drawing: Drawing | null; voice_path: string | null; voice_ms: number | null;
  created_at: string; author_name: string; mine: boolean; by_rider: boolean; by_coach: boolean;
};

export const listComments = cache(async (logId: string): Promise<Loaded<Comment>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("video_comment_list", { p_log: logId });
  const out = loaded(data as Row[] | null, error, "listComments");
  return {
    rows: out.rows.map((r) => ({ id: r.id, parentId: r.parent_id, atMs: r.at_ms, body: r.body, drawing: r.drawing, voicePath: r.voice_path, voiceMs: r.voice_ms, createdAt: r.created_at,
      mine: r.mine, byRider: r.by_rider, byCoach: r.by_coach, authorName: r.mine ? "You" : r.author_name })),
    failed: out.failed,
  };
});

export type NewComment = { logId: string; atMs: number; body: string; drawing: Drawing | null; parentId: string | null; voicePath: string | null; voiceMs: number | null };
export async function addComment(c: NewComment): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("video_comments").insert({
    training_log_id: c.logId, author_id: userId, at_ms: c.atMs, body: c.body, drawing: c.drawing, parent_id: c.parentId, voice_path: c.voicePath, voice_ms: c.voiceMs,
  }).select("id").single();
  if (error || !data) return /HG_/.test(error?.message ?? "") ? { ok: false, error: runErrorWords(error?.message) } : savedError(error, "addComment");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteComment(id: string): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { error, count } = await sb.from("video_comments").delete({ count: "exact" }).eq("id", id);
  return !error && (count ?? 0) > 0;
}
