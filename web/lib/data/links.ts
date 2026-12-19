import "server-only";
import { db } from "@core/data/db";
import { getMyHorses } from "./horses";
import { LINK_KINDS, type LinkKind, type LinkRef, type SourceKind } from "@/lib/links";

// Everything the "Link to" picker needs: what a member can link to, what a record is linked to, and saving it.
// Table: horsegpt.record_links (migration 20261217302000). Missing table = nothing linked yet, never an error screen.

export async function linkOptions(): Promise<LinkRef[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const [horses, pages, stock] = await Promise.all([
    getMyHorses(),
    sb.from("profiles").select("id,kind,name").eq("owner_id", userId).in("kind", ["farm", "business", "trainer"]).order("name").limit(100),
    sb.from("stock_animals").select("id,tag,kind,kind_other").eq("owner_id", userId).order("tag").limit(300),
  ]);
  const out: LinkRef[] = horses.rows.map((h) => ({ kind: "horse", id: h.id, label: h.barn_name?.trim() || h.name, sub: h.barn_name ? h.name : h.breed }));
  for (const p of (pages.data ?? []) as { id: string; kind: string; name: string }[]) out.push({ kind: p.kind === "farm" ? "farm" : "business", id: p.id, label: p.name, sub: p.kind === "trainer" ? "Trainer page" : null });
  for (const s of (stock.data ?? []) as { id: string; tag: string; kind: string; kind_other: string | null }[]) out.push({ kind: "animal", id: s.id, label: s.tag, sub: s.kind === "other" ? s.kind_other : s.kind });
  return out;
}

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

// Extra photos, screenshots and PDFs on a record (horsegpt.record_files). Files live in the member's own folder of the private "records" bucket.
export type RecordFile = { id: string; source_id: string; file_path: string; file_name: string | null; mime_type: string | null };

export async function addRecordFiles(source: "expense" | "ride" | "feed_post" | "other", sourceId: string, files: { path: string; name: string; mime: string; size: number }[]): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId || !files.length) return !files.length;
  const rows = files.filter((f) => f.path.startsWith(`${userId}/`)).slice(0, 10)
    .map((f) => ({ owner_id: userId, source_kind: source, source_id: sourceId, file_path: f.path.slice(0, 400), file_name: f.name.slice(0, 200), mime_type: f.mime.slice(0, 120), size_bytes: Math.max(0, Math.round(f.size)) }));
  if (!rows.length) return false;
  const { error } = await sb.from("record_files").insert(rows);
  return !error;
}

export async function recordFilesFor(source: "expense" | "ride" | "feed_post" | "other", ids: string[]): Promise<Map<string, RecordFile[]>> {
  const map = new Map<string, RecordFile[]>();
  const { sb, userId } = await db();
  if (!userId || !ids.length) return map;
  const { data } = await sb.from("record_files").select("id,source_id,file_path,file_name,mime_type").eq("source_kind", source).in("source_id", ids.slice(0, 500));
  for (const r of (data ?? []) as RecordFile[]) map.set(r.source_id, [...(map.get(r.source_id) ?? []), r]);
  return map;
}
