import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET } from "../domain/uploads-data-shared";
import { FILE } from "../config/limits";

// Signed links (10 minutes) so the member can open their own original files. Never public links.
export async function signedLinks(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, FILE.signedLinkSeconds);
  const out: Record<string, string> = {};
  for (const d of Array.isArray(data) ? data : []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
