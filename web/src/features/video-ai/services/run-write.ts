import "server-only";
import { db } from "@core/data/db";
import { runErrorWords } from "../domain/run-errors";

export type Written<T> = { ok: true; value: T } | { ok: false; error: string };

/** Calls one of this app's writing functions and turns a refusal into plain words. */
export async function runWrite<T>(fn: string, args: Record<string, unknown>): Promise<Written<T>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    console.error(`[video] ${fn}:`, error.message);
    return { ok: false, error: runErrorWords(error.message) };
  }
  return { ok: true, value: data as T };
}
