import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { loadRows } from "@core/data/safe";
import { SIGNED_URL_SECONDS } from "../config/caps";
import { SOCIAL_BUCKET, fail, storePostMedia, type Done } from "../feed/social-data";
import type { Reaction } from "../domain/social-core";

// Corral W31 (S16): replies, pins, comment photos, edits, reactions, the poster's hidden words, comments off.
// Reads comment_extras (runs as the member, so row security picks the rows), then signs only those photo paths.
export type CommentExtra = {
  id: string; parent_id: string | null; pinned: boolean; media_ref: string | null; edited: boolean; filtered: boolean;
  reactions: Partial<Record<Reaction, number>>; my_reaction: Reaction | null; can_pin: boolean; photo: string | null;
};

const say = (m: string) =>
  /HG_COMMENTS_OFF/.test(m) ? "The poster turned comments off."
  : /HG_TOO_LATE/.test(m) ? "The time to edit this comment has passed."
  : /HG_NOT_YOURS/.test(m) ? "Only the writer can edit and only the poster can pin."
  : /HG_BAD_PARENT/.test(m) ? "That comment is gone. Reload the page."
  : "That didn't save. Try again.";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;
async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    if (!error) return { ok: true, data: null };
    return /HG_/.test(error.message ?? "") ? { ok: false, error: say(error.message ?? "") } : fail(error);
  } catch {
    return { ok: false, error: say("") };
  }
}

export async function extrasFor(postId: string): Promise<Map<string, CommentExtra>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<CommentExtra, "photo">>(sb.rpc("comment_extras", { p_post: postId }));
  const paths = r.rows.flatMap((x) => (x.media_ref ? [x.media_ref] : []));
  const urls = new Map<string, string>();
  const svc = supabaseService();
  if (svc && paths.length) {
    const { data } = await svc.storage.from(SOCIAL_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return new Map(r.rows.map((x) => [x.id, { ...x, photo: x.media_ref ? urls.get(x.media_ref) ?? null : null }]));
}

export async function addCommentPlus(me: string, p: { post: string; body: string; parent: string | null; photo: File | null; actor: string | null }): Promise<Done> {
  let media_ref: string | null = null;
  if (p.photo && p.photo.size > 0) {
    const up = await storePostMedia(me, p.post, Date.now(), p.photo);
    if (!up.ok) return up;
    media_ref = up.data.path;
  }
  return run((sb) => sb.from("post_comments").insert({ post_id: p.post, body: p.body, parent_id: p.parent, media_ref, actor_page_id: p.actor }));
}
export const editComment = (id: string, body: string) => run((sb) => sb.from("post_comments").update({ body }).eq("id", id));
export const pinComment = (id: string, on: boolean) =>
  run((sb) => sb.from("post_comments").update({ pinned_at: on ? new Date().toISOString() : null }).eq("id", id));
export async function reactComment(id: string, kind: Reaction | null): Promise<Done> {
  const off = await run((sb) => sb.from("comment_reactions").delete().eq("comment_id", id));
  if (!off.ok || !kind) return off;
  return run((sb) => sb.from("comment_reactions").insert({ comment_id: id, kind }));
}
export const setCommentsOff = (post: string, off: boolean) => run((sb) => sb.from("posts").update({ comments_off: off }).eq("id", post));

export async function myWords(): Promise<string[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ word: string }>(sb.from("comment_filters").select("word").order("word"));
  return r.rows.map((w) => w.word);
}
export const addWord = (word: string) => run((sb) => sb.from("comment_filters").insert({ word }));
export const removeWord = (word: string) => run((sb) => sb.from("comment_filters").delete().eq("word", word));
export async function commentsOff(post: string): Promise<boolean> {
  const sb = await supabaseServer();
  const r = await loadRows<{ comments_off: boolean }>(sb.from("posts").select("comments_off").eq("id", post).limit(1));
  return r.rows[0]?.comments_off === true;
}
