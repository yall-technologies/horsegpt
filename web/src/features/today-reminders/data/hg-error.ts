import "server-only";
import { notBuiltYet, NOT_READY, SAVE_FAILED } from "@core/data/db";

type DbError = { code?: string; message?: string } | null;
export type Failed = { ok: false; error: string };

/** The database's own words for a refusal ("HG_CODE: words"), or plain words for a lost signal. Never the raw error. */
export function refused(e: DbError, where: string): Failed {
  const said = /HG_[A-Z_]+: (.+)$/.exec(e?.message ?? "")?.[1];
  if (said) return { ok: false, error: `${said.charAt(0).toUpperCase()}${said.slice(1)}.` };
  console.error(`[today] ${where}:`, e?.message ?? e);
  return { ok: false, error: notBuiltYet(e) ? NOT_READY : SAVE_FAILED };
}
export const SIGN_IN: Failed = { ok: false, error: "Sign in again to save." };
