import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { booksWords, type BooksCheck } from "../domain/books";

/** The newest nightly check of the money books, and what Admin home says about it. */
export async function readBooksCheck() {
  const sb = await supabaseServer();
  const r = await loadRows<BooksCheck>(
    sb.from("books_checks").select("checked_at, entries, problems, detail").order("checked_on", { ascending: false }).limit(1),
  );
  const last = r.rows[0] ?? null;
  return { state: r.state, last, words: booksWords(last, Date.now()) };
}
