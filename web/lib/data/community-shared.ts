import "server-only";
import { isMissing } from "@core/data/safe";
import type { Result } from "@features/uploads-documents/server";

export type PgError = { code?: string; message?: string } | null;
export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export function fail<T>(e: PgError, what: string): Result<T> {
  const missing = isMissing(e);
  // Messages raised by the backend's own checks (limits, deadlines) are written for members: show them.
  const hg = /^HG_[A-Z_]+: (.+)$/.exec(e?.message ?? "")?.[1];
  const own = hg ?? (e?.code === "P0001" && e?.message ? e.message : null);
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet. Nothing was lost.` : own ?? `${what} didn't go through. Check your signal and try again.` };
}
