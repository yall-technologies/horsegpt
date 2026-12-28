import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { FeedPost } from "@/lib/social-card";

// Long videos, sound and documents on posts live in their own private bucket. Row security there decides who gets an address.
export const POST_FILES = "post-files";
const PHOTOS = "post-media";
const HOUR = 3600;

export async function signedFrom(bucket: string, paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(bucket).createSignedUrls([...new Set(paths)], HOUR).catch(() => ({ data: null }));
  return new Map((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])));
}

const besideOf = (p: FeedPost) => (p.more.beside && "path" in p.more.beside ? p.more.beside : null);
const quoteOf = (p: FeedPost) => (p.quote && "id" in p.quote ? p.quote : null);

/** Adds the addresses of the files that sit beside posts. Posts without any cost nothing. */
export async function withFiles(posts: FeedPost[]): Promise<FeedPost[]> {
  const long: string[] = [], short: string[] = [];
  for (const p of posts) {
    const b = besideOf(p), q = quoteOf(p);
    if (p.more.file) long.push(p.more.file.path);
    if (p.more.sound_path) long.push(p.more.sound_path);
    if (b?.sound_path) long.push(b.sound_path);
    if (q?.sound_path) long.push(q.sound_path);
    if (b?.path) (b.long ? long : short).push(b.path);
  }
  if (!long.length && !short.length) return posts;
  const [files, media] = await Promise.all([signedFrom(POST_FILES, long), signedFrom(PHOTOS, short)]);
  return posts.map((p) => {
    const { file, sound_path: sound } = p.more, b = besideOf(p), q = quoteOf(p);
    return { ...p, ...(q?.sound_path && { quote: { ...q, sound_url: files.get(q.sound_path) ?? null } }), more: { ...p.more,
      ...(file && { file: { ...file, url: files.get(file.path) ?? null } }), ...(sound && { sound_url: files.get(sound) ?? null }),
      ...(b?.path && { beside: { ...b, url: (b.long ? files : media).get(b.path) ?? null, ...(b.sound_path && { sound_url: files.get(b.sound_path) ?? null }) } }) } };
  });
}
