import "server-only";
import { EXPORT_ROWS } from "../config/money-limits";
import type { Book } from "../domain/book";
import type { Line } from "../domain/line";
import { bookLines } from "./lines";

/** Every line between two days, oldest first, read a page at a time so nothing is cut off. null when a page didn't load. */
export async function allLines(book: Book, from: string, to: string): Promise<Line[] | null> {
  const all: Line[] = [];
  for (let skip = 0; ; skip += EXPORT_ROWS) {
    const page = await bookLines(book, { from, to, limit: EXPORT_ROWS, skip });
    if (page.state !== "ok") return null;
    all.push(...page.rows);
    if (page.rows.length < EXPORT_ROWS) return all.reverse();
  }
}
