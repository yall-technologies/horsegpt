import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Short-lived links to open a conversation's photos, files and voice messages (private dm-media bucket; the storage
// rules check the member is in the conversation), or stickers (private stickers bucket; any member reads).
const LINK_SECONDS = 3600;

export async function attachmentLinks(paths: string[], bucket: "dm-media" | "stickers" = "dm-media"): Promise<Map<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(bucket).createSignedUrls(unique, LINK_SECONDS);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}
