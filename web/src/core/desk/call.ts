import "server-only";
import { revalidatePath } from "next/cache";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { DeskResult } from "./result";
import { plainProblem, TRY_AGAIN } from "./words";

type Sent<T> = { ok: true; data: T } | { ok: false; error: string };

/** Reads a list from one database function. */
export async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}

/** Reads one answer from a database function: its first row, or nothing. */
export async function askOne<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  return (await ask<T>(fn, args)).rows[0] ?? null;
}

/** Runs one database function that changes something; a refusal comes back in plain words. */
export async function send<T = null>(fn: string, args: Record<string, unknown>, words?: Record<string, string>): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    console.error(fn, error.code, error.message);
    return { ok: false, error: isMissing(error) ? plainProblem("HG_OFF") : plainProblem(error.message, words) };
  } catch (e) {
    console.error(fn, e);
    return { ok: false, error: TRY_AGAIN };
  }
}

/** Turns what the database said into what the form shows, and reads the changed screens again. */
export function told(r: Sent<unknown>, done: string, path: string, href?: string): DeskResult {
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(path, "layout");
  return { ok: true, message: done, href };
}
