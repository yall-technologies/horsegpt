import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type CheckinRow = { id: string; contact_name: string; mode: string; destination: string | null; due_at: string; status: string };
export type CheckinView = CheckinRow & { mine: boolean; member_name: string; last_lat: number | null; last_lng: number | null; last_at: string | null };

// My running Check Ins (horsegpt.checkins_mine), or one Check In for me or its contact (horsegpt.checkin_view).
export async function checkins(id: string | null = null) {
  const sb = await supabaseServer();
  return id ? loadRows<CheckinView>(sb.rpc("checkin_view", { p_id: id })) : loadRows<CheckinView>(sb.rpc("checkins_mine"));
}
