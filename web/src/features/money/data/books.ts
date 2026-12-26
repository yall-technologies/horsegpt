import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { OWN_BOOK, bookKey, type Book } from "../domain/book";

type Row = { owner_id: string; barn_id: string | null; name: string; can_change: boolean; role: string; share_id: string | null; closed_through: string | null };

/** Every set of books the member may open, their own first. Empty when signed out or the read failed. */
export const myBooks = cache(async (): Promise<Book[]> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<Row>(sb.rpc("money_my_books"));
  return r.rows.map((b) => ({ key: bookKey({ barnId: b.barn_id, shareId: b.share_id }), ownerId: b.owner_id, barnId: b.barn_id, name: b.name, canChange: b.can_change, role: b.role, shareId: b.share_id, closedThrough: b.closed_through }));
});

/** The books an address asks for. An unknown or ended one opens the member's own. */
export async function pickBook(param: string | string[] | undefined): Promise<{ book: Book; books: Book[]; userId: string }> {
  const [books, { userId }] = await Promise.all([myBooks(), db()]);
  const own: Book = { key: OWN_BOOK, ownerId: userId ?? "", barnId: null, name: "My own books", canChange: true, role: "owner", shareId: null, closedThrough: null };
  return { book: books.find((b) => b.key === param) ?? books[0] ?? own, books, userId: userId ?? "" };
}
