import "server-only";
import { ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { supabaseService } from "@core/supabase/service";
import type { PaperView } from "../domain/papers";

/** What a paper's code shows, for anyone. null: no papers have it. "down": it couldn't be checked. */
export async function openPapers(code: string): Promise<PaperView | null | "down"> {
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_papers_open", { p_code: code });
  if (error) return "down";
  const view = data as PaperView | null;
  return view && { ...view, made_on: ymdIn(view.made_on, await getTz()) };
}
