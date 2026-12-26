import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { problemText, TRY_AGAIN } from "../domain/problems";

export type Sent<T> = { ok: true; data: T } | { ok: false; error: string };

/** Reads a list from one database function. */
export async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}

/** Runs one database function that changes something; a refusal comes back in plain words. */
export async function send<T = null>(fn: string, args: Record<string, unknown>, daily?: string): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    console.error(fn, error.code, error.message);
    return { ok: false, error: isMissing(error) ? "This isn't switched on yet. Nothing was changed." : problemText(error.message, daily) };
  } catch (e) {
    console.error(fn, e);
    return { ok: false, error: TRY_AGAIN };
  }
}
