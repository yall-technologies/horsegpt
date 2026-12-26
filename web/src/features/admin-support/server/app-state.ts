import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

export type AppState = { off: string[]; closed: boolean; closedNote: string | null; banner: string | null };
const OPEN: AppState = { off: [], closed: false, closedNote: null, banner: null };
type Row = { off?: string[]; closed?: boolean; closed_note?: string | null; banner?: string | null };

/** What Admin has turned off or closed for the person asking. A failed read never closes anything. */
export const appState = cache(async (): Promise<AppState> => {
  const { data, error } = await (await supabaseServer()).rpc("app_state");
  if (error || !data) return OPEN;
  const r = data as Row;
  return { off: r.off ?? [], closed: r.closed === true, closedNote: r.closed_note ?? null, banner: r.banner ?? null };
});
