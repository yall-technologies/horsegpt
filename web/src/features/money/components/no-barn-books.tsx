import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { inBook, type Book } from "../domain/book";

/** Invoices belong to a barn or business page. Says so on own books, and offers the barn books to open. */
export function NoBarnBooks({ books, path }: { books: Book[]; path: string }) {
  const barns = books.filter((b) => b.barnId && b.canChange);
  return (
    <EmptyState icon="farm" title="Invoices come from a barn or business page"
      body={barns.length ? "Open the books of the barn that is billing." : <span>Set up a farm or business page, or ask its owner for money access. <Link href="/profiles">Open your profiles</Link></span>}>
      {barns.length > 0 && (
        <ul className="grid gap-2">
          {barns.map((b) => <li key={b.key}><Link href={inBook(path, b)} className="btn btn-secondary">{b.name}</Link></li>)}
        </ul>
      )}
    </EmptyState>
  );
}
