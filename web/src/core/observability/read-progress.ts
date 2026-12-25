import "server-only";
import type { supabaseServer } from "@core/supabase/server";

const PERCENT = 100;

/** How much of the roadmap is marked done and live, counted from the roadmap itself. */
export async function readProgress(sb: Awaited<ReturnType<typeof supabaseServer>>): Promise<{ done: number; total: number; pct: number } | null> {
  const stories = () => sb.from("roadmap_items").select("id", { count: "exact", head: true }).eq("kind", "story");
  const [all, live] = await Promise.all([stories(), stories().eq("status", "DONE_LIVE")]);
  if (all.error || live.error || !all.count) return null;
  const done = live.count ?? 0;
  return { done, total: all.count, pct: Math.floor((done / all.count) * PERCENT) };
}
