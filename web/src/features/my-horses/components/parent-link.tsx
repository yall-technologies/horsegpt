import Link from "next/link";
import { supabaseServer } from "@core/supabase/server";
import { entityForName } from "@/lib/data/entities";
import { entityHref, normName } from "@/lib/entity-core";
import { REF_TEXT } from "../domain/text-limits";

// 1.7 / 2.112 / 2.113: a sire or dam on a horse page was plain text, so "El Shady Zorrero" or Halo had no page to open.
// Each parent name now opens its page: one of the member's own horses first (by registered or barn name), then our
// public page for that exact name when there is only one, else the horse search with the name filled in (find it or add it).
// Read-only: it never creates a page or links records; the member does that from where it lands.
export async function parentHrefs(names: (string | null | undefined)[], ownerId: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const want = [...new Set(names.filter((n): n is string => !!n && n.trim().length > 1 && n !== "UNKNOWN"))];
  if (!want.length) return out;
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id,name,barn_name").eq("owner_id", ownerId).is("hidden_at", null).limit(500);
  const mine = new Map<string, string>();
  for (const a of (data ?? []) as { id: string; name: string | null; barn_name: string | null }[]) {
    for (const n of [a.name, a.barn_name]) if (n && !mine.has(normName(n))) mine.set(normName(n), `/horses/a-${a.id}`);
  }
  await Promise.all(want.map(async (n) => {
    const own = mine.get(normName(n));
    if (own) { out.set(n, own); return; }
    const hit = await entityForName(n, "horse").catch(() => null);
    out.set(n, hit ? entityHref(hit.kind, hit.slug) : `/horse?${new URLSearchParams({ q: n.slice(0, REF_TEXT) })}`);
  }));
  return out;
}

export function ParentName({ name, href }: { name: string; href?: string }) {
  if (!href) return <span className="font-semibold">{name}</span>;
  return <Link href={href} className="font-semibold underline decoration-1 underline-offset-2">{name}</Link>;
}
