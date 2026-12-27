import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "@features/money";
import { COLS, type Run } from "./rows";

/** The pay run that isn't paid yet, if there is one. A place has one at a time. */
export async function openRun(book: Book): Promise<Run | undefined> {
  const { sb } = await db(), q = sb.from("crew_runs").select(COLS.run).neq("status", "paid");
  return (await loadRows<Run>((book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId)).limit(1))).rows[0];
}
