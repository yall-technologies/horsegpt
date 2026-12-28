import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type Said = { ok: true; data: unknown } | { ok: false; message: string };
const NO_SIGNAL = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";
const SIGNED_OUT = "Sign in again to save.";

/** "HG_FULL: the season is full" is written for people after the colon. Anything else stays in the server's log. */
const plain = (message: string) => {
  const words = /^HG_[A-Z_]+:\s*(.+)$/s.exec(message)?.[1];
  return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}.` : null;
};

/** Runs one database function as the signed-in member. The database decides whether they may. */
export async function callDb(fn: string, args: Record<string, unknown>): Promise<Said> {
  try {
    const sb = await supabaseServer();
    const { data: who } = await sb.auth.getUser();
    if (!who.user) return { ok: false, message: SIGNED_OUT };
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data };
    console.error(`[breeding] ${fn}:`, error.message);
    return { ok: false, message: plain(error.message ?? "") ?? "That didn't save. Check what you typed and try again." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
