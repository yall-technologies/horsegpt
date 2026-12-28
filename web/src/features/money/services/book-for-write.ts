import "server-only";
import { pickBook } from "../data/books";
import { text } from "../domain/form";

/** The books a form names, only when the member can change them. A form never falls through to other books. */
export async function bookForWrite(f: FormData) {
  const key = text(f, "book");
  const { book } = await pickBook(key);
  return book.key === key && book.canChange ? book : null;
}
