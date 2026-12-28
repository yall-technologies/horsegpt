import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { plainAppError } from "../domain/plain-error";
import { forgetStore } from "./forget-store";

export type AppCallResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/** Runs one database function as the signed-in member, answers in plain words, and drops their kept Apps list. */
export async function appCall<T = null>(fn: string, args: Record<string, unknown>): Promise<AppCallResult<T>> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again, then try once more." };
  const { data, error } = await (await supabaseServer()).rpc(fn, args);
  if (error) return { ok: false, error: plainAppError(error.message) };
  forgetStore(me.userId);
  return { ok: true, data: data as T };
}
