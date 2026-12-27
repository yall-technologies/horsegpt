import "server-only";
import { db } from "@core/data/db";
import { pickBook } from "@features/money/server";
import type { Book } from "@features/money";

/** The set of books a policy belongs to, so its own page opens in the right one. Null when it isn't the member's to open. */
export async function bookOfPolicy(id: string): Promise<{ book: Book; books: Book[]; userId: string } | null> {
  const { sb } = await db();
  const { data } = await sb.from("stablecover_policies").select("owner_id,barn_id").eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as { owner_id: string; barn_id: string | null };
  const got = await pickBook(row.barn_id ? `b-${row.barn_id}` : undefined);
  return got.book.canChange && (row.barn_id ? got.book.barnId === row.barn_id : row.owner_id === got.userId) ? got : null;
}
