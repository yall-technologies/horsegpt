import "server-only";
import type { Loaded } from "@core/data/safe";
import { memberHandles } from "@/lib/data/handles";
import { POST_FILES, signedFrom } from "@/lib/data/post-files";
import { signedLinks } from "@/lib/data/social";
import { ask } from "./call";

export type CommentSort = "oldest" | "newest" | "top";
type Row = {
  id: string; parent_id: string | null; author: string; author_name: string; body: string; created_at: string; mine: boolean; hidden: boolean; hidden_reason: string | null;
  photo: string | null; pinned: boolean; edited: boolean; tucked: boolean; likes: number; i_like: boolean; poster: boolean; poster_likes: boolean;
};
export type Comment = Row & { author_handle: string | null; photo_url: string | null; voice_url: string | null; replies: Comment[] };

const SOUND = /\.(m4a|mp3|webm|ogg|wav)$/i;

/** A post's comments, each with its replies under it. */
export async function listComments(post: string, sort: CommentSort, limit: number): Promise<Loaded<Comment>> {
  const r = await ask<Row>("comment_cards", { p_post: post, p_sort: sort, p_limit: limit });
  const files = r.rows.flatMap((c) => c.photo ?? []), voices = files.filter((f) => SOUND.test(f)), photos = files.filter((f) => !SOUND.test(f));
  const [handles, links, sounds] = await Promise.all([memberHandles(r.rows.map((c) => c.author)), photos.length ? signedLinks(photos) : {} as Record<string, string>, signedFrom(POST_FILES, voices)]);
  const top: Comment[] = [];
  const byId = new Map<string, Comment>();
  for (const row of r.rows) {
    const voice = row.photo && SOUND.test(row.photo) ? row.photo : null;
    const c: Comment = { ...row, voice_url: voice ? sounds.get(voice) ?? null : null, author_handle: handles.get(row.author) ?? null, photo_url: row.photo && !voice ? links[row.photo] ?? null : null, replies: [] };
    if (row.parent_id) byId.get(row.parent_id)?.replies.push(c);
    else { byId.set(c.id, c); top.push(c); }
  }
  return { ...r, rows: top };
}
