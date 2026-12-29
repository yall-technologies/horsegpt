import "server-only";
import { friendly } from "@/lib/data/barn-team";
import { db } from "@core/data/db";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { barnOn, OFF_NOTE } from "./barn-on";

/** The row is there already: this phone sent it before and didn't hear back. */
const sentBefore = (e: { code?: string; message?: string }) => e.code === "23505" && /_pkey"/.test(e.message ?? "");

export type Sent<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const NOT_YET = "This isn't switched on yet. Nothing was changed.";
const REFUSED = "That didn't save. You may need edit access at this barn.";

/** The database answers in lower case without a full stop; a person reads a sentence. */
const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}${/[.?!]$/.test(s) ? "" : "."}`;

type PgAnswer = PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;

/** Runs one change; a refusal comes back in plain words. */
export async function send<T = unknown>(where: string, call: (sb: Awaited<ReturnType<typeof db>>["sb"]) => PgAnswer): Promise<Sent<T>> {
  try {
    const { sb, userId } = await db();
    if (!userId) return { ok: false, error: "Sign in again to save." };
    if (!(await barnOn())) return { ok: false, error: OFF_NOTE };
    const { data, error } = await call(sb);
    if (!error || sentBefore(error)) return { ok: true, data: data as T };
    console.error(`[barn] ${where}:`, error.code, error.message);
    return { ok: false, error: isMissing(error) ? NOT_YET : sentence(friendly(error.message, REFUSED)) };
  } catch (e) {
    console.error(`[barn] ${where}:`, e);
    return { ok: false, error: OFFLINE };
  }
}

/** A list from a database function. */
export async function ask<T>(fn: string, args: Record<string, unknown>): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId || !(await barnOn())) return { rows: [], state: "ok" };
  return loadRows<T>(sb.rpc(fn, args));
}
