import "server-only";
import { cache } from "react";
import { liveNumbers } from "@core/policy/live";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

export const rowsMax = cache(async () => (await liveNumbers(["barn_rows_max"])).barn_rows_max);

type Pick = { eq?: Record<string, unknown>; from?: Record<string, string>; to?: Record<string, string>; order?: string; newest?: boolean };

/** Rows of one barn table, read as the member: the database hides what they may not see. */
export async function barnRows<T>(table: string, columns: string, barn: string, pick: Pick = {}): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  let q = sb.from(table).select(columns).eq("barn_id", barn);
  for (const [k, v] of Object.entries(pick.eq ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as string);
  for (const [k, v] of Object.entries(pick.from ?? {})) q = q.gte(k, v);
  for (const [k, v] of Object.entries(pick.to ?? {})) q = q.lte(k, v);
  return loadRows<T>(q.order(pick.order ?? "created_at", { ascending: !pick.newest }).limit(await rowsMax()));
}
