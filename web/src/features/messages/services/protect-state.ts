import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Disappearing timer, sealed and View once for one chat (horsegpt.dm_protect_state). None is offered when a member
// under 18 is in the chat: a linked parent sees every message. Timer choices (hours) come from the admin panel.
export type ProtectState = { disappearHours: number | null; sealed: boolean; hasMinor: boolean; canSetTimer: boolean; choices: number[]; viewOnceOk: boolean };

export async function protectState(thread: string): Promise<ProtectState | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("dm_protect_state", { p_thread: thread });
  const r = (Array.isArray(data) ? data[0] : null) as {
    disappear_hours: number | null; sealed: boolean; has_minor: boolean; can_set_timer: boolean; choices: unknown; view_once_ok: boolean;
  } | null;
  if (!r) return null;
  const choices = Array.isArray(r.choices) ? r.choices.filter((n): n is number => Number.isInteger(n) && n > 0) : [];
  return { disappearHours: r.disappear_hours, sealed: r.sealed, hasMinor: r.has_minor, canSetTimer: r.can_set_timer, choices, viewOnceOk: r.view_once_ok };
}
