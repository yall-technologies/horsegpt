import "server-only";
import { supabaseServer } from "@core/supabase/server";

// The event id behind a public event address (/events/<slug>), or null. Events have one row; /events/<slug> and
// /event/<id> are two addresses for it.
export async function eventIdForSlug(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("events").select("id").eq("slug", slug).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}
