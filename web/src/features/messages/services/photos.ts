import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { LINK_MINUTES, SECONDS_A_MINUTE } from "../config/ui";

/** Links for page and member photos that open for a while. */
export async function photoLinks<T extends { photo: string | null }>(list: T[]): Promise<T[]> {
  const paths = [...new Set(list.flatMap((r) => (r.photo ? [r.photo] : [])))];
  if (!paths.length) return list;
  const { data } = await (await supabaseServer()).storage.from("photos").createSignedUrls(paths, LINK_MINUTES * SECONDS_A_MINUTE);
  const link = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return list.map((r) => ({ ...r, photo: r.photo ? link.get(r.photo) ?? null : null }));
}
