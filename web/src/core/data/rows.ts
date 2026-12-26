import "server-only";
import { revalidatePath } from "next/cache";
import { say, type FormResult } from "@core/forms/read";
import { problemWords, type Words } from "@core/forms/problems";
import { db, savedError, type Saved } from "./db";

// How a small app reads and changes its own rows, always as the signed-in member: the database's access rules decide.
type PgError = { code?: string; message?: string } | null;
const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const failed = (e: PgError, where: string, own?: Words) => {
  const words = problemWords(e?.message, own);
  return words ? { ok: false as const, error: words } : savedError(e, where);
};

/** Adds a row, or changes the one with this id. The answer is the row's id. */
export async function saveRow(table: string, rowId: string | null, values: Record<string, unknown>, own?: Words): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const t = sb.from(table);
  const { data, error } = await (rowId ? t.update(values).eq("id", rowId) : t.insert(values)).select("id").maybeSingle();
  if (error) return failed(error, table, own);
  return data ? { ok: true, id: (data as { id: string }).id } : { ok: false, error: "That isn't there any more, or it isn't yours to change." };
}
export async function dropRow(table: string, rowId: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from(table).delete().eq("id", rowId).select("id").maybeSingle();
  if (error) return failed(error, table);
  return data ? { ok: true, id: rowId } : { ok: false, error: "That isn't there any more, or it isn't yours to remove." };
}
/** Runs one of the app's own database functions. */
export async function runDoor<T = unknown>(fn: string, args: Record<string, unknown>, own?: Words): Promise<Saved<T>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc(fn, args);
  return error ? failed(error, fn, own) : { ok: true, id: data as T };
}
/** What every action does last: say what went wrong, or read these screens again and say what was saved. */
export function after(r: Saved<unknown>, message: string, ...paths: string[]): FormResult {
  if (!r.ok) return say(false, r.error);
  for (const p of paths) revalidatePath(p, p.includes("[") ? "page" : undefined);
  return say(true, message);
}
