import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// S10 content console: posts written ahead and published by the server when due (change file 20261219110900).
export type Scheduled = { id: string; body: string; audience: "everyone" | "followers" | "only_me"; post_at: string; status: "scheduled" | "posted" | "canceled" | "failed"; post_id: string | null };
export type Done = { ok: true } | { ok: false; error: string };

const why = (e: { message?: string; code?: string }): Done => ({ ok: false, error: isMissing(e) ? "This isn't switched on yet. Nothing was saved." : "That didn't go through. Check your signal and try again." });

export async function myScheduled(limit: number): Promise<Loaded<Scheduled>> {
  const sb = await supabaseServer();
  return loadRows<Scheduled>(sb.from("scheduled_posts").select("id,body,audience,post_at,status,post_id").order("post_at", { ascending: false }).limit(limit));
}
export async function schedulePost(p: { body: string; audience: Scheduled["audience"]; post_at: string }): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.from("scheduled_posts").insert(p);
  return error ? why(error) : { ok: true };
}
export async function cancelScheduled(id: string): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.from("scheduled_posts").update({ status: "canceled" }).eq("id", id).eq("status", "scheduled");
  return error ? why(error) : { ok: true };
}
