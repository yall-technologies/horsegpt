import "server-only";
import { db } from "@core/data/db";
import { getMyHorses } from "@/lib/data/horses";
import type { LinkRef } from "../domain/links";
import { LIST } from "../config/limits";

// Everything the "Link to" picker needs: what a member can link to, what a record is linked to, and saving it.
// Table: horsegpt.record_links (migration 20261217302000). Missing table = nothing linked yet, never an error screen.

export async function linkOptions(): Promise<LinkRef[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const [horses, pages, stock] = await Promise.all([
    getMyHorses(),
    sb.from("profiles").select("id,kind,name").eq("owner_id", userId).in("kind", ["farm", "business", "trainer"]).order("name").limit(100),
    sb.from("stock_animals").select("id,tag,kind,kind_other").eq("owner_id", userId).order("tag").limit(LIST.lookupRows),
  ]);
  const out: LinkRef[] = horses.rows.map((h) => ({ kind: "horse", id: h.id, label: h.barn_name?.trim() || h.name, sub: h.barn_name ? h.name : h.breed }));
  for (const p of (pages.data ?? []) as { id: string; kind: string; name: string }[]) out.push({ kind: p.kind === "farm" ? "farm" : "business", id: p.id, label: p.name, sub: p.kind === "trainer" ? "Trainer page" : null });
  for (const s of (stock.data ?? []) as { id: string; tag: string; kind: string; kind_other: string | null }[]) out.push({ kind: "animal", id: s.id, label: s.tag, sub: s.kind === "other" ? s.kind_other : s.kind });
  return out;
}
