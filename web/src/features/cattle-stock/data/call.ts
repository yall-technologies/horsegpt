import "server-only";
import { db, loaded, notBuiltYet, savedError, type Loaded, type Saved } from "@core/data/db";
import { READ } from "../config/limits";
import { stockProblem } from "../domain/problems";

// The ways this app talks to the database, always as the signed-in member: read rows a page at a time, or change something.
type Sb = Awaited<ReturnType<typeof db>>["sb"];
type Page = PromiseLike<{ data: unknown[] | null; error: { code?: string; message?: string } | null }>;

/** Every row of a list, read a page at a time so a long list is never cut short without saying so. */
export async function readRows<T>(where: string, page: (sb: Sb, from: number, to: number) => Page, most: number = READ.most): Promise<Loaded<T> & { missing?: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const rows: T[] = [];
  for (let from = 0; from < most; from += READ.page) {
    const { data, error } = await page(sb, from, Math.min(from + READ.page, most) - 1);
    if (error) return { ...loaded<T>(null, error, where), missing: notBuiltYet(error) };
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < READ.page) break;
  }
  return { rows, failed: false };
}
export async function change<T = unknown>(fn: string, args: Record<string, unknown>): Promise<Saved<T>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc(fn, args);
  if (!error) return { ok: true, id: data as T };
  const words = stockProblem(error.message);
  return words ? { ok: false, error: words } : savedError(error, fn);
}
