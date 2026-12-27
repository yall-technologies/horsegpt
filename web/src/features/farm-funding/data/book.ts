import "server-only";
import { db } from "@core/data/db";
import { pickBook } from "@features/money/server";
import type { Book } from "@features/money";

export type Opened = { book: Book; books: Book[]; userId: string };
/** The set of books one saved thing sits in, so its own page opens in the right one. Null when it isn't the member's to open. */
export async function bookOf(table: "fund_applications" | "fund_losses" | "fund_loans", id: string): Promise<Opened | null> {
  const { sb } = await db();
  const { data } = await sb.from(table).select("created_by,barn_id").eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as { created_by: string; barn_id: string | null };
  const got = await pickBook(row.barn_id ? `b-${row.barn_id}` : undefined);
  return got.book.canChange && (row.barn_id ? got.book.barnId === row.barn_id : row.created_by === got.userId) ? got : null;
}
