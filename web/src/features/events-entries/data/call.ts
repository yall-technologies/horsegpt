import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { eventProblem } from "../domain/problems";

// The two ways this app talks to the database, always as the signed-in member: read rows, or change something.
export async function readRows<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc(fn, args);
  return loaded((data ?? []) as T[], error, fn);
}
export async function change<T = unknown>(fn: string, args: Record<string, unknown>): Promise<Saved<T>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc(fn, args);
  if (!error) return { ok: true, id: data as T };
  const words = eventProblem(error.message);
  return words ? { ok: false, error: words } : savedError(error, fn);
}
export const numbers = <T extends object>(row: T, keys: (keyof T)[]): T => ({ ...row, ...Object.fromEntries(keys.map((k) => [k, row[k] == null ? null : Number(row[k])])) });
