import "server-only";
import { db } from "@core/data/db";
import type { LinkKind, LinkRef, SourceKind } from "../domain/links";
import { linkOptions } from "./link-options";

/** Links for several records at once, with names filled in. */
export async function linksFor(source: SourceKind, ids: string[]): Promise<Map<string, LinkRef[]>> {
  const map = new Map<string, LinkRef[]>();
  const { sb, userId } = await db();
  if (!userId || !ids.length) return map;
  const { data, error } = await sb.from("record_links").select("source_id,target_kind,target_id").eq("source_kind", source).in("source_id", ids.slice(0, 500));
  if (error || !data?.length) return map;
  const options = new Map((await linkOptions()).map((o) => [`${o.kind}:${o.id}`, o]));
  for (const r of data as { source_id: string; target_kind: LinkKind; target_id: string }[]) {
    const o = options.get(`${r.target_kind}:${r.target_id}`);
    if (!o) continue;
    map.set(r.source_id, [...(map.get(r.source_id) ?? []), o]);
  }
  return map;
}
