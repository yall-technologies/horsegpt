import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type WaitlistRow = { id: string; contact: string; status: string; created_at: string; total: number };

export const listWaitlist = async (status: string) =>
  loadRows<WaitlistRow>((await supabaseServer()).rpc("admin_waitlist", { p_status: status }));
