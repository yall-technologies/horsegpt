import "server-only";
import { db } from "@core/data/db";

const LINK_SECONDS = 3600;

/** Links that open the barn's photos for an hour. A path the member may not see gets no link. */
export async function fileLinks(paths: readonly (string | null | undefined)[]): Promise<Record<string, string>> {
  const want = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!want.length) return {};
  const { sb } = await db();
  const { data, error } = await sb.storage.from("care-files").createSignedUrls(want, LINK_SECONDS);
  if (error) console.error("[barn] file links:", error.message);
  return Object.fromEntries((data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : [])));
}
