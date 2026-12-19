import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Short-lived links to open a conversation's photos, files and voice messages (private bucket; the storage rules check
// the member is in the conversation).
const LINK_SECONDS = 3600;

export async function attachmentLinks(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.storage.from("dm-media").createSignedUrls(paths, LINK_SECONDS);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}
