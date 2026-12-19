import "server-only";
import { db } from "@core/data/db";
import { LINK_KINDS, type LinkKind, type SourceKind } from "../domain/links";

export async function saveLinks(source: SourceKind, sourceId: string, refs: { kind: LinkKind; id: string }[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const clean = refs.filter((r) => (LINK_KINDS as readonly string[]).includes(r.kind));
  const { error: e1 } = await sb.from("record_links").delete().eq("source_kind", source).eq("source_id", sourceId);
  if (e1) return { ok: false, error: "Links aren't switched on yet, or the signal dropped. Nothing was changed." };
  if (!clean.length) return { ok: true };
  const { error } = await sb.from("record_links").insert(clean.map((r) => ({ owner_id: userId, source_kind: source, source_id: sourceId, target_kind: r.kind, target_id: r.id })));
  if (error) return { ok: false, error: "That link didn't save. Check it is one of your own horses, farms or businesses and try again." };
  return { ok: true };
}
