import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { PaperView } from "../domain/papers";

/** What a paper's code shows, for anyone. null: no papers have it. "down": it couldn't be checked. */
export async function openPapers(code: string): Promise<PaperView | null | "down"> {
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_papers_open", { p_code: code });
  return error ? "down" : (data as PaperView | null);
}
