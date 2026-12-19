import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

// Shared bits for lib/data/*: the signed-in member's client and id, and error handling.
// Every read returns { rows, failed }: rows is empty on any error. failed is true only for real problems
// (network, server); a table that does not exist yet counts as "nothing saved yet", so screens show their
// empty state with a next step instead of an error.

export type Loaded<T> = { rows: T[]; failed: boolean };
export type Saved<T = string> = { ok: true; id: T } | { ok: false; error: string };

type PgError = { code?: string; message?: string } | null;

const NOT_BUILT = new Set(["42P01", "PGRST205", "PGRST204", "PGRST200", "42703", "PGRST202"]);
export const notBuiltYet = (e: PgError) => Boolean(e && e.code && NOT_BUILT.has(e.code));

export function loaded<T>(data: T[] | null, error: PgError, where: string): Loaded<T> {
  if (error) {
    if (!notBuiltYet(error)) console.error(`[care data] ${where}:`, error.message ?? error);
    return { rows: [], failed: !notBuiltYet(error) };
  }
  return { rows: data ?? [], failed: false };
}

export const SAVE_FAILED = "That didn't save. Check your signal and try again.";
export const NOT_READY = "Saving this kind of record isn't switched on yet. Nothing was lost: try again later.";

export function savedError(e: PgError, where: string): { ok: false; error: string } {
  console.error(`[care data] ${where}:`, e?.message ?? e);
  return { ok: false, error: notBuiltYet(e) ? NOT_READY : SAVE_FAILED };
}

export const db = cache(async () => {
  const sb = await supabaseServer();
  // Checked locally with the project's public signing key (no sign-in server round trip; load test Dec 16).
  const { data } = await sb.auth.getClaims().catch(() => ({ data: null }));
  return { sb, userId: data?.claims?.sub ?? null };
});
