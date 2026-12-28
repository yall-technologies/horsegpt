import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing } from "@core/data/safe";
import { errorText, isFinal } from "../domain/error-text";
import type { Result } from "../domain/types";

/** Asks the database to do one thing as the signed-in member, and answers in plain words when it can't. */
export async function ask<T = null>(fn: string, args: Record<string, unknown> = {}, fallback?: string): Promise<Result<T>> {
  try {
    const { data, error } = await (await supabaseServer()).rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    if (isMissing(error)) return { ok: false, code: "missing", error: "Messages aren't switched on yet. Nothing was sent." };
    return { ok: false, code: isFinal(error.message) ? "final" : undefined, error: errorText(error.message, fallback) };
  } catch {
    return { ok: false, error: errorText("", fallback) };
  }
}
