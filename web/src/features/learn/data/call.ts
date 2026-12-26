import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { TRY_AGAIN, problemText } from "../domain/problems";

export type Sent<T> = { ok: true; data: T } | { ok: false; error: string };

/** Reads rows (or one jsonb value as a single row) from a database function. */
export async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}
export async function askOne<T>(fn: string, args: Record<string, unknown> = {}): Promise<{ row: T | null; state: Loaded<T>["state"] }> {
  const r = await ask<T>(fn, args);
  return { row: r.rows[0] ?? null, state: r.state };
}
/** Runs a database function that changes something; a refusal comes back in plain words. */
export async function send<T = null>(fn: string, args: Record<string, unknown> = {}): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    console.error(fn, error.code, error.message);
    return { ok: false, error: isMissing(error) ? "This isn't switched on yet. Nothing was changed." : problemText(error.message) };
  } catch (e) {
    console.error(fn, e);
    return { ok: false, error: TRY_AGAIN };
  }
}
