import "server-only";
import { db } from "@core/data/db";
import { BUCKET } from "./reviews";

/** Signed links (1 hour) for files the signed-in person may read. Files they may not read are left out. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const list = paths.filter(Boolean);
  if (!list.length) return {};
  const { sb } = await db();
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(list, 3600);
  const out: Record<string, string> = {};
  for (const d of Array.isArray(data) ? data : []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
  return out;
}
