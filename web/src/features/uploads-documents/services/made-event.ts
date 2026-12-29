import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The draft event the reader made from this upload (a flyer that waited in line), or null. */
export async function madeEvent(batch: string): Promise<string | null> {
  const { data } = await (await supabaseServer()).from("upload_links").select("target_id, uploads!inner(batch_id)")
    .eq("uploads.batch_id", batch).eq("target_kind", "event").is("undone_at", null).limit(1).maybeSingle();
  return (data as { target_id: string } | null)?.target_id ?? null;
}
